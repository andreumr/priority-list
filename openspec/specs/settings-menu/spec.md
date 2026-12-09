# settings-menu Specification

## Purpose

Gives the application one compact place for account actions and future preferences, reachable from the header without taking up header space.

## Requirements

### Requirement: Header entry points
The header SHALL show a Sign in button while the device is signed out and a Settings button while it is signed in. The account email SHALL NOT be shown in the header.

#### Scenario: Signed out
- **WHEN** the device is signed out
- **THEN** the header shows a Sign in button and no Settings button, and activating it opens the sign-in options

#### Scenario: Signed in
- **WHEN** the device is signed in
- **THEN** the header shows a Settings button and no email address, and activating it opens the settings sheet

#### Scenario: Narrow screen
- **WHEN** the application is shown on a 360 px wide screen
- **THEN** the title, sync status, Today button and the Sign in or Settings button all fit in the header without truncating the sync status

### Requirement: Settings sheet with account section
The settings sheet SHALL present its content in titled sections, starting with an Account section that shows the signed-in email and offers adding a passkey, signing out and deleting the account, with the same behavior these actions have today.

#### Scenario: Account actions
- **WHEN** a signed-in person opens the settings sheet
- **THEN** they see the email they are signed in as and can add a passkey, sign out, or start account deletion with its confirmation

#### Scenario: Closing the sheet
- **WHEN** the person closes the sheet or taps outside it
- **THEN** it closes and the timeline is shown unchanged

#### Scenario: Signing out from settings
- **WHEN** the person signs out from the settings sheet
- **THEN** the sheet closes, the header shows Sign in, and local entries remain

### Requirement: Agent access section
The settings sheet SHALL include an Agent access section where a signed-in person can create access tokens (name and read-only or read-and-write access), copy a newly created token once together with the MCP server address and a ready-to-use setup command, see their existing tokens with access level and last use, and revoke them. The section SHALL state that entries read by an agent are sent to that agent's model provider.

#### Scenario: Creating a token
- **WHEN** a signed-in person creates a token in the Agent access section
- **THEN** the secret, the server address and a setup command are shown once, with a way to copy them

#### Scenario: Revoking a token
- **WHEN** the person revokes a token from the list
- **THEN** it disappears from the list and stops working

#### Scenario: Privacy notice
- **WHEN** the person opens the Agent access section
- **THEN** they see that agents send what they read to their model provider

#### Scenario: Signed out
- **WHEN** the device is signed out
- **THEN** no Agent access controls are available
