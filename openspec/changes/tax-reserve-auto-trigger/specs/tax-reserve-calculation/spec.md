## MODIFIED Requirements

### Requirement: Tax reserve recalculation on transaction writes

The system SHALL recalculate the tax reserve expenses for every affected show whenever a write to the transactions table completes, regardless of whether the write came from a platform operation (adding, editing, or deleting a transaction, importing, or approving Oen lines) or from any other channel such as direct SQL. A show is affected when the write inserts, updates, soft-deletes, restores, or hard-deletes any transaction of that show, including the auto-generated tax reserve transactions themselves, and for an update when the show, category, amount, date, excluded members, deleted state, or auto-generated flag changes; when a transaction moves from one show to another, both shows are affected. Within one write statement each affected show SHALL be recalculated once. Writes performed by the recalculation itself SHALL NOT trigger another recalculation. Platform operations that already recalculate their shows at the end, sorted by show, SHALL NOT be recalculated per statement in between, so that their recalculation count, audit records, and lock order stay the same as before automatic recalculation existed. Recalculation SHALL only add, update, or soft-delete auto-generated tax reserve transactions so that they match the current state of the show, and SHALL skip shows that no longer exist. A direct write that itself violates the one-reserve-per-show-group-year constraint SHALL fail as before.

#### Scenario: Adding a new income triggers recalculation

- **WHEN** the user adds a new income transaction of $5,000 with no excluded members to a show that previously had $30,000 common income
- **THEN** the auto-generated tax reserve expense with no excluded members is recalculated to `amount = -1050`

#### Scenario: Deleting the last income of a group removes its tax reserve

- **WHEN** the user deletes the only remaining income transaction in an allocation group
- **THEN** the auto-generated tax reserve expense for that group is removed

#### Scenario: Changing income amount recalculates without adding a new row

- **WHEN** the user edits an existing income transaction's amount from $10,000 to $12,000
- **THEN** the corresponding auto-generated tax reserve expense's amount updates, and no new tax reserve row is created

#### Scenario: Direct database write recalculates

- **WHEN** an income transaction of $12,345 is inserted directly into the transactions table without going through a platform operation
- **THEN** the show has an auto-generated tax reserve expense of −370

#### Scenario: Batch write recalculates each show once

- **WHEN** one statement inserts 100 income transactions for one show and 30 for another
- **THEN** each of the two shows is recalculated exactly once and each has the correct reserve

#### Scenario: Moving a transaction to another show

- **WHEN** an income transaction is moved from show A to show B
- **THEN** show A's reserve no longer includes it and show B's reserve does

#### Scenario: Directly editing a reserve row repairs it

- **WHEN** an auto-generated tax reserve transaction's amount is changed directly to an incorrect value
- **THEN** the show is recalculated once and the reserve returns to the correct amount, with no additional reserve row created

#### Scenario: Directly soft-deleting a reserve row restores the reserve

- **WHEN** the auto-generated tax reserve transaction of a show with income is soft-deleted directly
- **THEN** the show again has a correct auto-generated tax reserve expense

#### Scenario: Approving several Oen lines keeps the previous audit trail

- **WHEN** several Oen lines (income, fee, and refund parts) for the same show are approved in one operation
- **THEN** the show is recalculated once at the end, and each of its tax reserve rows (per allocation group and year) is written at most once
