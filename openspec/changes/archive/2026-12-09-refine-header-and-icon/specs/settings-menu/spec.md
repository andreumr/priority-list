## MODIFIED Requirements

### Requirement: Header entry points
The header SHALL show the application mark and title on its left and, on its right in this order, the sync status, the Today button, and a Sign in button (signed out) or Settings button (signed in), without showing the account email. The title text SHALL appear only when every header item still fits untruncated.

#### Scenario: Signed out
- **WHEN** the device is signed out
- **THEN** the header shows a Sign in button and no Settings button, and activating it opens the sign-in options

#### Scenario: Signed in
- **WHEN** the device is signed in
- **THEN** the header shows a Settings button and no email address, and activating it opens the settings sheet

#### Scenario: Control order
- **WHEN** the header is shown
- **THEN** the right-hand items appear as sync status, then Today, then the Settings or Sign in button

#### Scenario: Narrow screen
- **WHEN** the application is shown on a 360 px wide screen
- **THEN** the mark, sync status, Today button and the Sign in or Settings button all fit in the header without truncating the sync status, and the title text is not shown

#### Scenario: Wide screen
- **WHEN** the application is shown on a screen wide enough for the title
- **THEN** the title text is shown next to the mark and nothing in the header is truncated

## ADDED Requirements

### Requirement: Section spacing
The settings sheet SHALL separate its sections with clear vertical space so each titled section is visually distinct from the next.

#### Scenario: Several sections
- **WHEN** a signed-in person opens the settings sheet with its Account and Agent access sections
- **THEN** the sections are separated by visible vertical space
