## MODIFIED Requirements

### Requirement: Delete account
The system SHALL let a signed-in person permanently delete their account after explicitly confirming it by entering the account's email address. Deletion SHALL remove the account and all server-side data belonging to it (passkeys, sessions, agent access tokens, pending codes, and synced planning data), and SHALL leave data stored on devices untouched.

#### Scenario: Confirmed deletion
- **WHEN** a signed-in person confirms deletion with their account email
- **THEN** the account and all its server-side data are removed, the device is signed out, and the planning entries on that device remain

#### Scenario: Confirmation does not match
- **WHEN** the confirmation email does not match the signed-in account's email
- **THEN** nothing is deleted and an error is shown

#### Scenario: Unauthenticated deletion attempt
- **WHEN** a deletion request has no valid session
- **THEN** the server responds with an authentication error and deletes nothing

#### Scenario: Other devices after deletion
- **WHEN** another device that was signed in to the deleted account next contacts the server
- **THEN** it is signed out, keeps its local entries, and shows as local only

#### Scenario: Re-registering after deletion
- **WHEN** a person registers again with the same email
- **THEN** a new empty account is created and none of the deleted account's data is restored

#### Scenario: Other accounts unaffected
- **WHEN** an account is deleted
- **THEN** no other account's data is read, changed or removed

#### Scenario: Agent tokens die with the account
- **WHEN** an account is deleted
- **THEN** its access tokens stop working immediately
