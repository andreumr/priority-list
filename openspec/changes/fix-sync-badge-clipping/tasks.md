## 1. Fix

- [x] 1.1 Remove the padding and negative margin from `.sync-status-button` and stop the badge truncating its label; keep hover underline and focus ring
- [x] 1.2 Keep the account button as the item that shortens when the header is tight

## 2. Verification

- [x] 2.1 In real Chromium at 360, 390 and 412 px with a long account email, check each state label (`Synced`, `Syncing…`, `Offline · pending`, `Sync error`) is not truncated
- [x] 2.2 Run `npm test` and `npm run build`
