## Context

The header (`src/App.tsx`) has a title on the left and, on the right, the sync badge, the account button (gear or Sign in) and Today in that order; the column header row uses the same three-column grid as the day rows (`--col-date-width`, `1fr`, `--col-priority-width`). Only the priority column has a divider (`border-left` on `.day-priority-col`); the header row has none. Settings sections are `.sheet-section` blocks with titles but little vertical space between them. `public/icon.svg` is a full dark tile with the calendar kept inside the central safe zone (needed for the maskable install icon), and `index.html` uses it as the tab icon too. The earlier sync-badge clipping bug shows that the 360 px header has little slack.

## Goals / Non-Goals

**Goals:** the five small refinements in the proposal, with no horizontal overflow or truncated sync label at 360 px; colours stay as they are so the later theme change starts from a clean base.

**Non-Goals:** colours, dark mode, new settings, changing install or maskable icons, redesigning the timeline rows.

## Decisions

- **Dividers via the same border rule on both sides.** Give `.day-due-col` a `border-left` using `--color-border`, matching the priority column, and add equivalent left borders to the second and third spans of `.column-headers`. The date column's right padding stays so text does not touch the line. Rows keep their fixed height; borders are drawn inside the cells so zoom behaviour is unaffected.
- **Header order and mark.** Left cell: an inline SVG mark (the simplified tab-icon artwork, about 22 px) followed by the `h1`. Right cell, in DOM order: sync badge, Today button, account button. The `AccountMenu` already renders its trigger as one element; it moves after Today in `App.tsx` without changing its own code.
- **Title only when it fits.** A CSS media query at `min-width: 420px` shows the title text; below it the text is visually hidden with the usual visually-hidden pattern (not `display: none`), so the `h1` stays in the accessibility tree and tests that look for the title keep working. The mark carries `aria-hidden`. 420 px leaves room for the longest sync label ("Local only") plus Today and the gear next to mark and title; the exact breakpoint is confirmed by measuring at 360, 390, 420 and 720 px while applying.
- **Settings spacing.** Add a top margin (and a hairline `border-top` between sections) to `.sheet-section` siblings inside the settings view, rather than changing the day editor sheet that shares the class: scope it to the settings container.
- **Tab icon.** A new `public/favicon.svg`: red crosshair on a calendar card that fills the square with a small corner radius, thicker strokes, no grid lines, no binder rings. `index.html` links it as the main `rel="icon"` (SVG), keeps `apple-touch-icon` and the manifest icons as they are, and a 32 px PNG is added as a fallback for browsers without SVG favicon support only if needed. `icon.svg` stays the source for the install icons.
- **Service worker.** New static files must be precached so the offline app still shows its tab icon; check the Workbox glob in `vite.config.ts` covers `favicon.svg`.

## Risks / Trade-offs

- A 22 px mark plus hidden title text means the header has no visible app name on phones. Acceptable: the home-screen name and the page `title` still say "Priority Calendar", and the mark is the app's identity.
- The breakpoint is a judgement call; too low truncates, too high hides the title on tablets. Mitigated by measuring while applying.
- A separate favicon can drift from `icon.svg`. Mitigated by keeping both simple and noting in the README or design that `icon.svg` is the install source and `favicon.svg` is the tab version.

## Migration Plan

None. Static assets and CSS only; ships with the normal deploy. Browsers cache favicons aggressively, so the new tab icon may take a hard refresh or a few days to appear for the person who already has the site open.
