## Why

Agents can only change one thing per tool call, so planning even a single day takes several calls (three `add_due_item` plus one `set_priorities` in practice) and a week takes dozens. That is slow, costs the agent many round trips, and invites parallel calls to the same day, which can race. Writing a plan should take one call.

## What Changes

- New write tool `update_days` that applies changes to up to 31 days in one call. Per day it can clear the day, remove due items by text, add due items, and set priorities, applied in that order. `clear` combined with adds and priorities replaces a whole day.
- Each day is applied independently through the existing server-side read-modify-write path, so it obeys the same limits, tombstones and device-conflict handling as the single-item tools. The reply reports the outcome per day, so a problem on one day does not hide or undo the others.
- Malformed requests (bad dates, duplicate dates, a day with no change, too many days) are refused before anything is written.
- The existing tools stay as they are; the server instructions and README point agents to `update_days` for more than one change.
- Out of scope: all-or-nothing transactions across days, an index-based remove inside a batch, bulk reads (`list_entries` already covers ranges), and changing the rate limit.

## Capabilities

### New Capabilities

### Modified Capabilities
- `agent-access`: the "Writing entries" requirement gains a batch write across several days, with per-day results.

## Impact

- `src/worker/mcp.ts` (new tool, instructions text) and `src/worker/entries.ts` (a small helper to run a per-day change set); tests in `src/worker/mcp.test.ts`.
- README tool list. No migration, no UI change, no new dependency, no client or sync change.
