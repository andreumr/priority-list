## ADDED Requirements

### Requirement: Clear delete controls in the day editor
The Delete control of each entry in the day editor SHALL be visibly enabled and destructive: legible text at full strength in the danger red, not the muted style of a disabled control, with enough contrast against its background in both themes.

#### Scenario: Reading a Delete control
- **WHEN** the day editor shows entries
- **THEN** each entry's Delete control uses full-strength danger-red text with a visible border and does not look disabled

#### Scenario: Genuinely disabled controls
- **WHEN** a control is actually disabled (for example the delete-account confirmation before the email matches)
- **THEN** it is still shown dimmed so it can be told apart from enabled ones
