## ADDED Requirements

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
