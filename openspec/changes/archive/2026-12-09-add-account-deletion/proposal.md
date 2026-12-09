## Why

A person can create an account and sync data to it, but cannot remove either. Letting someone delete their account and everything stored for it on the server is basic data control, and it is small to add now that accounts and sync exist.

## What Changes

- New authenticated endpoint `POST /api/account/delete` that permanently deletes the signed-in account and all server-side data for it: passkeys, sessions, pending email codes and challenges, synced day records and the sync cursor.
- The request must include the account's email as confirmation and is rejected if it does not match.
- Account menu gets a "Delete account" action behind a confirmation step where the person retypes their email.
- After deletion the device signs out and keeps its local entries; the sync metadata that ties the device to the deleted account is cleared so a later sign-in behaves like a first sign-in.
- Other devices find out on their next sync (401) and sign out while keeping their local entries; nothing is deleted from devices.
- Registering again with the same email later creates a new, empty account.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `user-accounts`: adds a requirement for deleting an account and its server-side data.

## Impact

- `src/worker/router.ts` (new route), a small account-deletion helper in `src/worker/`, with tests.
- `src/lib/auth.ts`, `src/components/AccountMenu.tsx/.css`, and `src/App.tsx` (clearing sync metadata, signing out), with tests.
- README note. No migration: existing foreign keys cascade from `users`.
