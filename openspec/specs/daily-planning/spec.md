# daily-planning Specification

## Purpose

Defines the per-day two-column planning model (`Due / Events` and capped `Priority` slots) using plain-text entries and a simple per-day editor optimized for mobile reading and editing.

## Requirements

### Requirement: Two plain-text planning lanes per day
Each day SHALL support two distinct lanes: an unbounded `Due / Events` list (`0..N` plain-text entries) and a `Priority` list (`0..2` plain-text entries). Entries SHALL be stored as plain text without required type pickers, completion checkboxes, or detail sub-notes, allowing the user to include inline shorthand such as `?`, `~`, or `!!!` directly in entry titles.

#### Scenario: Day holds multiple due items alongside priorities
- **WHEN** a user adds 3 plain-text entries to `Due / Events` and 2 plain-text entries to `Priority` on the same day
- **THEN** all 3 `Due / Events` entries and both `Priority` entries are preserved and displayed on that day's row

#### Scenario: Priority lane enforces a maximum of two entries per day
- **WHEN** a day already has 2 `Priority` entries
- **THEN** the system prevents adding a 3rd `Priority` entry on that day while still allowing existing entries to be edited or removed

### Requirement: Simple per-day tap-to-view and edit flow
Tapping a day row or any of its pills/entries SHALL open a clean per-day editor in English displaying the day's label and the full untruncated text of all `Due / Events` and `Priority` entries for that day, allowing the user to add, edit, or delete entries.

#### Scenario: Inspecting truncated pills from zoomed-out view
- **WHEN** the user is zoomed out and taps a day row whose pills are visually truncated
- **THEN** the per-day editor opens showing the complete text of every entry on that day

#### Scenario: Adding, editing, and deleting an entry
- **WHEN** the user opens a day's editor, adds a new `Due / Events` entry, modifies a `Priority` entry, or removes an entry, and confirms/closes
- **THEN** the timeline immediately reflects the updated plain-text entries for that day within the uniform row height

### Requirement: Clear delete controls in the day editor
The Delete control of each entry in the day editor SHALL be visibly enabled and destructive: legible text at full strength in the danger red, not the muted style of a disabled control, with enough contrast against its background in both themes.

#### Scenario: Reading a Delete control
- **WHEN** the day editor shows entries
- **THEN** each entry's Delete control uses full-strength danger-red text with a visible border and does not look disabled

#### Scenario: Genuinely disabled controls
- **WHEN** a control is actually disabled (for example the delete-account confirmation before the email matches)
- **THEN** it is still shown dimmed so it can be told apart from enabled ones
