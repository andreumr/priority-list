# Tasks

## 1. Worker and database foundation

- [ ] 1.1 Add `src/worker/index.ts` with a router that answers `/api/health`, set `main`, `assets.run_worker_first: ["/api/*"]` and a D1 binding in `wrangler.jsonc`, and verify `npx wrangler dev` serves both `/` (SPA) and `/api/health`
- [ ] 1.2 Add `migrations/0001_init.sql` creating `users`, `credentials`, `sessions`, `email_codes` and `days`, and verify `npx wrangler d1 migrations apply <db> --local` creates all tables
- [ ] 1.3 Update the deploy workflow to apply D1 migrations (`--remote`) before `wrangler deploy` on `main` only, and document creating the database and Worker secrets in `README.md`; verify the YAML parses and the PR run still performs only the dry-run

## 2. Accounts (server)

- [ ] 2.1 Implement email-code issue/verify with hashing, expiry, attempt cap and rate limiting plus a `sendEmail` function (Resend, console fallback in dev), with unit tests for wrong, expired, reused and over-attempted codes; verify tests pass
- [ ] 2.2 Implement WebAuthn registration and authentication endpoints with `@simplewebauthn/server` (RP ID from allowlisted host), adding extra passkeys and recovery flows, with tests for verification failure and credential-counter handling; verify tests pass
- [ ] 2.3 Implement session creation, cookie handling, sign-out and an auth guard for data endpoints, with tests that unauthenticated requests are rejected and sessions expire; verify tests pass

## 3. Sync API (server)

- [ ] 3.1 Implement `GET /api/sync?since=` and `POST /api/sync` per the design (validation of whole batch first, per-date last-write-wins, tombstones, per-user `seq`, `updatedAt` future cap) with tests for conflicts, ties, deletions beating stale edits, invalid batches and cross-user isolation; verify tests pass

## 4. Local storage v2

- [ ] 4.1 Upgrade IndexedDB to version 2 with `deleted`/`dirty` fields and a `meta` store, make empty-day saves write tombstones and `loadRange` hide them, with an upgrade test that opens a populated v1 database and checks every record survives; verify `npm test` passes
- [ ] 4.2 Add repository methods needed by sync (list dirty rows, apply remote records with last-write-wins, read/write cursor and account id) with tests for each rule; verify tests pass

## 5. Client sync engine and UI

- [ ] 5.1 Implement `src/lib/sync.ts` (push, pull, coalesced triggers on edit/launch/focus/online, backoff, first-sign-in merge, different-account guard) against a fake API, with tests for offline-then-reconnect, retry, and two simulated devices converging; verify tests pass
- [ ] 5.2 Add client auth calls and a header control for registering, signing in, adding a passkey, recovering, and signing out, with component tests for the code-entry and error states; verify tests pass
- [ ] 5.3 Show sync status (signed out / syncing / up to date / offline with pending / error) in the header, with a test for each state; verify tests pass

## 6. Integration

- [ ] 6.1 Verify end to end with `wrangler dev` and two browser profiles: register on device A, sign in on device B with a second passkey, edit and clear days on each, confirm convergence, offline edits flush on reconnect, and signed-out use makes no `/api` data requests; record results in the PR description
- [ ] 6.2 Run `npm test`, `npm run build`, and `npx wrangler deploy --dry-run` and verify all pass

## Workflow follow-up

- Work on branch `add-multi-device-sync`; commit propose, apply and archive separately, then open a PR and merge.
