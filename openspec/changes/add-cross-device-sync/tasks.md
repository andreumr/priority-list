# Tasks

## 1. Sync API (server)

- [ ] 1.1 Add `migrations/0002_days.sql` and verify `npx wrangler d1 migrations apply <db> --local` creates the `days` table
- [ ] 1.2 Implement `GET /api/sync?since=` and `POST /api/sync` per the design, with tests for last-write-wins, ties, deletions beating stale edits, invalid batches being rejected whole, the future-timestamp cap, unauthenticated rejection and cross-user isolation; verify tests pass

## 2. Local storage v2

- [ ] 2.1 Upgrade IndexedDB to version 2 with `deleted`/`dirty` fields and a `meta` store, make empty-day saves write tombstones and `loadRange` hide them, with an upgrade test that opens a populated v1 database and checks every record survives; verify `npm test` passes
- [ ] 2.2 Add repository methods needed by sync (list dirty rows, apply remote records with last-write-wins, read/write cursor and account id) with tests for each rule; verify tests pass

## 3. Client sync engine and UI

- [ ] 3.1 Implement `src/lib/sync.ts` (push, pull, coalesced triggers on edit/launch/focus/online, backoff, first-sign-in merge, different-account guard) against a fake API, with tests for offline-then-reconnect, retry, and two simulated devices converging; verify tests pass
- [ ] 3.2 Show sync status (signed out / syncing / up to date / offline with pending / error) in the header, with a test for each state; verify tests pass

## 4. Integration

- [ ] 4.1 Verify with `wrangler dev` and two browser profiles: edit and clear days on each device, confirm convergence, offline edits flush on reconnect, and signed-out use makes no `/api` requests; record results in the PR description
- [ ] 4.2 Run `npm test`, `npm run build`, and `npx wrangler deploy --dry-run` and verify all pass

## Workflow follow-up

- Start after `add-user-accounts` is merged. Work on branch `add-cross-device-sync`; commit propose, apply and archive separately, then open a PR and merge.
