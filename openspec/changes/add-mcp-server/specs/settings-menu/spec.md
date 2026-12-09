## ADDED Requirements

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
