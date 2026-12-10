# Spec Delta

## ADDED Requirements

### Requirement: Security alert emails
The system SHALL email the account address when a passkey is added to the account (while signed in or through email-code recovery) and when an agent access token is created, saying what happened, when, and what to do if it was not them. Ordinary passkey sign-ins SHALL NOT send email. A failure to send an alert MUST NOT fail or undo the action.

#### Scenario: Passkey added while signed in
- **WHEN** a signed-in person adds a passkey
- **THEN** an email to the account address says a passkey was added and how to remove it if unexpected

#### Scenario: Recovery
- **WHEN** someone recovers an existing account with an email code and creates a passkey
- **THEN** an email to the account address says the account was recovered, a passkey was added, and other devices were signed out

#### Scenario: Agent token created
- **WHEN** a signed-in person creates an agent access token
- **THEN** an email to the account address names the token and its access level

#### Scenario: Email provider down
- **WHEN** sending an alert fails
- **THEN** the passkey or token is still created and the person is not shown an error

### Requirement: Manage passkeys
The system SHALL let a signed-in person list their account's passkeys, each with a device label, when it was added and when it was last used, and remove any passkey except the last one. A removed passkey MUST no longer sign in.

#### Scenario: Removing a passkey
- **WHEN** a person with two passkeys removes one
- **THEN** it disappears from the list and signing in with it fails

#### Scenario: Last passkey protected
- **WHEN** a person tries to remove their only passkey
- **THEN** the removal is refused

#### Scenario: Another account's passkey
- **WHEN** a request tries to remove a passkey that belongs to a different account
- **THEN** nothing is removed and the response does not reveal that the passkey exists

### Requirement: Sign out other devices
The system SHALL show a signed-in person how many other active sessions their account has and let them end all of them at once, keeping the current device signed in.

#### Scenario: Ending other sessions
- **WHEN** a person signed in on three devices chooses to sign out other devices
- **THEN** the other two devices are signed out at their next request and the current device stays signed in

### Requirement: Recovery ends other sessions
When email-code recovery adds a passkey to an existing account, the system SHALL end every other session of that account before signing in the recovering device.

#### Scenario: Recovery while another device is signed in
- **WHEN** an account is recovered while another device is signed in
- **THEN** that other device is signed out at its next request
