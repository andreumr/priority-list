## Why

Your email inbox is the master key to the account: whoever can read it can request a code and add their own passkey. Today that happens silently, the old sessions stay valid, there is no way to see or remove passkeys, and no way to end sessions on other devices. This change makes a takeover visible and reversible.

## What Changes

- Alert emails to the account address when a passkey is added (signed in, or through email-code recovery) and when an agent access token is created. Ordinary sign-ins send nothing.
- Email-code recovery on an existing account ends every other session of that account.
- Settings > Account lists the account's passkeys (a device label such as "Chrome on Android", when it was added and last used) with a Remove action; the last remaining passkey cannot be removed.
- Settings > Account shows how many other devices are signed in and offers "Sign out other devices", which ends every session except the current one.
- New migration: passkeys gain a device label and a last-used time.
- Settings errors and confirmations appear directly under the control that caused them (for example a failed "Add a passkey"), instead of at the bottom of the sheet.

Out of scope: agent change history or undo, token expiry, Turnstile, renaming passkeys, and a per-device session list.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `user-accounts`: adds security alert emails, passkey management, signing out other devices, and recovery ending other sessions.
- `settings-menu`: adds the passkey list and the "Sign out other devices" control to the Account section.

## Impact

- Worker: new routes to list and remove passkeys and to end other sessions; alert emails from the passkey, recovery and token routes; `webauthn.ts` records the label and last use; migration `0004`.
- App: `auth.ts` client methods; AccountMenu Account section UI and CSS.
- Tests: worker route tests (alerts sent, last passkey protected, other sessions ended, recovery ends sessions, isolation between accounts) and component tests.
- Alert email sending never blocks or fails the action that triggered it.
