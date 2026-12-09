# Proposal

## Why

A review found three issues worth fixing before exploring multi-device: "Today" is computed once at page load and goes stale when the app stays open past midnight; the timeline renders every day it has ever extended to and never trims, so long sessions grow the DOM and the reload range without bound; and CI runs with default GitHub token permissions. A personal sample file (`example.txt`) is also committed to the repo.

## What Changes

- Make "Today" follow the real current date while the app stays open (midnight rollover and tab refocus).
- Render only the day rows near the viewport (rows have a uniform height) and load records only for that window plus a buffer, instead of an ever-growing range.
- Restrict the GitHub Actions workflow token to read-only repo contents.
- Untrack `example.txt` and add it to `.gitignore`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `downwards-timeline`: Today tracks the current date while open; rendering and data loading are bounded to the viewport window.

## Impact

- Code: `src/App.tsx` (Today state, windowed range loading), `src/components/Timeline.tsx` (row windowing), `src/lib/dates.ts`.
- CI: `.github/workflows/deploy.yml`. Repo: `.gitignore`, `example.txt` untracked (it stays in git history).
- No new dependencies, no storage changes.
- Out of scope: export/import, persistent-storage request and other storage work (deferred to the multi-device exploration), vitest upgrade, PWA support, the localStorage fallback split.
