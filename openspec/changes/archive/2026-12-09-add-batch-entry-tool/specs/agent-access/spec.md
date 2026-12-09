## MODIFIED Requirements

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
