# agent-access Specification

## Purpose

Lets a person's own AI agents read and write their planning entries through the Model Context Protocol, authorized by revocable personal access tokens, without exposing the account's sign-in session.

## Requirements

### Requirement: Personal access tokens
A signed-in person SHALL be able to create named access tokens with either read-only or read-and-write access, see the token's secret exactly once at creation, list their tokens with name, access level, creation time and last-used time, and revoke any token. Secrets SHALL be stored only in hashed form, and the number of tokens per account SHALL be limited.

#### Scenario: Creating a token
- **WHEN** a signed-in person creates a token with a name and an access level
- **THEN** the secret is shown once, and the token appears in their list without its secret

#### Scenario: Revoking a token
- **WHEN** a person revokes a token
- **THEN** requests using it are rejected from then on

#### Scenario: Token limit
- **WHEN** an account already has the maximum number of tokens
- **THEN** creating another is refused with an explanation

#### Scenario: Managing tokens requires a session
- **WHEN** a request to create, list or revoke tokens has no valid sign-in session, or authenticates with an access token
- **THEN** it is rejected and nothing changes

### Requirement: MCP endpoint
The system SHALL expose a Model Context Protocol endpoint over HTTPS that any MCP client can use, authenticated only by an access token sent as a bearer token. Missing, invalid or revoked tokens SHALL be rejected without revealing any data, and sign-in session cookies SHALL NOT authenticate requests to it. Access tokens SHALL NOT authenticate any other part of the API.

#### Scenario: Valid token
- **WHEN** an MCP client connects with a valid token
- **THEN** it can list the available tools and call those its token allows

#### Scenario: Invalid or revoked token
- **WHEN** a request carries a missing, malformed, unknown or revoked token
- **THEN** it receives an authentication error and no data

#### Scenario: Session cookie on the endpoint
- **WHEN** a request carries a valid sign-in cookie but no token
- **THEN** it is rejected

#### Scenario: Token on another endpoint
- **WHEN** an access token is sent to an account or sync endpoint
- **THEN** it is rejected

### Requirement: Reading entries
Agents with any valid token SHALL be able to read the account's entries: a single day by date and a range of days, with each day's due items and priorities. Cleared days SHALL read as empty, and ranges SHALL be limited in length.

#### Scenario: Reading a range
- **WHEN** an agent requests entries between two dates
- **THEN** it receives each non-empty day in that range with its due items and priorities

#### Scenario: Reading a day with no entries
- **WHEN** an agent requests a day that has no entries or was cleared
- **THEN** it receives empty due items and priorities

#### Scenario: Range too long
- **WHEN** an agent requests a range longer than the allowed maximum
- **THEN** the request is rejected with an explanation

### Requirement: Writing entries
Agents whose token has read-and-write access SHALL be able to add a due item to a day, remove a due item, set a day's priorities, and clear a day, and SHALL be able to apply several such changes to several days in a single call. Each change SHALL be applied to the day's current stored content on the server, SHALL obey the same limits as entries made in the app (item count and length, at most two priorities), and SHALL reach the person's devices through sync.

#### Scenario: Adding an item
- **WHEN** an agent with write access adds a due item to a date
- **THEN** the item is added to that day's existing items and appears on the person's devices after sync

#### Scenario: Items are never lost by a partial update
- **WHEN** an agent adds one item to a day that already has other items and priorities
- **THEN** the existing items and priorities are kept

#### Scenario: Read-only token
- **WHEN** an agent with a read-only token calls a write tool
- **THEN** the call is refused and nothing changes

#### Scenario: Limits
- **WHEN** a write would exceed an item count, item length or priorities limit
- **THEN** it is refused with an explanation and nothing changes

#### Scenario: Concurrent edit from a device
- **WHEN** a device saves the same day between the agent reading and writing it
- **THEN** the agent's change is applied on top of the newer content or reported as not applied, and neither side's edit is silently dropped by the agent's own write

#### Scenario: Planning several things in one call
- **WHEN** an agent with write access sends one batch that adds due items and sets priorities on one day and clears another
- **THEN** each day is changed accordingly, the existing content of days it did not mention is untouched, and the reply gives the resulting content of each day

#### Scenario: Replacing a whole day
- **WHEN** a batch entry for a day clears it and also adds due items and priorities
- **THEN** the day ends up with exactly those items and priorities

#### Scenario: One day fails in a batch
- **WHEN** a batch contains a day whose change cannot be applied (for example it removes an item that is not there, exceeds a limit, or hits a concurrent device edit)
- **THEN** that day is left unchanged and reported as not applied with the reason, and the other days in the batch are still applied and reported

#### Scenario: Malformed batch
- **WHEN** a batch has an invalid or repeated date, a day with no change, or more days than the allowed maximum
- **THEN** the whole call is refused with an explanation and nothing changes

#### Scenario: Batch with a read-only token
- **WHEN** an agent with a read-only token looks for or calls the batch tool
- **THEN** it is not offered and the call is refused

### Requirement: Usage limits and isolation
Requests per token SHALL be rate limited, and every tool SHALL read and modify only data belonging to the token's account.

#### Scenario: Rate limit
- **WHEN** a token exceeds the allowed request rate
- **THEN** further requests are rejected until the window passes

#### Scenario: Another account's data
- **WHEN** an agent uses one account's token
- **THEN** it can never read or change another account's entries
