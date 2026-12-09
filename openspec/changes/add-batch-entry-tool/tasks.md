## 1. Batch logic

- [x] 1.1 Add the per-day change builder (clear, remove by text, add, priorities, in that order) and the batch request validation (1 to 31 days, real and unique dates, at least one operation per day) in `src/worker/entries.ts`, with unit tests
- [x] 1.2 Add a function that applies a validated batch day by day through `mutateDay`, collecting per-day results (`ok` with the new day, or the error or conflict reason)

## 2. MCP tool

- [x] 2.1 Register `update_days` for write tokens only, with its input schema, description and example, and the `isError` flag when any day was not applied
- [x] 2.2 Update the server instructions to prefer `update_days` for more than one change
- [x] 2.3 Tests in `src/worker/mcp.test.ts` using the MCP SDK client: not listed and refused for read-only tokens, multi-day plan in one call, whole-day replace, existing content of other days untouched, one failing day reported while others apply, malformed batches refused with nothing written, limits, concurrent-device conflict on one day, cross-account isolation

## 3. Docs and verification

- [x] 3.1 Update the README tool list and describe `update_days`
- [x] 3.2 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [x] 3.3 Against `wrangler dev`, with an MCP SDK client: plan several days in one call and see them on a second browser profile after sync
- [ ] 3.4 After deploy, use a real token from Claude Code to plan a few days in one call, then clear them
