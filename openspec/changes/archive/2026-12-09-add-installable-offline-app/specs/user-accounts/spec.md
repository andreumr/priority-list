## ADDED Requirements

### Requirement: Signed-in state survives offline launch
When the application is opened without a reachable network by a person who was signed in on that device, it SHALL keep treating them as signed in, showing their entries and saving edits for later sync. It SHALL end the signed-in state only when the server explicitly rejects the session, or when the person signs out or deletes the account.

#### Scenario: Launching offline while signed in
- **WHEN** a signed-in person opens the application with no network
- **THEN** it shows their account as signed in, shows their entries, and queues any edits to sync when the connection returns

#### Scenario: Session rejected by the server
- **WHEN** the server responds that the session is no longer valid
- **THEN** the device becomes signed out and keeps its local entries

#### Scenario: Never signed in
- **WHEN** a person who never signed in opens the application offline
- **THEN** it shows the local-only state and makes no request to the account API
