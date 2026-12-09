# Proposal

## Why

With accounts in place (`add-user-accounts`), the calendar can follow a person across devices. Today entries live only in one browser's IndexedDB, so a second device sees nothing and clearing browser data loses everything.

## What Changes

- Add local-first sync: the UI keeps reading and writing IndexedDB; changes push to the account in the background and remote changes are pulled, merged per day with last-write-wins on `updatedAt`.
- Add `GET/POST /api/sync` on the Worker backed by a `days` table in D1.
- Record deletions as tombstones so clearing a day on one device clears it on the others.
- On first sign-in, merge existing local data with the account's instead of discarding either.
- Show a sync status (signed out, syncing, up to date, offline with pending changes, error) in the header.
- **BREAKING (internal)**: IndexedDB moves to version 2 (deletion markers, dirty flags, sync metadata) with an automatic upgrade that preserves existing data.

## Capabilities

### New Capabilities
- `cross-device-sync`: Background push/pull of day records between a device and the account, conflict rule, tombstones, offline behavior, validation, first-sign-in merge, and visible status.

### Modified Capabilities
- `browser-persistence`: Local storage stays the UI's source of truth, signed in or not, and existing local data survives the v2 upgrade.

## Impact

- Prerequisite: `add-user-accounts` is applied and merged (sessions, `users` table, Worker + D1 pipeline).
- Code: `migrations/0002_days.sql`, `src/worker/` sync handlers, `src/lib/repository.ts` (v2 upgrade, tombstones, dirty flags, remote-apply), new `src/lib/sync.ts`, header status in `src/App.tsx`.
- No new dependencies or infrastructure.
- Out of scope: real-time push, sharing, per-item merge, data export.
