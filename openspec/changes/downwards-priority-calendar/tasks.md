# Tasks

## 1. Project Scaffolding & Test Harness

- [ ] 1.1 Initialize Vite + React + TypeScript project with mobile-friendly viewport settings and unit/component test runner (Vitest + Testing Library), verifying `npm run dev` and `npm test` start cleanly
- [ ] 1.2 Establish base global CSS tokens (typography, spacing, subtle hairline dividers, Today highlight, `--day-height` custom property) and verify the app renders a clean English shell in desktop and mobile viewports

## 2. Date Stream & Browser Persistence Layer

- [ ] 2.1 Implement local calendar date utilities (`YYYY-MM-DD` keys, contiguous date-range generation across month/year boundaries, and English `Weekday DD/MM` formatting) and verify unit tests cover December-to-January rollovers and leap years
- [ ] 2.2 Define the `DayRecord` model (`dueItems`, capped `priorities <= 2`, `updatedAt`) and sync-ready `DayRepository` interface with `IndexedDbDayRepository` (plus fallback when IndexedDB is unavailable), verifying persistence round-trip tests pass across simulated reloads

## 3. Uniform-Height Continuous Timeline & Pinch-to-Zoom

- [ ] 3.1 Build the continuous downwards timeline component displaying `<Weekday> DD/MM` | `Due / Events` | `Priority` columns with identical `var(--day-height)` across empty and busy days, verifying auto-scroll to Today on launch and stable `scrollTop` when extending past/future date chunks
- [ ] 3.2 Implement pinch-to-zoom (`touch-action: pan-y` with 2-finger pinch tracking and desktop `ctrl+wheel` fallback) anchored to the pinch vertical midpoint, verifying `dayHeight` stays clamped within bounds without triggering page zoom
- [ ] 3.3 Implement adaptive row rendering so expanded zoom displays readable text lines while zoomed-out heights render every entry as an individual truncated pill (no `(+N)` collapse), verifying component tests confirm 3 due items stay 3 distinct pills at minimum zoom

## 4. Simple Per-Day Editor & Polish

- [ ] 4.1 Build the tap-to-open per-day editor sheet showing the full English `Weekday DD/MM` label, full untruncated `Due / Events` and `Priority` entries, add/edit/delete controls, and a hard cap of 2 `Priority` items, verifying UI tests confirm cap enforcement and immediate persistence
- [ ] 4.2 Run full build, typecheck, and test suite (`npm run build && npm test`) and manually verify mobile layout, Today launch scroll, uniform row height, and pinch-to-zoom pill transitions in a mobile-sized browser viewport
