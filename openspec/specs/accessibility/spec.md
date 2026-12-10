# accessibility Specification

## Purpose

Keeps the application usable with a keyboard and a screen reader: dialogs manage focus, day rows have meaningful names, small controls are easy to hit, and the page structure is clean.

## Requirements

### Requirement: Dialog focus management
Every modal dialog (day editor, settings or account, sign-in, delete-account confirmation) SHALL move keyboard focus into the dialog when it opens, keep Tab and Shift+Tab from reaching the page behind it (focus cycles within the dialog or moves on to the browser's own interface), close on Escape, and return focus to the control that opened it when it closes.

#### Scenario: Opening moves focus in
- **WHEN** the user opens the settings dialog with the keyboard
- **THEN** focus lands on an element inside the dialog

#### Scenario: Page behind is unreachable
- **WHEN** the user presses Tab repeatedly in an open dialog
- **THEN** focus only visits controls of the dialog (or the browser's own interface), never the timeline behind it

#### Scenario: Escape closes and restores focus
- **WHEN** the user presses Escape in an open dialog
- **THEN** the dialog closes and focus returns to the control that opened it

#### Scenario: Day editor still saves on Escape
- **WHEN** the user presses Escape in the day editor with unsaved text typed
- **THEN** the day editor saves as it does for Done, closes, and focus returns to that day's row

### Requirement: Descriptive day row names
Each day row SHALL expose an accessible name that starts with the date text the row shows (for example "Sat 05/12"), then gives the full date, whether it is today, and its due items and priorities in words, because the column headers are not read by assistive technology. Today's row SHALL be marked as the current date.

#### Scenario: Row with entries
- **WHEN** a screen reader reaches the row for Saturday 5 December with two due items and one priority
- **THEN** it announces the date, then lists the due items and the priority, identifying which are which

#### Scenario: Today is announced
- **WHEN** a screen reader reaches today's row
- **THEN** the row is announced as the current date

#### Scenario: Empty day
- **WHEN** a screen reader reaches a day with no entries
- **THEN** the name states the date and that nothing is planned

### Requirement: Minimum hit area for small controls
The sync status and Today controls SHALL have a hit area at least 24 by 24 CSS pixels (aiming for 32 pixels tall), without changing their visual size or layout.

#### Scenario: Small header controls
- **WHEN** the sync status and Today controls are measured
- **THEN** each has a hit area of at least 24 by 24 CSS pixels

### Requirement: Single banner landmark
Each page SHALL expose exactly one banner landmark, including while a dialog is open.

#### Scenario: Dialog open
- **WHEN** the day editor is open
- **THEN** the page contains exactly one banner landmark

### Requirement: Automated accessibility checks
The test suite SHALL run an automated accessibility checker on the timeline, day editor, settings, sign-in and delete-account views and fail on any violation it can detect without layout.

#### Scenario: Regression caught
- **WHEN** a change adds a second banner landmark or an unlabelled button
- **THEN** the test suite fails
