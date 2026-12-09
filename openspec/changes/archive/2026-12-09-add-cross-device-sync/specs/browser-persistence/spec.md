# Spec Delta

## ADDED Requirements

### Requirement: Local storage remains the UI's source of truth
The system SHALL keep serving all reads and writes of day records from browser storage, whether or not the device is signed in or online, with sync operating as a background layer on top of the same repository boundary.

#### Scenario: Signed in and offline
- **WHEN** a signed-in device has no network connection
- **THEN** the timeline shows and saves entries from local storage exactly as when signed out

### Requirement: Existing local data survives the storage upgrade
The system SHALL upgrade the local database to carry deletion markers and sync metadata without losing or altering any existing day record.

#### Scenario: Upgrading a populated database
- **WHEN** the app first loads on a device with records saved by the previous version
- **THEN** every previously saved record is still shown on its date
