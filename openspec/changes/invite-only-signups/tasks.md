# Tasks

## 1. Server

- [x] 1.1 Add optional `SIGNUP_ALLOWLIST` to `Env` and a `canCreateAccount(env, email)` helper (unset or empty means open; normalized comparison) with unit tests
- [x] 1.2 In `/api/auth/email/start`, skip sending a code to unlisted addresses without an account, keeping the per-IP count and the identical response
- [x] 1.3 In `/api/auth/register/options` and `/verify`, refuse new accounts for unlisted addresses with `invalid_enrollment`
- [x] 1.4 Worker tests: listed address registers; unlisted gets no email and the same response; unlisted registration refused; existing unlisted account recovers; unset list is open

## 2. App

- [x] 2.1 Add the invite-only notice with the `mailto:andreu@andreumoran.dev` link to the sign-in view
- [x] 2.2 Component test for the notice; accessibility test still clean

## 3. Config and verify

- [x] 3.1 Document `SIGNUP_ALLOWLIST` in `.dev.vars.example`
- [x] 3.2 Run `npm test`, build and `openspec validate invite-only-signups`
- [ ] 3.3 Before merging: set the production secret with `npx wrangler secret put SIGNUP_ALLOWLIST` (owner's address)
- [ ] 3.4 After deploy: an unlisted address receives no code; the owner can still sign in and recover
