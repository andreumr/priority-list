## Context

`src/worker/mcp.ts` registers one tool per single change (`add_due_item`, `remove_due_item`, `set_priorities`, `clear_day`) for write tokens, each calling `mutateDay` in `src/worker/entries.ts`. `mutateDay` reads the day, applies a pure `change(day) => day`, checks limits, stores through `applyBatch` and retries once if a device wrote in between, returning `{ok:false,reason:'conflict'}` after that. Entry problems throw `EntryError`. The MCP server is built per request, and requests are rate limited per token (120/min). See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- One call can plan one or many days, including replacing a whole day.
- Per-day safety identical to the single tools (limits, tombstones, device-conflict handling).
- A result an agent can act on: what each day looks like now, or why it was not applied.

**Non-Goals:**
- Atomicity across days, index-based removal in a batch, bulk reads, rate limit changes, client or sync changes.

## Decisions

- **One new tool, `update_days`, write tokens only.** Input: `days`, an array of 1 to 31 entries, each `{ date, clear?, remove_due_items?, add_due_items?, priorities? }`. Existing tools stay: they are the simplest correct choice for a single change and keep working for agents that already use them.
- **Fixed operation order per day:** clear (if true), then remove, then add, then priorities. So `clear` plus `add_due_items` plus `priorities` replaces a day, and removing then adding the same text works. `priorities` (when present) replaces the list, `[]` removes it, as `set_priorities` does; omitted leaves it alone.
- **Remove by exact text only.** Positions shift while a batch is applied, so indexes would be ambiguous; text is stable. Removing text that is not there fails that day.
- **Validate the request shape first, write second.** Before any write: 1 to 31 days, every date a real calendar date, no repeated date (ordering across duplicates would be ambiguous and parallel-looking edits to one day are the race this change avoids), and each day has at least one operation (`clear: false` alone does not count). Any violation refuses the whole call with `isError` and writes nothing.
- **Apply days one after another through `mutateDay`.** Sequential, not parallel, to keep D1 write contention and ordering simple; 31 small writes is cheap. Each day is its own atomic read-modify-write, so cross-day atomicity is deliberately not offered. A per-day `EntryError` or conflict is caught and recorded; remaining days continue.
- **Result shape:** `{ results: [{ date, ok: true, day: { date, dueItems, priorities } } | { date, ok: false, error }] }` in request order. The tool result is flagged `isError` when at least one day was not applied, so the agent notices, while the content still lists every day. A fully successful batch is a normal result.
- **A day-change builder** (`buildDayChange(op) => (day) => day`) lives next to `mutateDay`, so the batch and its unit tests do not depend on the MCP layer. The four single tools are left untouched to keep this change small.
- **Rate limit unchanged.** A batch is one request, which is the point; per-day limits still bound each day's content.
- **Agent guidance.** The server instructions and tool descriptions say to prefer `update_days` whenever more than one change is needed, and show a short example in the description.

## Risks / Trade-offs

- Partial application: a batch can apply some days and not others. Mitigated by per-day reporting and `isError`; the agent can retry only the failed days. All-or-nothing across days would need a different storage path and is not worth it for one person's planner.
- A bigger input schema than the single tools. Mitigated by a tight description with an example; the simple tools remain for single changes.
- A mistaken `clear: true` in a batch can wipe up to 31 days. It is the same effect as calling `clear_day` repeatedly, the tool is annotated destructive, and the result lists each day's new content.
- The existing rule still applies: a device that edited the same day offline and syncs later can overwrite the agent's change (day-level last-write-wins).

## Migration Plan

None. Additive tool, no schema or client change; ships with the normal deploy.
