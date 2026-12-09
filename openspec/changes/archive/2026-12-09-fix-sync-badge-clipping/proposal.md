## Why

After sync became clickable, the header status is cut off on phones: at 360 to 412 px wide it shows "Sy…" instead of "Synced". The button inside the status badge uses padding plus an equal negative margin to enlarge its tap area, but the badge clips its contents on narrow screens, so the button's 4 px of left padding is cut off and the label no longer fits its box.

## What Changes

- Remove the padding/negative-margin trick from the sync status button so the label occupies exactly the badge's box; keep the focus ring and hover underline.
- Make sure the badge never truncates its own label at phone widths; if the header is short of space, the account button (which can already be shortened) gives way first.
- Add a regression check at phone widths for every status label.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `cross-device-sync`: the visible sync state must stay fully legible on narrow screens.

## Impact

- `src/components/SyncStatusBadge.css` (and a check in `SyncStatusBadge.test.tsx` or a browser check, since jsdom does not lay out CSS).
- No behavior, data or API change.
