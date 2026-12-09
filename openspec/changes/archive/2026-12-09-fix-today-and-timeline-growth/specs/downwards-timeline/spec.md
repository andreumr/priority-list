# Spec Delta

## ADDED Requirements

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
