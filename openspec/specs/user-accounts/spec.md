# user-accounts Specification

## Purpose

Lets a person identify themselves with an email address and passkeys so that, once data sync exists, their planning data can follow them across devices while staying private to them.

## Requirements

### Requirement: Register with a verified email
The system SHALL create an account only after the person proves control of the email address by entering a one-time code sent to it, then SHALL require them to create a passkey for the account.

#### Scenario: New account
- **WHEN** a person enters an unused email, enters the correct emailed code, and completes passkey creation
- **THEN** an account exists and the device is signed in

#### Scenario: Wrong or expired code
- **WHEN** the entered code is wrong or older than its validity window
- **THEN** registration does not proceed and no account is created

### Requirement: Sign in with a passkey
The system SHALL let a registered person sign in on a device using a passkey, creating a session that persists across page reloads.

#### Scenario: Returning sign-in
- **WHEN** a registered person completes the passkey prompt
- **THEN** the device becomes signed in and stays signed in after a reload

#### Scenario: Failed passkey check
- **WHEN** the passkey assertion fails verification
- **THEN** no session is created and an error is shown

### Requirement: Multiple passkeys per account
The system SHALL let a signed-in person add additional passkeys to their account so they can sign in from other devices.

#### Scenario: Adding a second device
- **WHEN** a signed-in person registers a new passkey from another device
- **THEN** either passkey can sign in to the same account

### Requirement: Email-code recovery
The system SHALL let a person who has lost every passkey regain access by proving control of their email with a one-time code and then registering a new passkey.

#### Scenario: Lost all passkeys
- **WHEN** a person enters their email and the correct emailed code
- **THEN** they may register a new passkey and are signed in, with their account intact

### Requirement: Sign out and session control
The system SHALL let a person sign out, which ends the session on that device, and SHALL reject API requests that lack a valid session.

#### Scenario: Sign out
- **WHEN** a signed-in person signs out
- **THEN** the device is signed out, account API requests are rejected, and local data remains on the device

#### Scenario: Unauthenticated request
- **WHEN** a request to a protected endpoint has no valid session
- **THEN** the server responds with an authentication error and returns no data

### Requirement: Per-user data isolation
The system MUST only ever return or modify account data (credentials, sessions, and any user-owned records) belonging to the authenticated account.

#### Scenario: Another account's resources
- **WHEN** a signed-in person requests or changes account resources such as their passkeys
- **THEN** only resources of their own account are read or changed

### Requirement: Account use is optional
The application SHALL remain fully usable without an account, storing data only on the device.

#### Scenario: Never signing in
- **WHEN** a person uses the app without creating an account
- **THEN** all planning features work and no network request to the account API is made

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

### Requirement: Limits on code guessing and code emails
The system SHALL limit wrong code entries per email address across all codes sent to it: after 10 wrong entries within 24 hours, no code for that address is accepted until the window ends, and the answer MUST look the same as for any wrong code. It SHALL send at most 5 codes per address per hour and at most 10 per address per 24 hours, while answering requests identically whether or not a code was sent. These limits SHALL hold when requests arrive in parallel.

#### Scenario: Repeated wrong codes
- **WHEN** 10 wrong codes have been entered for an address within 24 hours and the correct current code is then entered
- **THEN** the code is refused and no enrollment token is issued

#### Scenario: Daily email cap
- **WHEN** 10 codes have already been sent to an address in the last 24 hours and another is requested
- **THEN** no email is sent and the response is the same as when one is sent

#### Scenario: Parallel requests
- **WHEN** many requests for the same limited action arrive at the same moment
- **THEN** no more than the limit are allowed in the window

#### Scenario: Passkey sign-in unaffected
- **WHEN** code entry is blocked for an address and its owner signs in with a passkey
- **THEN** sign-in succeeds
