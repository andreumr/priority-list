## Why

Planning data is only reachable through the app's own UI. An MCP server lets the person's own AI agents (Claude Code, or any MCP client) read what is due and write new entries on their behalf, for example "what is due this week?" or "add the report to Friday". The Worker and D1 already hold the synced days, so an agent's change reaches every device through the existing sync with no client changes.

## What Changes

- New remote MCP endpoint `/mcp` on the existing Worker (stateless Streamable HTTP), usable by any MCP client.
- Personal access tokens as the only way in: created in Settings, shown once, stored hashed, with a name, an access level (read-only or read and write), a last-used time and revocation. A token works only on `/mcp`.
- Tools: read (`list_entries`, `get_day`) and write (`add_due_item`, `remove_due_item`, `set_priorities`, `clear_day`). Writes are item-level, applied server-side to the current day record, so an agent cannot wipe a day with a partial list.
- Writes go through the same validation limits and last-write-wins rules as device sync, so they appear on the person's devices at their next sync.
- Settings sheet gets an "Agent access" section to create and revoke tokens, showing the MCP URL and a ready-to-copy setup command, plus a note that anything an agent reads goes to its model provider.
- Deleting the account also deletes its tokens.
- Out of scope: OAuth sign-in for connectors, per-day or per-tag token scopes, writing from the UI to agents (push), Durable-Object based MCP sessions.

## Capabilities

### New Capabilities
- `agent-access`: personal access tokens and the MCP endpoint with its read and write tools.

### Modified Capabilities
- `settings-menu`: adds an Agent access section to the settings sheet.
- `user-accounts`: account deletion also removes agent access tokens.

## Impact

- New migration `0003` (tokens table), new Worker modules for tokens and the MCP endpoint, token management routes under `/api/` (session-authenticated), router/index wiring, and the MCP SDK as a dependency.
- Settings UI section in `src/components/` and its tests; README section on connecting an agent.
- Deploy applies the migration automatically before publishing, as for earlier migrations.
