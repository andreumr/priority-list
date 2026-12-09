## 1. Server

- [ ] 1.1 Add an account-deletion helper in `src/worker/` that deletes the user, their email codes and challenges in one D1 batch
- [ ] 1.2 Add `POST /api/account/delete` (auth required, CSRF/origin like other mutations): validate `confirmEmail` against the session account, delete, clear the session cookies
- [ ] 1.3 Worker tests: deletes all of the account's data, wrong or missing confirmation deletes nothing, no session is rejected, other accounts untouched, same email can register again afterwards

## 2. Client

- [ ] 2.1 Add `deleteAccount(confirmEmail)` to the auth client in `src/lib/auth.ts` and its tests
- [ ] 2.2 Add "Delete account" with email-confirmation step to the account menu, with styles and component tests
- [ ] 2.3 In `App`, after deletion clear `syncAccountId`/`syncCursor`, stop the sync engine and show local-only; add a test that local entries remain and a later sign-in uploads them

## 3. Verification and docs

- [ ] 3.1 Add a short README note about account deletion
- [ ] 3.2 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [ ] 3.3 Check end to end against `wrangler dev`: delete, confirm other profile signs out on next sync, local entries remain, re-register works
