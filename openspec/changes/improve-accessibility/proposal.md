## Why

A keyboard and screen-reader audit found a few clear gaps in an otherwise clean app (axe reports no violations on the timeline): dialogs do not move or manage keyboard focus, Escape does not close the settings dialog, day rows are announced as "Sat05/12", two header controls have tiny hit areas, and dialogs add a second banner landmark. These are cheap to fix and worth locking in with tests.

## What Changes

- Dialogs (day editor, settings/account, sign-in, delete-account) move focus in when opened, keep it from reaching the page behind, close on Escape, and return focus to the control that opened them.
- Each day row gets a spoken name with the date, whether it is today (`aria-current="date"`), and its due items and priorities.
- Enlarge the hit areas of the sync status and Today controls without changing how they look.
- Dialog headings stop creating a second banner landmark.
- Add automated axe checks and focus/Escape tests, and a short manual screen-reader checklist.

Deliberately out of scope: a full WCAG 2.2 AA target, 200% text and 320px reflow work, control-border contrast changes, reduced-motion handling, and any change to pinch or Ctrl+wheel zoom.

## Capabilities

### New Capabilities
- `accessibility`: keyboard focus handling in dialogs, descriptive day-row names, minimum hit areas for small controls, and landmark structure.

### Modified Capabilities
<!-- none -->

## Impact

- Code: `Timeline.tsx`, `DayEditorSheet.tsx`/`.css`, `AccountMenu.tsx`, `App.tsx`, `global.css`, `SyncStatusBadge.css`, a new shared dialog component, test setup shim.
- Tests: new axe and focus tests; `axe-core` as a dev dependency.
- No data, API, MCP or database changes; no new runtime dependencies.
