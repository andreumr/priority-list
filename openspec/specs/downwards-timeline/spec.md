# downwards-timeline Specification

## Purpose

Provides a continuous, auto-generated downwards calendar timeline with uniform per-day vertical sizing, Today anchoring, and pinch-to-zoom density adaptation so users feel true time distance at any zoom scale.

## Requirements

### Requirement: Continuous auto-generated downwards calendar
The system SHALL display a continuous vertical stream of calendar days in English, rolling seamlessly across month and year boundaries without separating weeks or months into separate boxes or headers. Each day row SHALL display its abbreviated English weekday and date in `DD/MM` format (e.g., `Thu 03/12`, `Fri 01/01`).

#### Scenario: Month and year rollover in the day stream
- **WHEN** the user scrolls from December 31 into January 1
- **THEN** the timeline displays `DD/MM` rolling directly from `31/12` to `01/01` in consecutive uniform rows with no month-divider row inserted

#### Scenario: Continuous scrolling past initial range
- **WHEN** the user scrolls near the top or bottom edge of the currently rendered date range
- **THEN** the timeline extends automatically with additional contiguous days without manual date entry

### Requirement: Auto-scroll to Today on launch
The system SHALL highlight the current local calendar date ("Today") and automatically position Today into view when the application launches.

#### Scenario: Application launches
- **WHEN** the user opens the application
- **THEN** Today's row is visually highlighted and scrolled into the initial viewport with upcoming days extending downwards below it

### Requirement: Uniform day-row height invariant
Every day row visible in the timeline SHALL occupy the exact same vertical pixel height at the active zoom level, regardless of whether the day has zero entries, multiple due events, or two priorities.

#### Scenario: Empty day compared with a busy day
- **WHEN** a day with no entries and a day with 3 due events and 2 priorities are rendered at the same zoom level
- **THEN** both day rows have the identical vertical height

### Requirement: Pinch-to-zoom with adaptive item rendering
The system SHALL support pinch-to-zoom gestures on the timeline to adjust the uniform day-row height smoothly between zoomed-in and zoomed-out scales without triggering full-page browser zoom. At zoomed-in heights, entries SHALL render as readable text lines; at zoomed-out heights, every entry SHALL remain rendered as an individual compact pill (truncating its label if needed) and MUST NOT collapse multiple entries into a summary count such as `(+N)`.

#### Scenario: Zooming in reveals readable text
- **WHEN** the user pinches outward to increase the uniform day-row height
- **THEN** each day row expands uniformly and entries transition into readable multi-line text where space permits

#### Scenario: Zooming out preserves individual item pills
- **WHEN** the user pinches inward to decrease the uniform day-row height on a day with 3 due events
- **THEN** all 3 due events remain visible as 3 distinct truncated pills rather than being replaced by a `(+N)` counter

### Requirement: Today tracks the current date while open
The system SHALL treat the device's current local date as Today at all times, updating the Today highlight and the target of the Today button when the date changes while the application remains open.

#### Scenario: Application left open past midnight
- **WHEN** the local date changes from one day to the next while the application is open
- **THEN** the new date becomes highlighted as Today and the previous date loses the highlight without a reload

#### Scenario: Tab regains focus on a later day
- **WHEN** the application was backgrounded across a date change and becomes visible again
- **THEN** Today reflects the current date, and the Today button scrolls to it

### Requirement: Bounded rendering and data loading
The system SHALL render and load day data only for rows near the visible viewport, so the number of rendered day rows and the size of the loaded record set stay bounded regardless of how far the user has scrolled.

#### Scenario: Long scrolling session
- **WHEN** the user scrolls through hundreds of days in either direction
- **THEN** the number of day rows in the DOM stays within a small constant multiple of the viewport capacity

#### Scenario: Records appear for newly visible days
- **WHEN** the user scrolls to a day outside the previously loaded data
- **THEN** that day's saved entries are loaded and shown without a reload

#### Scenario: Scroll position and Today anchoring preserved
- **WHEN** rows enter or leave the rendered window while scrolling or zooming
- **THEN** the visible rows do not jump and Today still scrolls into view from the Today button

### Requirement: Column dividers
Every day row and the column header row SHALL show a vertical divider between the Day and Due / Events columns and another between the Due / Events and Priority columns, drawn the same way, so the three columns read as aligned vertical lanes from the header down through the timeline.

#### Scenario: Dividers in rows and header
- **WHEN** the timeline is shown
- **THEN** each day row and the column header row show a vertical line between Day and Due / Events and a vertical line between Due / Events and Priority

#### Scenario: Dividers do not change row height
- **WHEN** the dividers are shown at any zoom level
- **THEN** day rows keep their uniform height and the dividers span the full row height

### Requirement: Red Today highlight
Today's row SHALL be highlighted in red: a stripe on its left edge, red weekday and date text, and a faint red tint behind the row, in both themes. No other row state SHALL use this colour.

#### Scenario: Today row
- **WHEN** the timeline shows the current date
- **THEN** that row has the red stripe, red weekday and date text and a faint red tint, and remains distinguishable from weekend rows in both themes

### Requirement: Hover effects only where hovering exists
Hover styling of day rows and buttons SHALL apply only on devices that can hover. On touch devices a row or button SHALL show a brief pressed effect that ends when the finger lifts or scrolls away, and SHALL never keep a tint that resembles the weekend colour.

#### Scenario: Long-press then scroll on a phone
- **WHEN** a person presses a day row on a touch device and scrolls without lifting the finger, then lifts it
- **THEN** the row returns to its normal colour and does not stay tinted

#### Scenario: Mouse hover
- **WHEN** a person moves a mouse over a day row
- **THEN** the row shows a hover tint that differs from the weekend colour
