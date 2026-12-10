# Design

## Context

This is a greenfield, mobile-first personal planning web application inspired by a personal plain-text planning file (`example.txt`, no longer tracked). See `proposal.md` for motivation and `specs/` for behavioral requirements.

Key constraints shaping the design:
- Mobile browser is the primary runtime; desktop browsers should also work cleanly.
- Every day row must maintain the exact same vertical pixel height at the active zoom level.
- Data is stored locally in the browser in v1 (no backend, no auth, no export/import), structured so remote sync can be added later.

## Goals / Non-Goals

**Goals:**
- Smooth 60fps scrolling and pinch-to-zoom on mobile touchscreens with zero vertical layout shift between empty and busy days.
- Visually faithful adaptation of `example.txt`: `Weekday DD/MM` | `Due / Events` | `Priority (<=2)` in a neat, minimal English interface.
- Clean separation between timeline UI, domain rules, and browser storage (`DayRepository`).

**Non-Goals:**
- Backend API, authentication, multi-user support, or live sync in v1.
- JSON/CSV export or import UI in v1.
- Structured item metadata (completion checkboxes, categories, subtasks, notes drawers) or multi-day drag/paint gestures.

## Decisions

### 1. Stack: TypeScript + Vite + React with CSS Custom Properties
- **Choice**: Use Vite + React + TypeScript with plain CSS / CSS Modules driven by CSS custom properties (e.g., `--day-height`).
- **Rationale**: Lightweight bundle, fast mobile startup, strict type safety for date math and the `DayRepository` boundary, and direct 60fps CSS-variable updates for `--day-height` during pinch gestures without heavy UI-library overhead.
- **Alternatives considered**: Vanilla TypeScript DOM manipulation (lighter bundle, but more boilerplate for modal/sheet state and list updates); Next.js/SSR (unnecessary server complexity for a local-first SPA).

### 2. Uniform Day-Row Height & Rolling Continuous Stream
- **Choice**: Render a rolling window of contiguous calendar days (e.g., 60 days before Today through 180 days after Today on initial load), expanding in 60-day chunks when scrolling near top or bottom edges. Every row fixes `height: var(--day-height)` with `overflow: hidden`.
- **Rationale**: Fixed pixel height guarantees that any span of $N$ days always takes $N \times H$ pixels, preserving the spatial time-distance feel. Extending in chunks avoids rendering thousands of DOM nodes while feeling infinite.
- **Scroll stability**: When prepending past days above the viewport, adjust `scrollTop += addedDays * dayHeight` synchronously so the user's current scroll position (and Today on launch) does not jump.

### 3. Pinch-to-Zoom & Anchor Preservation
- **Choice**: Set `touch-action: pan-y` on the vertical timeline container so 1-finger vertical scrolling stays native and inertial, while tracking 2-finger touch sequences (`touchstart` / `touchmove` with `touches.length === 2`) to compute distance scale deltas and update `dayHeight` clamped to `[36px, 132px]` (default `68px`). Also handle desktop trackpad `wheel` with `ctrlKey` for laptop testing.
- **Anchor math**: Compute the vertical offset of the pinch midpoint relative to the scroll container, identify the day index under the midpoint, and update `scrollTop` proportionally as `dayHeight` changes so the pinched region stays stationary under the user's fingers.
- **Alternatives considered**: Global `user-scalable=no` meta viewport (hurts accessibility and doesn't give adaptive pill reflow); zoom-only buttons (rejected because the user explicitly wants pinch-to-zoom). A small non-intrusive "Today" button in a minimal sticky bar lets the user snap back to Today anytime.

### 4. Adaptive Density Without `(+N)` Collapsing
- **Choice**: Drive row presentation from `dayHeight`:
  - **Expanded (`dayHeight >= 76px`)**: `Due / Events` and `Priority` render as crisp stacked plain-text lines inside the row.
  - **Compact / Pill (`dayHeight < 76px`)**: Entries render as horizontal/flex-shrinking compact pills (`min-width: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap`) so **every** item remains visible as its own pill—never replaced by `(+N)`—even when labels truncate to 2–4 characters.
- **Rationale**: Preserves peripheral visibility of busy days when zoomed out to 3–6+ weeks per phone screen.

### 5. Simple Per-Day Sheet Editor
- **Choice**: Tapping any day row (or pill) opens a clean bottom-sheet / modal editor for that specific date showing the full `<Weekday> DD/MM` header, all `Due / Events` entries (add/edit/delete plain text), and up to 2 `Priority` entries (disabling/hiding the "+ Add priority" control once 2 exist).
- **Rationale**: Keeps the timeline completely uncluttered while letting users read truncated pills in full and make quick single-handed edits on mobile.

### 6. Sync-Ready Browser Storage (`IndexedDB` behind `DayRepository`)
- **Choice**: Key each day by canonical local ISO date `"YYYY-MM-DD"`:
  ```ts
  interface DayRecord {
    date: string;         // "YYYY-MM-DD"
    dueItems: string[];   // 0..N plain-text titles
    priorities: string[]; // 0..2 plain-text titles
    updatedAt: number;    // epoch ms, ready for future sync LWW/merge
  }
  ```
  Access storage only through a `DayRepository` interface (`loadRange`, `saveDay`, `subscribe`), implemented by `IndexedDbDayRepository` (with a simple in-memory/localStorage fallback if IndexedDB is blocked in private browsing). Empty days (`dueItems.length === 0 && priorities.length === 0`) are pruned from storage.
- **Rationale**: `YYYY-MM-DD` keys prevent year-boundary collisions across `DD/MM` labels, and `updatedAt` + repository isolation allow plugging in a remote sync engine later without touching UI components.

## Risks / Trade-offs

- **Browser pinch vs custom pinch conflict**: On some mobile browsers, 2-finger pinch can trigger native page zoom unless `touchmove` calls `preventDefault()` while 2 fingers are active -> **Mitigation**: Handle `touchmove` with `{ passive: false }` only when `touches.length === 2` on the timeline element so 1-finger native scroll stays smooth and unblocked.
- **Very busy day at minimum zoom (`36px`)**: A day with 4–5 `Due / Events` pills on a 360px screen has limited horizontal width -> **Mitigation**: Use `flex-wrap: nowrap` with `flex: 0 1 auto` and tiny minimum pill width in the tightest zoom tier so up to ~5–6 tiny pills remain individually visible without overflowing vertically.
- **Date timezone drift**: Using UTC (`toISOString()`) can shift dates near midnight in `+01:00` / negative timezones -> **Mitigation**: Perform all `YYYY-MM-DD` formatting and day arithmetic using local calendar year/month/day components (`new Date(y, m, d)`), never UTC ISO string slicing.
