# Accessibility checklist

Run by hand before releases that touch the interface, in both themes. Automated axe checks in `npm test` cover only what can be detected without layout or a real screen reader.

## Keyboard only

- [ ] Tab reaches every control in a sensible order; the focus ring is always visible.
- [ ] Enter on a day row opens the editor with focus inside it; Escape saves and closes; focus returns to that row.
- [ ] Settings, sign-in and delete-account dialogs: focus lands inside, the page behind is unreachable, Escape closes, focus returns to the opener.

## Screen reader (VoiceOver on iOS/macOS, TalkBack on Android, NVDA on Windows)

- [ ] A day row is announced as "Sat 05/12, Saturday 5 December, [today.] N due items: ... N priorities: ...", and today as the current date.
- [ ] Opening a dialog announces its name (day, Settings or Account); closing returns to the opener.
- [ ] Sync status changes and errors are announced without moving focus.
- [ ] Delete buttons say which entry they remove ("Delete due item 2").
