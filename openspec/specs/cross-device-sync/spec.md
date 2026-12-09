# cross-device-sync Specification

## Purpose

Keeps a signed-in person's day records identical across their devices while the app continues to work instantly and offline from local storage.

## Requirements

### Requirement: Local-first reads and writes
The UI SHALL read and write day records from local storage only, and SHALL NOT wait on the network to show or save an edit.

#### Scenario: Editing while offline
- **WHEN** a signed-in person edits a day with no connectivity
- **THEN** the edit saves and appears immediately and is marked as pending sync

### Requirement: Push local changes
The system SHALL upload locally changed day records to the account after an edit, on launch, when the tab regains focus, and when connectivity returns, retrying failed uploads without losing them.

#### Scenario: Edit on device A reaches the account
- **WHEN** a signed-in person saves a day on a connected device
- **THEN** the record is stored on the account within a short time

#### Scenario: Upload fails
- **WHEN** an upload fails because the network or server is unavailable
- **THEN** the change stays pending and is retried later

### Requirement: Pull remote changes
The system SHALL fetch records changed on the account since the device last synced, on launch, on focus, and on reconnect, and apply them to local storage so the visible timeline updates.

#### Scenario: Edit on device A appears on device B
- **WHEN** device B syncs after device A saved a day
- **THEN** device B shows device A's entries for that day

### Requirement: Last-write-wins conflict rule
When the same date has different content on the device and the account, the system SHALL keep the record with the later `updatedAt` on both sides, breaking ties in favor of the server copy.

#### Scenario: Simultaneous edits to one day
- **WHEN** two devices edit the same date before syncing
- **THEN** after both sync, both devices hold the record with the later `updatedAt`

### Requirement: Deletions propagate
Clearing all entries of a day SHALL be recorded as a deletion with its own `updatedAt` that syncs to other devices and removes that day's entries there.

#### Scenario: Clearing a day
- **WHEN** a person clears a day on device A and device B syncs
- **THEN** device B shows that day empty

#### Scenario: Stale device re-adding data
- **WHEN** a device with an older edit syncs after a newer deletion of the same day
- **THEN** the deletion wins and the old entries do not return

### Requirement: Server enforces record rules
The server MUST reject records with more than two priorities, a malformed date key, or an `updatedAt` that is not a valid timestamp, without applying any part of a rejected batch.

#### Scenario: Invalid record in a batch
- **WHEN** an upload batch contains a record with three priorities
- **THEN** the whole batch is rejected and stored data is unchanged

### Requirement: First sign-in keeps existing local data
When a person signs in on a device that already holds local records, the system SHALL merge them with the account's records using the conflict rule instead of discarding either side.

#### Scenario: Existing local entries
- **WHEN** a person with local entries signs in to an account that has other entries
- **THEN** both sets appear, with same-date conflicts resolved by the later `updatedAt`

### Requirement: Visible sync state
The system SHALL show whether the device is signed out, syncing, up to date, offline with pending changes, or has a sync error. The state label SHALL be shown in full, without truncation, on screens as narrow as 360 px.

#### Scenario: Offline with pending edits
- **WHEN** edits are pending and the device is offline
- **THEN** the header status indicates pending changes

#### Scenario: Narrow screen
- **WHEN** the application is shown on a 360 px wide screen with a signed-in account
- **THEN** every sync state label is fully visible in the header, and any shortening happens to other header items instead

### Requirement: Manual sync from the status indicator
While signed in, the sync status indicator SHALL let the person start a sync immediately, which pushes pending local changes and pulls remote changes without waiting for any scheduled retry. While signed out it SHALL remain a non-interactive label.

#### Scenario: Retrying after an error
- **WHEN** the indicator shows a sync error that is waiting to retry and the person activates it
- **THEN** a sync starts immediately instead of waiting for the retry delay

#### Scenario: Checking for remote changes
- **WHEN** the indicator shows that everything is synced and the person activates it
- **THEN** the device pulls any changes made on other devices and shows them

#### Scenario: Activating while syncing
- **WHEN** a sync is already in progress and the person activates the indicator
- **THEN** no second concurrent sync runs

#### Scenario: Signed out
- **WHEN** the device is signed out
- **THEN** the indicator is not interactive and starts no sync

#### Scenario: Keyboard use
- **WHEN** a person focuses the indicator with the keyboard and presses Enter or Space
- **THEN** a sync starts, and the indicator shows a visible focus state
