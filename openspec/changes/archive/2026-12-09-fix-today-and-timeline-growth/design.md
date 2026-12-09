# Design

## Context

The app is a client-only SPA. `App` computes `todayIso` once via `useMemo`. `Timeline` keeps `rangeStart`/`rangeEnd`, extends them by 60 days near either edge, never shrinks them, renders one `<button>` per day in the range, and reports the range to `App`, which reloads records for the whole (growing) range. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Keep DOM size and loaded data constant during long sessions.
- Keep Today correct for long-lived tabs.
- Preserve existing scroll anchoring (prepend compensation, pinch/ctrl+wheel zoom anchoring).

**Non-Goals:**
- Any storage or sync changes (deferred to multi-device work).
- A third-party virtualization library.

## Decisions

### 1. Hand-rolled windowing using the uniform row height
Rows all have height `dayHeight`, so the first and last visible index are `floor(scrollTop / dayHeight)` and `ceil((scrollTop + clientHeight) / dayHeight)`. Render that slice plus an overscan buffer, inside a list whose total height is `dayCount * dayHeight` with the slice offset by top padding. Alternative: `react-window`/`@tanstack/virtual`; rejected as an extra dependency for a case the fixed row height makes trivial, and because zoom changes `dayHeight` continuously.

### 2. Keep the edge-extension logic, but only for total height
`rangeStart`/`rangeEnd` still extend so scrolling feels endless and the prepend scroll compensation keeps working; since only the window renders, a large range costs nothing. Alternative: a very large fixed range; rejected because it hard-codes a limit and weakens the "continuous" requirement.

### 3. Load records for the window, not the range
`Timeline` reports the visible window plus a buffer (for example one viewport on each side) to `App`; `App` loads that window and replaces `records` with it. Window reports are debounced to scroll idle or animation frames to avoid a read per scroll event. Alternative: cache and merge everything seen; rejected as it reintroduces unbounded growth.

### 4. Today as state driven by a date ticker
Replace the `useMemo` with state updated by a timeout scheduled for the next local midnight and by `visibilitychange`. The initial scroll stays tied to first mount; a later date change moves the highlight but does not move the user's scroll, only the Today button does. Alternative: minute polling; rejected as wasteful versus a timeout plus visibility check.

### 5. Workflow token permissions
Add top-level `permissions: contents: read`. The workflow only needs to check out code; the deploy authenticates with the Cloudflare secrets, not `GITHUB_TOKEN`.

### 6. Untrack `example.txt`
`git rm --cached example.txt` and add it to `.gitignore`; the file stays on disk. It remains in git history; purging history is not planned.

## Risks / Trade-offs

- Blank flash when scrolling fast beyond the overscan → size overscan in viewport multiples and test at minimum zoom where many rows fit.
- Anchoring regressions when rows are prepended or zoom changes → existing anchoring code is kept and covered by tests; windowing only changes which rows mount.
- `setTimeout` for midnight can drift or be throttled in background tabs → also re-check on `visibilitychange`.
- jsdom has no layout, so windowing tests must stub `clientHeight`/`scrollTop` → test the index-window calculation as a pure function in `src/lib`.
