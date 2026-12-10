## Why

The repository is about to become public and linked from a portfolio, so strangers will open the live app. If they could create accounts, the owner would be holding other people's emails and calendars (with the privacy obligations that brings) and paying for their code emails. The app already works fully on a device without an account, which is the right demo for visitors, so new accounts should be invite-only.

## What Changes

- New accounts can be created only for email addresses on an allowlist kept as a Worker secret (`SIGNUP_ALLOWLIST`), never in the repository.
- An email that is not on the list and has no account silently receives no code; the response is the same as for any other address, so the app cannot be used to email strangers or to learn who is on the list.
- Existing accounts are unaffected: passkey sign-in and email-code recovery keep working whether or not their address is on the list.
- When `SIGNUP_ALLOWLIST` is not set (local development, or someone running their own copy), sign-ups stay open.
- The sign-in sheet tells visitors that new accounts are invite-only, that everything works on this device without one, and to get in touch at andreu@andreumoran.dev (a mail link).

Out of scope: the README and docs rewrite, the license, and making the repository public (separate work), invite codes or a request form.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `user-accounts`: adds invite-only account creation controlled by a private allowlist, and the visitor notice in the sign-in sheet.

## Impact

- Worker: `types.ts` (optional `SIGNUP_ALLOWLIST`), `codes.ts`/`router.ts` (skip sending for non-allowlisted new addresses; refuse account creation at registration as a second check).
- App: AccountMenu sign-in view gains the invite-only note.
- Config: `.dev.vars.example` documents the variable; production gets it with `wrangler secret put SIGNUP_ALLOWLIST`.
- Tests: worker tests for allowlisted, not allowlisted, existing account recovery and unset list; component test for the note.
- No migration, no data change.
