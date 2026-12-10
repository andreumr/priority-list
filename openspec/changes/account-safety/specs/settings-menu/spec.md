# Spec Delta

## ADDED Requirements

### Requirement: Passkeys and devices in the Account section
The Account section of the settings sheet SHALL list the account's passkeys (device label, added date, last used) with a Remove action that asks for confirmation and is unavailable for the last passkey, and SHALL show how many other devices are signed in with a "Sign out other devices" action that asks for confirmation.

#### Scenario: Viewing passkeys
- **WHEN** a signed-in person opens settings
- **THEN** each passkey is listed with its label, added date and last use

#### Scenario: Only one passkey
- **WHEN** the account has a single passkey
- **THEN** no Remove action is offered for it

#### Scenario: No other devices
- **WHEN** no other device is signed in
- **THEN** the section says so and "Sign out other devices" is not offered
