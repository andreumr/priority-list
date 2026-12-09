# browser-persistence Specification

## Purpose

Persists daily planning entries locally in the user's browser while isolating storage behind a clean repository boundary so remote multi-device sync can be added later without redesigning the UI or domain model.

## Requirements

### Requirement: Browser-local persistence of daily entries
The system SHALL persist all user-created `Due / Events` and `Priority` entries locally in the browser across page reloads and browser restarts, without requiring network connectivity, user accounts, or manual export/import flows in v1.

#### Scenario: Data survives browser reload
- **WHEN** the user adds or edits entries on one or more days and reloads or reopens the web application in the same browser
- **THEN** all previously saved entries appear on their corresponding `DD/MM` dates

### Requirement: Sync-ready storage abstraction
The application UI and domain logic SHALL read and write day records exclusively through an abstract day-repository interface (keyed by canonical ISO date `YYYY-MM-DD`) so a future remote sync adapter can replace or wrap local storage without rewriting UI components.

#### Scenario: Canonical date keying independent of display format
- **WHEN** entries are stored for a day displayed as `Thu 03/12`
- **THEN** the persisted record is keyed by its full ISO calendar date (`YYYY-MM-DD`) rather than the yearless display label so entries remain unambiguous across years and future sync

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
