## 1. Storage and tokens

- [ ] 1.1 Add migration `0003_agent_tokens.sql` (table, indexes, cascade from users)
- [ ] 1.2 Add a tokens module: create (hash, prefix, limit of 10), list, revoke, verify (throttled last-used update)
- [ ] 1.3 Add `/api/agent-tokens` routes (list, create, revoke) behind the session; tests for lifecycle, limit, isolation, CSRF, and rejection of access-token authentication
- [ ] 1.4 Delete tokens with the account (cascade) and test that revoked or deleted tokens stop working

## 2. MCP endpoint

- [ ] 2.1 Export the shared validators/limits from the sync module and add the read-modify-write day helper with the retry-once rule
- [ ] 2.2 Implement the `/mcp` handler (SDK web-standard transport, or the hand-written JSON-RPC fallback), bearer auth, Origin check, rate limit, 401 with `WWW-Authenticate`
- [ ] 2.3 Implement the tools: `list_entries`, `get_day`, and the four write tools gated by token scope
- [ ] 2.4 Route `/mcp` in the Worker, add it to `run_worker_first` and to the service worker navigation denylist
- [ ] 2.5 Tests: auth failures, read-only refusal, item-level writes keep existing data, limits, tombstone on clear, concurrent-device conflict, cross-account isolation, rate limit, protocol test using the MCP SDK client against the handler

## 3. Settings UI

- [ ] 3.1 Add the Agent access section (create form, one-time secret with copy, URL and setup command, list with last use, revoke, privacy notice) with component tests
- [ ] 3.2 Wire it to the token routes in the auth/client layer; update README with how to connect Claude Code and other MCP clients

## 4. Verification

- [ ] 4.1 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [ ] 4.2 Against `wrangler dev`: create a token in Settings, connect with the MCP SDK client, list and add an entry, see it appear on a second browser profile after sync, confirm a read-only token cannot write and a revoked token is rejected
- [ ] 4.3 After deploy, confirm `/mcp` returns 401 without a token (not the app shell) and connect Claude Code with a real token
