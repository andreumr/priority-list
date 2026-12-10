# settings-menu Specification

## Purpose

Gives the application one compact place for account actions and future preferences, reachable from the header without taking up header space.

## Requirements

### Requirement: Header entry points
The header SHALL show the application mark and title on its left and, on its right in this order, the sync status, the Today button, a Sign in button while the device is signed out, and the Settings button whether the device is signed in or out, without showing the account email. The title text SHALL appear only when every header item still fits untruncated.

#### Scenario: Signed out
- **WHEN** the device is signed out
- **THEN** the header shows a Sign in button and a Settings button; Sign in opens the sign-in options and Settings opens the settings sheet

#### Scenario: Signed in
- **WHEN** the device is signed in
- **THEN** the header shows a Settings button and no Sign in button or email address, and activating Settings opens the settings sheet

#### Scenario: Control order
- **WHEN** the header is shown
- **THEN** the right-hand items appear as sync status, then Today, then Sign in (only while signed out), then Settings

#### Scenario: Narrow screen
- **WHEN** the application is shown on a 360 px wide screen, signed in or signed out
- **THEN** the mark, sync status, Today button, Sign in (when signed out) and Settings button all fit in the header without truncating the sync status, and the title text is not shown

#### Scenario: Wide screen
- **WHEN** the application is shown on a screen wide enough for the title
- **THEN** the title text is shown next to the mark and nothing in the header is truncated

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

### Requirement: Section spacing
The settings sheet SHALL separate its sections with clear vertical space so each titled section is visually distinct from the next.

#### Scenario: Several sections
- **WHEN** a signed-in person opens the settings sheet with its Account and Agent access sections
- **THEN** the sections are separated by visible vertical space

### Requirement: Appearance section
The settings sheet SHALL include an Appearance section, available whether or not the person is signed in, where they can choose System, Light or Dark, with the current choice shown. While signed out, the sheet SHALL show only this section.

#### Scenario: Choosing a theme
- **WHEN** the person opens Settings and selects Dark
- **THEN** the application switches to the dark theme immediately and Dark is shown as selected

#### Scenario: Signed out
- **WHEN** a signed-out person opens Settings
- **THEN** they see the Appearance section and no account or agent access controls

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

### Requirement: Messages next to the action
Errors and confirmations in the settings sheet SHALL appear directly below the control that caused them (for example under "Add a passkey"), not at the bottom of the sheet.

#### Scenario: Passkey creation fails
- **WHEN** adding a passkey fails or is cancelled
- **THEN** the error appears right under the "Add a passkey" button
