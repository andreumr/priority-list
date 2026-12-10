# Spec Delta

## ADDED Requirements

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
