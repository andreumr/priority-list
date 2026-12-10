# Tasks

## 1. Data

- [x] 1.1 Migration `0004`: add `label` and `last_used_at` to `credentials`
- [x] 1.2 Device-label function from the User-Agent (browser + OS) with unit tests
- [x] 1.3 Store the label on every passkey registration; update `last_used_at` on sign-in

## 2. Server routes

- [x] 2.1 `GET /api/account/security`: passkeys and count of other sessions
- [x] 2.2 `POST /api/account/passkeys/remove`: own passkeys only, last one refused, other accounts answer not_found
- [x] 2.3 `POST /api/account/sessions/end-others`: keep only the current session
- [x] 2.4 Recovery on an existing account deletes all its sessions before signing in
- [x] 2.5 Tests for 2.1-2.4, including isolation between accounts and that a removed passkey cannot sign in

## 3. Alert emails

- [x] 3.1 `sendSecurityAlert` helper with templates: passkey added, account recovered, agent token created
- [x] 3.2 Send after passkey added, recovery and token creation, via `waitUntil`; failures logged, never surfaced
- [x] 3.3 Tests: each alert sent to the account address, none on ordinary sign-in, action succeeds when sending fails

## 4. Settings UI

- [x] 4.1 `auth.ts` client: `security()`, `removePasskey(id)`, `endOtherSessions()`
- [x] 4.2 Account section: passkey list with label, added and last used; Remove with inline confirm, hidden for the last passkey
- [x] 4.3 Devices line with other-session count and "Sign out other devices" with inline confirm mentioning Agent access
- [x] 4.5 Show settings errors and confirmations directly under the control that caused them (requested during apply)
- [x] 4.4 Component tests for the list, confirmations and refresh after actions; axe test still clean

## 5. Verify

- [x] 5.1 Run `npm test`, build and `openspec validate account-safety`
- [x] 5.2 Local end-to-end with `wrangler dev` and a virtual passkey: add a second passkey, remove one, end other sessions, recover by email code and see alerts in the console
- [ ] 5.3 After deploy: receive a real alert email when adding a passkey
