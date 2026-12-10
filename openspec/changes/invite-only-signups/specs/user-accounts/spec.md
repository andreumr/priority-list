# Spec Delta

## ADDED Requirements

### Requirement: Invite-only account creation
When an allowlist of email addresses is configured privately on the server, the system SHALL create new accounts only for addresses on it. An address that is not on the list and has no account MUST NOT be sent a code, and the response MUST be identical to the one for any other address. Existing accounts SHALL keep signing in with passkeys and recovering with email codes whether or not their address is listed. When no allowlist is configured, anyone may create an account.

#### Scenario: Listed address
- **WHEN** an address on the allowlist with no account requests a code and completes registration
- **THEN** an account is created and the device is signed in

#### Scenario: Unlisted address
- **WHEN** an address not on the allowlist and with no account requests a code
- **THEN** no email is sent and the response looks the same as when one is sent

#### Scenario: Registration attempted without being listed
- **WHEN** a registration for a new account reaches the server for an address not on the allowlist
- **THEN** no account is created

#### Scenario: Existing account recovers
- **WHEN** an existing account whose address is not on the allowlist requests a code and recovers
- **THEN** the code is sent and recovery works as before

#### Scenario: No allowlist configured
- **WHEN** the allowlist is not configured
- **THEN** any address can create an account

### Requirement: Invite-only notice in the sign-in sheet
The sign-in sheet SHALL tell signed-out visitors that new accounts are invite-only, that the app works fully on their device without an account, and how to get in touch to ask for one (a mail link to andreu@andreumoran.dev).

#### Scenario: Visitor opens sign-in
- **WHEN** a signed-out visitor opens the sign-in sheet
- **THEN** they see the invite-only notice with the contact mail link
