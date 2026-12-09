## 1. Fix

- [ ] 1.1 Remove the padding and negative margin from `.sync-status-button` and stop the badge truncating its label; keep hover underline and focus ring
- [ ] 1.2 Keep the account button as the item that shortens when the header is tight

## 2. Verification

- [ ] 2.1 In real Chromium at 360, 390 and 412 px with a long account email, check each state label (`Synced`, `Syncing…`, `Offline · pending`, `Sync error`) is not truncated
- [ ] 2.2 Run `npm test` and `npm run build`
