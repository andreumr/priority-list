# Tasks

## 1. Worker and database foundation

- [x] 1.1 Add `src/worker/index.ts` with a router answering `/api/health`, set `main`, `assets.run_worker_first: ["/api/*"]` and a D1 binding in `wrangler.jsonc`, and verify `npx wrangler dev` serves both `/` (SPA) and `/api/health`
- [x] 1.2 Add `migrations/0001_accounts.sql` creating `users`, `credentials`, `sessions`, `email_codes` and `rate_limits`, and verify `npx wrangler d1 migrations apply <db> --local` creates all tables
- [x] 1.3 Update the deploy workflow to apply D1 migrations (`--remote`) before `wrangler deploy` on `main` only, and document creating the database and Worker secrets in `README.md`; verify the YAML parses and the PR run still only does the dry-run

## 2. Server auth

- [x] 2.1 Implement email-code issue/verify with hashing, expiry, attempt cap and rate limiting plus `sendEmail` (SMTP2GO HTTP API, console fallback in dev), with unit tests for wrong, expired, reused, over-attempted and rate-limited codes and for the SMTP2GO request shape; verify tests pass
- [x] 2.2 Implement WebAuthn registration and authentication endpoints with `@simplewebauthn/server` (RP ID from allowlisted host), extra-passkey and recovery flows, with tests for verification failure and credential-counter handling; verify tests pass
- [x] 2.3 Implement sessions (cookie, hashed token, sliding expiry), sign-out, `GET /api/me` and an auth guard, with tests that unauthenticated requests are rejected, sessions expire, and one account cannot touch another's passkeys; verify tests pass

## 3. Client

- [x] 3.1 Add the client auth module and header control (register with code entry, sign in, add passkey, recover, sign out), with component tests for code entry, error states and sign-out, and a test that a signed-out launch makes no `/api` request; verify `npm test` passes

## 4. Integration

- [x] 4.1 Verify with `wrangler dev` and two browser profiles: register on device A, add a second passkey, sign in on device B, recover with the emailed code, sign out; record results in the PR description
- [x] 4.2 Run `npm test`, `npm run build`, and `npx wrangler deploy --dry-run` and verify all pass

## Workflow follow-up

- Work on branch `add-user-accounts`; commit propose, apply and archive separately, then open a PR and merge.
