# Design

## Context

`add-user-accounts` provides authenticated sessions, the `users` table, the Worker `/api` router, a D1 binding and migrations in CI. The UI talks only to `DayRepository` (`loadRange`, `saveDay`, `subscribe`) over IndexedDB (version 1, key `date`) with a localStorage fallback. Records are `{ date, dueItems, priorities (max 2), updatedAt }`; clearing a day currently deletes the row. See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- A second device shows the same entries shortly after a sync trigger; offline use keeps working.
- No data loss on upgrade or on first sign-in.
- The UI stays unaware of the network and still uses only the repository.

**Non-Goals:**
- Real-time push (websockets/Durable Objects), sharing, per-item merge, export/import.

## Decisions

### 1. Server: `days` table with a per-user change cursor
`migrations/0002_days.sql` adds `days(user_id, date, due_items json, priorities json, updated_at, deleted, seq)` with primary key `(user_id, date)` and a per-user `seq` counter that increases on every accepted write. Alternative: full-state diff per sync; rejected because cost grows with history.

### 2. Sync protocol: cursor pull and batch push
`GET /api/sync?since=<seq>` returns records (including tombstones) with `seq > since` and the new cursor. `POST /api/sync` accepts a batch of locally changed records; the server validates the whole batch first (date key, at most two priorities, valid `updatedAt`), then in one transaction keeps each incoming record only if its `updatedAt` is greater than the stored one (ties keep the server copy), and returns the winning record per date so the client adopts it. `updatedAt` is capped at server time plus a small allowance so a far-future device clock cannot dominate. Alternative: CRDTs; unnecessary for last-write-wins per day.

### 3. Local schema v2: tombstones and dirty flag
IndexedDB version 2 adds `deleted` and `dirty` to rows and a `meta` store for the sync cursor and last-synced account id. `saveDay` with an empty day writes a tombstone; `loadRange` filters tombstones out so the UI is unchanged. The upgrade copies existing rows with `deleted=false, dirty=false`; on first sign-in all existing rows are marked dirty so they upload. The localStorage fallback keeps working signed-out only. Alternative: a separate outbox store; rejected because one dirty flag per day suffices with last-write-wins.

### 4. Sync engine layered over the repository
`src/lib/sync.ts` wraps a `DayRepository`: after local writes it schedules a push, and it also runs on launch, `visibilitychange` and `online`. Triggers are coalesced and failures use capped exponential backoff. Applied remote records notify repository subscribers, so the existing App refresh path updates the timeline. Signing in to a different account than the one last synced asks before merging (the account id is stored in `meta`). It does nothing when signed out, keeping signed-out use free of API calls.

## Risks / Trade-offs

- Last-write-wins can overwrite a concurrent edit to the same day → accepted; device clock skew mitigated by the server-time cap.
- The v1→v2 upgrade runs on every existing install → covered by an upgrade test with a populated v1 database.
- An older cached SPA cannot open a v2 database → rollback is forward-fix, not downgrade.
- Sync only on triggers, so another device's edit can appear late → acceptable; real-time is a non-goal.
- Free-tier D1 write limits → one user's writes are tiny; see the scale discussion in the accounts change.

## Migration Plan

1. Merge after `add-user-accounts` is live; CI applies `0002_days.sql`, then deploys.
2. Signed-out users see no change; the IndexedDB upgrade runs silently.
3. Rollback: redeploy the previous Worker; the extra table is harmless.
