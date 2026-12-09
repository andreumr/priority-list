# Proposal

## Why

Entries currently live only in one browser's IndexedDB, so the calendar cannot be used from a second device and is lost if browser data is cleared. The app is local-only by design until now; the next step is multi-device use with real accounts.

## What Changes

- Add email + passkey accounts: registration verified by an emailed one-time code, passkey sign-in, additional passkeys per account, and email-code recovery.
- Add a Worker API on the existing Cloudflare Worker, backed by a D1 database, that stores each user's day records.
- Add local-first sync: the UI keeps reading and writing IndexedDB; changes push to the server in the background and remote changes are pulled, merged per day with last-write-wins on `updatedAt`.
- Record deletions as tombstones so a cleared day on one device clears it on the others.
- Signed-out use stays exactly as today (local only); on first sign-in, existing local data is uploaded to the account.
- Show a small sync/account status in the header.
- **BREAKING (internal)**: the IndexedDB schema moves to version 2 to carry tombstones and sync metadata, with an automatic upgrade that preserves existing data.

## Capabilities

### New Capabilities
- `user-accounts`: Email and passkey registration, sign-in, extra passkeys, recovery, sessions, and sign-out.
- `cross-device-sync`: Background push/pull of day records between a device and the user's account, conflict rule, tombstones, offline behavior, and first-sign-in merge.

### Modified Capabilities
- `browser-persistence`: Local storage remains the source the UI reads and works signed out and offline; the "sync-ready" abstraction becomes an actual sync boundary.
- `cloudflare-hosting`: The Worker gains an API entrypoint and a D1 binding, API routes bypass the SPA fallback, and deploys apply database migrations.

## Impact

- Code: new `src/worker/` (API, auth, sync handlers), `migrations/` (D1 SQL), `src/lib/repository.ts` (tombstones, sync metadata, v2 upgrade), new `src/lib/sync.ts` and auth client code, header UI in `src/App.tsx`.
- Config: `wrangler.jsonc` (`main`, `d1_databases`, `run_worker_first` for `/api/*`), new Worker secrets (email provider API key), CI deploy step for migrations.
- Dependencies: `@simplewebauthn/server` and `@simplewebauthn/browser`.
- External: an email-sending service account (Resend assumed) for one-time codes.
- Out of scope: sharing between users, live push updates (sync happens on launch, focus, reconnect and after edits), per-item merging, data export, social login.
