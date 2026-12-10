# Design

## Context

Audit baseline: axe finds 0 violations on the timeline in both themes. Dialogs are `<section role="dialog" aria-modal>` with no focus handling; AccountMenu has no Escape handler; DayEditorSheet closes on a `window` keydown; rows are unlabelled buttons that read as "Sat05/12" followed by entries; sheet `<header>` creates a second banner; Today is 57x25 and sync status 40x14.

## Goals / Non-Goals

**Goals:**
- Fix the clear keyboard and screen-reader gaps without changing the look.
- Make regressions fail the test suite.

**Non-Goals:**
- Full WCAG 2.2 AA conformance, text-size reflow, contrast token changes, reduced motion, zoom or density changes.
- Running VoiceOver, TalkBack or NVDA.

## Decisions

1. **Native `<dialog>` with `showModal()`** for all dialogs, in one shared `Dialog` component. It gives focus in, an inert background, Escape (`cancel` event) and scrim styling. The component restores focus to the previously focused element on unmount, and moves focus to the first control when the content is swapped (AccountMenu views). Backdrop click closes via a click on the dialog element outside the panel. jsdom lacks `showModal`/`close`, so the test setup adds a shim. Native Tab leaves the dialog for the browser interface after the last control and comes back; this is accepted (the page behind is still unreachable).
2. **Row name via `aria-label`** built by a pure `describeDay` function, starting with the visible text ("Sat 05/12") so voice control can use it, then the spoken date, `today`, and the entries. A space between the weekday and day/month spans makes the visible text read "Sat 05/12" instead of "Sat05/12". `aria-current="date"` on today's row.
3. **Hit areas** via `::before` pseudo-elements extending the click area (inset -4px; sync status -9px/-6px), so nothing visible moves.
4. **Banner**: sheet `<header>` becomes a `<div>` with the same class; `.app-header` stays the only banner.
5. **Tests**: `axe-core` run in vitest (colour contrast and target size disabled, jsdom cannot judge them), plus focus/Escape/focus-return and row-name tests through `App`. Target sizes and keyboard behaviour in a real browser are checked once with a Playwright script during apply and reported in the PR.

## Risks / Trade-offs

- jsdom shim hides real dialog behaviour; the one-off real-browser run is the real check.
- The row name repeats the date ("Sat 05/12, Saturday 5 December"), a little redundant when spoken, in exchange for matching the visible label.
