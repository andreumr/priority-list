# Tasks

## 1. Repo and CI hygiene

- [x] 1.1 Run `git rm --cached example.txt`, add `example.txt` to `.gitignore`, and verify `git status` shows it untracked-and-ignored and the file still exists on disk
- [x] 1.2 Add `permissions: contents: read` to `.github/workflows/deploy.yml` and verify the YAML parses and the next push to `main` still deploys

## 2. Today tracking

- [x] 2.1 Replace the one-shot `todayIso` in `src/App.tsx` with state refreshed at the next local midnight and on `visibilitychange`, with a fake-timer test that crosses midnight and asserts the Today highlight moves; verify `npm test` passes
- [x] 2.2 Add a test that the Today button scrolls to the new current date after a date change, and verify it passes

## 3. Bounded timeline

- [x] 3.1 Add a pure window-calculation function in `src/lib` (visible index range plus overscan from scrollTop, viewport height, day height, total count) with unit tests for edges and zoom levels; verify tests pass
- [x] 3.2 Render only the windowed rows in `src/components/Timeline.tsx` with top/bottom spacing so total height and scroll position are unchanged, and verify existing Timeline tests still pass plus a new test that the row count stays bounded after extending the range many times
- [x] 3.3 Report the visible window plus buffer to `App` and load records only for it (debounced), replacing rather than accumulating `records`, with a test that scrolling to a new window loads its entries and drops the old ones; verify tests pass
- [x] 3.4 Run `npm run build`, then manually in `npm run dev` verify no jump when prepending, pinch/ctrl+wheel zoom stays anchored, the Today button works, and the DOM row count stays constant after long scrolling

## Workflow follow-up

- Work on branch `fix-today-and-timeline-growth`; archive the change before merging.
