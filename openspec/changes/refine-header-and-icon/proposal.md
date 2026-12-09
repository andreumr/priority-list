## Why

Small layout and identity gaps show up in daily use: the Day column has no divider while the Priority column does, the header has no mark of its own and its controls are in an odd order, the settings sections sit tight against each other, and the browser tab icon is unreadable because the artwork shrinks inside the padding that installed-app icons need.

## What Changes

- Add a vertical divider between the Day and Due / Events columns, in every day row and in the column header row, matching the existing Due / Events to Priority divider.
- Header: app mark (the icon) next to the title on the left; on the right, Sync status, then Today, then the Settings (or Sign in) button. The title text is shown only when the screen is wide enough (about 420 px and up); below that only the mark is shown and the title stays available to screen readers, so the controls never get truncated.
- Settings sheet: clear vertical space between its sections.
- Browser tab icon: a separate, simplified icon whose artwork fills the square so it reads at 16 to 32 px. Installed-app, home-screen and maskable icons are unchanged.
- Out of scope: colours, dark mode and themes (their own change), the install icons, and any new settings.

## Capabilities

### New Capabilities

### Modified Capabilities
- `downwards-timeline`: adds a requirement for vertical dividers between all three columns of the timeline and its column header.
- `settings-menu`: the "Header entry points" requirement changes (mark and title on the left, Sync, Today, Settings or Sign in on the right, title text only on wider screens), and the sheet gets a section spacing requirement.
- `installable-app`: the "Installable application" requirement adds a browser tab icon that stays legible at small sizes.

## Impact

- `src/App.tsx` (header markup), `src/styles/global.css`, `src/components/Timeline.css`, `src/components/AccountMenu.css` and the settings section styles; tests that rely on header order or the title.
- New `public/favicon.svg` (plus a small PNG fallback if needed) and `index.html` icon links; `vite.config.ts` precache list if the new files need listing. No data, API, migration or dependency change.
