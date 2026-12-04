# Proposal

## Why

Maintaining a continuous downwards priority planner in a plain text file (`example.txt`) breaks down on a phone, requires manually typing dates across months, and suffers from tab-width collisions whenever a day has 2–3 due projects or events. Building a minimal, mobile-first web app preserves the spatial "true time distance" of the plain-text workflow while solving mobile access, continuous date generation, and zoomed overview readability.

## What Changes

- Introduce a mobile-first web application implementing a continuous downwards calendar with English UI and weekday labels formatted as `<Weekday> DD/MM`.
- Auto-generate a continuous stream of days (past and future) that auto-scrolls to Today on launch and enforces an identical vertical height per day row at any zoom level.
- Support pinch-to-zoom on the timeline so items adapt between readable stacked lines when zoomed in and compact individual truncated pills when zoomed out (never collapsing into `(+N)` badges).
- Support two plain-text entry lanes per day: `0..N` due projects/events (`Due / Events`) and `0..2` daily priorities (`Priority`, capped at 2), edited through a simple per-day tap editor with full titles visible.
- Persist entries locally in the browser behind a clean storage boundary to allow future multi-device sync expansion (no export/import in v1).

## Capabilities

### New Capabilities
- `downwards-timeline`: Continuous auto-generated downwards calendar (`Weekday DD/MM`), Today launch anchor, uniform day-row height invariant, and pinch-to-zoom adaptive rendering (full lines vs individual truncated pills).
- `daily-planning`: Per-day plain-text `Due / Events` (`0..N`) and capped `Priority` (`0..2`) model, shorthand-friendly entries, and simple per-day tap-to-view/edit flow.
- `browser-persistence`: Browser-local storage of daily entries abstracted behind a repository interface for future sync expansion.

### Modified Capabilities
<!-- None: greenfield project with no existing capabilities. -->

## Impact

- Greenfield frontend web application to be scaffolded in the repository (no existing application code or backend services affected).
- Targets mobile browsers first (touch pinch-to-zoom and responsive layout) while remaining usable on desktop.
- No backend infrastructure, authentication, or export/import tooling in v1.
