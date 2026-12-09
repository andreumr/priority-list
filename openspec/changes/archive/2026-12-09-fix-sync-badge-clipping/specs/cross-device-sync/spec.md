## MODIFIED Requirements

### Requirement: Visible sync state
The system SHALL show whether the device is signed out, syncing, up to date, offline with pending changes, or has a sync error. The state label SHALL be shown in full, without truncation, on screens as narrow as 360 px.

#### Scenario: Offline with pending edits
- **WHEN** edits are pending and the device is offline
- **THEN** the header status indicates pending changes

#### Scenario: Narrow screen
- **WHEN** the application is shown on a 360 px wide screen with a signed-in account
- **THEN** every sync state label is fully visible in the header, and any shortening happens to other header items instead
