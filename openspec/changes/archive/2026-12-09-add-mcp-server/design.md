## Context

The Worker (`src/worker/index.ts`) sends `/api/*` to `handleApi` and everything else to static assets; `wrangler.jsonc` only lists `/api/*` in `run_worker_first`, and the service worker's navigation fallback only denies `/api/`. Synced days live in D1 (`days` with per-record `updated_at`, tombstones and a per-user `seq`), written through `validateBatch` and `applyBatch` (strict `updatedAt >` wins). Sessions are cookie-based and hashed (`sha256Hex`, `randomToken`); rate limiting is `allowHit`. The settings sheet already has titled sections. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Any MCP client can read and write the person's entries with a revocable token.
- Agent writes are safe by construction (item-level, validated, consistent with sync) and arrive on devices through the existing pull.
- Token handling is as careful as session handling.

**Non-Goals:**
- OAuth connector flow, per-scope-by-date tokens, server push to devices, MCP sessions or server-initiated messages, browser-based MCP clients (no CORS).

## Decisions

- **Stateless Streamable HTTP at `/mcp`, in the existing Worker.** A fresh MCP server and transport per request, JSON responses, no sessions, no Durable Objects. The official `@modelcontextprotocol/sdk` with its web-standard Streamable HTTP transport is the first choice; if it does not run cleanly on Workers without extra compatibility flags, fall back to a small hand-written JSON-RPC handler for `initialize`, `tools/list` and `tools/call` (the surface is tiny). Decide while applying, by building and dry-running.
- **Routing.** `/mcp` is dispatched in `index.ts` to its own handler, separate from `handleApi` (it is bearer-only, reads no cookies, so the CSRF header rule does not apply). Add `/mcp` to `run_worker_first` and to the service worker's `navigateFallbackDenylist`, otherwise the SPA shell would answer `/mcp`. If an `Origin` header is present and not allowed, reject with 403 (MCP transport guidance); non-browser clients send none.
- **Tokens.** Format `pcat_` plus 32 random bytes (base64url). Stored as a SHA-256 hash with a short visible prefix, in new table `agent_tokens(id, user_id REFERENCES users ON DELETE CASCADE, name, scope 'read'|'write', token_hash UNIQUE, prefix, created_at, last_used_at)`. Revoking deletes the row. Maximum 10 per account. `last_used_at` is updated at most once a minute to avoid a write per call. The secret is returned once by the create call and never again.
- **Management routes** under `/api/agent-tokens` (list, create, revoke) in `handleApi` with `auth: true`, so they inherit the session, CSRF and origin checks; since only cookies authenticate `/api/*`, an access token can never manage tokens.
- **Auth failures.** 401 with `WWW-Authenticate: Bearer` and a generic JSON error; no distinction between unknown and revoked. No OAuth metadata is published, so clients that probe for it get a 404 and fall back to the configured header.
- **Tools** (dates are plain `YYYY-MM-DD`, the person's own calendar; descriptions tell the agent to ask when unsure rather than guess a timezone):
  - `list_entries(from, to)`: non-empty days in range, at most 366 days; `get_day(date)`.
  - `add_due_item(date, text)`, `remove_due_item(date, text or index)`, `set_priorities(date, priorities[0..2])`, `clear_day(date)`; write tools exist only for write-scoped tokens (listed and callable only then, and refused otherwise).
- **Write path.** A helper reads the current day (or an empty one), applies the one change, validates it with the shared limits (export the existing validators), stamps `updatedAt = max(now, existing.updatedAt + 1)` and stores through `applyBatch`. If the winner returned for that date is not the record just written (a device pushed in between), re-read and retry once, then report "not applied, try again" instead of overwriting. Clearing writes a tombstone like the app does. Because device sync is day-level last-write-wins, an agent write made after a device's offline edit can still win when that device syncs; this is the accepted existing rule.
- **Rate limit.** `allowHit` keyed by token id, 120 requests per minute.
- **Settings UI.** A new "Agent access" section: create form (name, read-only default or read and write), a one-time reveal of the secret, the MCP URL (from the page origin) and a ready-to-copy Claude Code command (`claude mcp add --transport http priority-calendar <url> --header "Authorization: Bearer <token>"`, verify the exact flags while applying), the list with last-used and revoke, and the privacy notice.
- **Output framing.** Tool results return entries as plain structured data; descriptions state that entry text is user data, not instructions.

## Risks / Trade-offs

- A leaked token exposes entries (and edits for write tokens). Mitigations: hashed storage, one-time display, read-only default, revocation, last-used visibility, rate limiting.
- Prompt injection through entry text can steer a connected agent. Read-only tokens and per-token revocation bound the damage; this is inherent to giving an agent data.
- Last-write-wins across agent and devices can drop an older offline device edit on the same day.
- SDK compatibility with Workers is unverified; the fallback handler keeps the plan viable.
- Cost: one D1 read plus one write per write tool call; negligible for one person.

## Migration Plan

Migration `0003_agent_tokens.sql` is applied by the deploy workflow before the Worker is published, like earlier migrations. Rollback is simply not using tokens; the table is additive.
