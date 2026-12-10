# Design

## Context

Accounts use passkeys (`credentials` table: id, user_id, public_key, counter, transports, created_at) and cookie sessions (`sessions`: token_hash, user_id, expires_at, created_at). Email-code recovery runs through `/api/auth/register/verify`, which inserts the account if new or adds a passkey to the existing one, then starts a session. Adding a passkey while signed in uses `/api/auth/passkeys/*`. Agent tokens are created at `/api/agent-tokens`. Emails go through `sendEmail` (SMTP2GO, console in development). Settings is the AccountMenu dialog with Account, Appearance and Agent access sections.

## Goals / Non-Goals

**Goals:**
- Any new way into the account produces an email to the owner.
- The owner can see and remove passkeys and end other sessions from Settings.
- Recovery locks out whoever was signed in before.

**Non-Goals:**
- A per-device session list, renaming passkeys, alerts on every sign-in, agent change history, token expiry.

## Decisions

1. **Migration 0004** adds `credentials.label TEXT` and `credentials.last_used_at INTEGER`. Existing passkeys get `NULL` label (shown as "Passkey") and no last use until next sign-in.
2. **Device label from the User-Agent** at registration, reduced to browser and OS ("Chrome on Android", "Safari on iPhone", "Firefox on Windows") by a small pure function; unknown agents give "Passkey". No full user-agent string is stored. Alternative: authenticator AAGUID names (needs a maintained list); rejected for now.
3. **Last use** is updated in `finishAuthentication` together with the counter.
4. **Routes** (all cookie-authenticated, CSRF-checked as today):
   - `GET /api/account/security` returns `{ passkeys: [{ id, label, createdAt, lastUsedAt }], otherSessions: number }`.
   - `POST /api/account/passkeys/remove { id }` deletes only `WHERE id = ? AND user_id = ?`, refused with `last_passkey` when it is the only one; a passkey of another account answers `not_found`, like a missing one.
   - `POST /api/account/sessions/end-others` deletes the user's sessions except the current token hash.
5. **Recovery ends sessions**: in `/api/auth/register/verify`, when the account already existed, delete all its sessions before `startSession`.
6. **Alerts** are sent after the action succeeds, through one `sendSecurityAlert(env, email, kind, details)` helper with fixed plain-text templates; failures are caught and logged. On Cloudflare the send is passed to `ctx.waitUntil` so the response is not delayed; the Worker entry passes the execution context through to the router.
7. **UI**: the Account section gets a "Passkeys" list and a "Devices" line under the existing buttons. Remove and Sign out other devices use an inline confirm (the button changes to "Confirm remove" / "Confirm sign out" with a Cancel), consistent with the plain style of the sheet. The list loads when Settings opens and refreshes after each action and after "Add a passkey".

## Risks / Trade-offs

- **Alert spam if the address is attacked**: alerts only follow successful actions, which already require the code or a session, so they cannot be triggered by strangers.
- **An attacker who got in can also remove the owner's passkeys** (not the last one) and end the owner's sessions. The alert email still reaches the owner, who recovers with an email code, which in turn signs the attacker out. The email account stays the root of trust; that is accepted.
- **Agent tokens survive "Sign out other devices"**: tokens are separate credentials. The token alert email and the Agent access list cover this; the confirm text of "Sign out other devices" points to Agent access.
- User-Agent labels can be wrong or spoofed; they are a hint, not proof.
