## Why

The app has a single light theme, so it is harsh in the dark and ignores the device's dark-mode setting. A few visual details also cause trouble: a pressed day row on a phone keeps a hover tint that looks exactly like a weekend, the day editor's Delete buttons are muted grey and look disabled, blue is used for primary buttons and focus rings where the person wants neutral controls, and the Today highlight is blue while the app's identity (the icon) is a red crosshair.

## What Changes

- Add a light and a dark theme. By default the app follows the device setting and switches live when it changes; the person can override it with System, Light or Dark, remembered on that device.
- The saved choice is applied before the first paint (no flash of the wrong theme), the browser's address-bar colour follows the active theme, and native controls and scrollbars adapt.
- Settings sheet gets an Appearance section (System, Light, Dark). So the choice is reachable without an account, the Settings button is now shown in the header whether signed in or out; the Sign in button stays next to it while signed out, and a signed-out sheet shows only Appearance.
- Today's row is highlighted in red (left stripe, weekday and date text, and a faint tint), and the "Today" badge in the day editor matches. Controls stay neutral: primary buttons become black on white (white on black in the dark theme) and focus rings are neutral, so no blue accent remains. The amber due and indigo priority lane colours keep their hues, with dark-theme variants.
- Fix the sticky hover: row, button and badge hover effects apply only on devices that can hover; touch devices get a brief pressed effect that ends when the finger lifts, and no hover colour equals the weekend colour.
- Fix the day editor's Delete buttons so they read as clear, enabled, destructive actions (red text, neutral border). One red "danger" colour replaces the hardcoded reds.
- Out of scope: further accent colours or user-chosen palettes, syncing the theme between devices, changing the installed-app manifest colours (they cannot change at runtime), new fonts, and layout changes.

## Capabilities

### New Capabilities
- `appearance`: light and dark themes, following the system by default with a per-device manual override, applied before first paint.

### Modified Capabilities
- `settings-menu`: the Settings button is always shown in the header, and the sheet gains an Appearance section.
- `downwards-timeline`: Today's red highlight, and hover effects only where hovering is possible.
- `daily-planning`: the day editor's Delete controls look clearly actionable.

## Impact

- `src/styles/tokens.css` (two-theme tokens, new today, danger, hover tokens; blue accent removed), component CSS that hardcodes colours (`AccountMenu.css`, `SyncStatusBadge.css`, `Timeline.css`, `DayEditorSheet.css`, `global.css`), `index.html` (pre-paint script, theme-color metas), a new `src/lib/theme.ts`, `src/App.tsx`, `src/components/AccountMenu.tsx` (always-visible gear, Appearance section) and tests.
- No data, sync, API, migration or dependency change.
