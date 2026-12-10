# Tasks

## 1. Dialogs and focus

- [ ] 1.1 Create a shared `Dialog` component on native `<dialog>` + `showModal()` (focus in, inert background, Escape, focus restore, refocus when content changes) and a jsdom test shim
- [ ] 1.2 Move DayEditorSheet onto it, keeping save-on-every-close and returning focus to the day's row
- [ ] 1.3 Move AccountMenu (settings, sign-in, delete-account views) onto it with Escape support
- [ ] 1.4 Replace the sheet `<header>` with a non-banner element

## 2. Row names

- [ ] 2.1 Add `describeDay` with unit tests (entries, empty day, today, singular/plural)
- [ ] 2.2 Apply it as the row `aria-label`, add `aria-current="date"` on today, and a space between the weekday and day/month spans

## 3. Hit areas

- [ ] 3.1 Enlarge hit areas of sync status and Today (and Sign in) to at least 24px, aiming for 32px tall, with no visual change

## 4. Tests and checks

- [ ] 4.1 Add axe-core tests for timeline, day editor, settings, sign-in and delete-account views, plus a single-banner check
- [ ] 4.2 Add tests: focus moves in, Escape closes and restores focus, Escape in the day editor saves
- [ ] 4.3 Update existing tests that look up rows by their old names
- [ ] 4.4 One-off Playwright run in light and dark at 360px: axe with contrast, hit-area sizes, Tab never reaching the page behind a dialog, focus return; report results in the PR
- [ ] 4.5 Write `docs/accessibility-checklist.md` (manual keyboard and screen-reader checks)
- [ ] 4.6 Run `npm test`, build and `openspec validate improve-accessibility`
- [ ] 4.7 Real-device check after deploy: a phone screen reader can open and edit a day
