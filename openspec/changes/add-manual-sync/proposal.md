## Why

Sync only runs after your own edits and on launch, focus and reconnect, with no polling. When it shows "Sync error" or "Offline · pending" the next retry can be a long backoff away, and when it shows "Synced" there is no way to ask for a fresh pull. The header badge looks like the place to click, but it is a passive label.

## What Changes

- The sync status badge becomes a button while signed in: clicking it syncs now (push pending changes, pull remote ones).
- A manual sync cancels any waiting retry and resets the backoff, so it runs immediately.
- While a sync is already running the click is ignored, and when signed out the badge stays a plain "Local only" label.
- The tooltip says "Click to sync now" and the control is keyboard accessible with a visible focus style.
- Client only: no server, protocol or storage change.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `cross-device-sync`: adds a requirement for on-demand sync from the status indicator.

## Impact

- `src/lib/sync.ts` (a `syncNow` operation that clears the retry timer and failure count), `src/components/SyncStatusBadge.tsx/.css/.test.tsx`, `src/App.tsx` wiring, `src/lib/sync.test.ts`, `src/App.test.tsx`.
- README one-line mention.
