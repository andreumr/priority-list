## 1. Engine

- [x] 1.1 Add `syncNow()` to the sync engine: cancel the retry timer, reset the failure count, request a sync; no-op when signed out
- [x] 1.2 Engine tests: click during backoff syncs immediately and resets backoff; click while running yields one follow-up run; no-op when stopped

## 2. UI

- [x] 2.1 Make `SyncStatusBadge` a button when an `onSync` handler is provided (signed-in states), keeping the plain label when signed out; add tooltip, keyboard support and focus style
- [x] 2.2 Wire `onSync` in `App` to the engine's `syncNow()` and update the badge and App tests (click retries after an error, pulls remote changes when synced, not interactive when signed out)

## 3. Verification and docs

- [x] 3.1 README one-line mention
- [x] 3.2 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [x] 3.3 In real Chromium against `wrangler dev`: edit on one device, click the badge on the other and see it appear without reloading
