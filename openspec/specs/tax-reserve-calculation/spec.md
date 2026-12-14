# tax-reserve-calculation Specification

## Purpose

TBD - created by archiving change 'tax-reserve-and-fund-payment'. Update Purpose after archive.

## Requirements

### Requirement: Automatic tax reserve expense per show and allocation group

The system SHALL automatically maintain "稅務預留" expense transactions for each show. For every show, the system SHALL group the transactions that count toward the reserve base by their excluded-members value and by the Taipei calendar year of their date, and for each distinct group with a positive reserve SHALL maintain exactly one auto-generated tax reserve expense transaction. Transactions that count toward the base are every positive-amount transaction and every refund (a transaction in the 退款 category, or a negative-amount transaction in an income category); platform fees and other expenses SHALL NOT reduce the base, and auto-generated tax reserve transactions SHALL NOT count. The base of a group SHALL be the sum of its counted amounts with a minimum of 0. The amount of the reserve SHALL equal the base × `TAX_RESERVE_RATE` (default 0.03) rounded to the nearest integer, stored as a negative number. The reserve SHALL have category 稅務預留, the auto-generated flag set, the group's excluded-members value, and a date equal to the latest date among the group's counted transactions, so that the reserve always falls in the same calendar year as the transactions it is computed from. A group whose reserve rounds to 0 SHALL have no reserve transaction. The show named 共同基金支出 SHALL have no reserve transactions. A reserve for one calendar year SHALL NOT change when transactions dated in a different calendar year are added, edited, or deleted.

#### Scenario: Show with only common income

- **WHEN** a show has three income transactions dated in 2026 with no excluded members totalling $30,000
- **THEN** the system maintains exactly one auto-generated expense with category 稅務預留, amount −900, no excluded members, and a date in 2026

#### Scenario: Show with mixed allocation groups

- **WHEN** a show has $10,000 of 2026 income with no excluded members and $8,000 of 2026 income excluding 芭樂
- **THEN** the system maintains two auto-generated tax reserve expenses: one of −300 with no excluded members and one of −240 excluding 芭樂

#### Scenario: Show with no income

- **WHEN** a show has no income transactions
- **THEN** the system maintains zero auto-generated tax reserve expenses for that show

#### Scenario: Refund reduces the base of its own year

- **WHEN** a show has $10,000 of 2026 income and a $2,000 refund dated in 2026 in the same allocation group
- **THEN** the 2026 reserve for that group is −240

#### Scenario: Income in a new year does not change the previous year

- **WHEN** a show has a 2026 reserve of −3,000 dated 2026-12-20 and a new $10,000 income dated 2027-01-05 is saved in the same allocation group
- **THEN** the 2026 reserve remains −3,000 dated 2026-12-20, and a second reserve of −300 dated 2027-01-05 is created

##### Example: one show across two years

| Counted transactions (date, amount) | Reserves maintained (date, amount) |
| ----------------------------------- | ---------------------------------- |
| 2026-12-20 +100,000 | 2026-12-20 −3,000 |
| 2026-12-20 +100,000; 2027-01-05 +10,000 | 2026-12-20 −3,000; 2027-01-05 −300 |
| 2026-12-20 +100,000; 2027-01-05 +10,000; 2027-02-01 −4,000 (refund) | 2026-12-20 −3,000; 2027-02-01 −180 |
| 2026-12-20 +100,000; 2027-01-05 −4,000 (refund) | 2026-12-20 −3,000 (the 2027 base is floored at 0, so no 2027 reserve) |

#### Scenario: Moving a transaction to another year recalculates both years

- **WHEN** an income of $10,000 dated 2026-12-28 is edited to be dated 2027-01-03, and it was the only 2026 income of its group
- **THEN** the 2026 reserve of that group is removed and a 2027 reserve of −300 dated 2027-01-03 exists

---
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

---
### Requirement: Auto-generated tax reserve is read-only

The system SHALL prevent users from editing the amount of, or deleting, any transaction where `autoGenerated = true` and `category = "稅務預留"`. The backend SHALL reject such mutation requests with an explanatory error. The frontend SHALL display a "自動" tag on these transactions and disable the edit and delete controls.

#### Scenario: User attempts to delete an auto-generated tax reserve

- **WHEN** the user attempts to delete a transaction with `autoGenerated = true` and `category = "稅務預留"`
- **THEN** the system rejects the request and does not remove the transaction

#### Scenario: User attempts to edit the amount of an auto-generated tax reserve

- **WHEN** the user attempts to change the amount of a transaction with `autoGenerated = true` and `category = "稅務預留"`
- **THEN** the system rejects the amount change

#### Scenario: Transaction list displays auto tag

- **WHEN** the transaction list renders a transaction with `autoGenerated = true`
- **THEN** a "自動" tag is shown next to that row and the edit/delete buttons are visually disabled


<!-- @trace
source: tax-reserve-and-fund-payment
updated: 2026-04-24
code:
  - RAW DATA/20260410_看我笑話｜第 2 季 5 月號_活動報名狀態_142筆.xlsx
  - RAW DATA/20260412_應援訂單_85筆.csv
  - js/api.js
  - js/analytics.js
  - RAW DATA/20260410_看我笑話｜第 2 季 4 月號_活動報名狀態_148筆.xlsx
  - js/import.js
  - RAW DATA/20260410_2026 好竹弋漫才專場 《直球》_活動報名狀態_75筆.xlsx
  - js/transaction.js
  - .DS_Store
  - js/shared.js
  - gas/Code.gs
  - index.html
  - RAW DATA/20260410_2026 支薪好友喜劇專場 《向上管理》_活動報名狀態_273筆.xlsx
  - RAW DATA/20260412_應援撥款明細_444筆.xlsx
  - css/style.css
  - RAW DATA/20260412_應援票券訂單_515筆.csv
  - import.html
-->

---
### Requirement: Centralised tax rate constant

The system SHALL define the tax reserve rate as a single named constant `TAX_RESERVE_RATE` in the backend (default value 0.03). All tax reserve calculations SHALL reference this constant. Changing the rate SHALL require modifying only this single location in code.

#### Scenario: Rate change propagates everywhere

- **WHEN** the `TAX_RESERVE_RATE` constant is changed from 0.03 to 0.05 and any transaction write occurs
- **THEN** all auto-generated tax reserve expenses for the affected show are recalculated using 0.05


<!-- @trace
source: tax-reserve-and-fund-payment
updated: 2026-04-24
code:
  - RAW DATA/20260410_看我笑話｜第 2 季 5 月號_活動報名狀態_142筆.xlsx
  - RAW DATA/20260412_應援訂單_85筆.csv
  - js/api.js
  - js/analytics.js
  - RAW DATA/20260410_看我笑話｜第 2 季 4 月號_活動報名狀態_148筆.xlsx
  - js/import.js
  - RAW DATA/20260410_2026 好竹弋漫才專場 《直球》_活動報名狀態_75筆.xlsx
  - js/transaction.js
  - .DS_Store
  - js/shared.js
  - gas/Code.gs
  - index.html
  - RAW DATA/20260410_2026 支薪好友喜劇專場 《向上管理》_活動報名狀態_273筆.xlsx
  - RAW DATA/20260412_應援撥款明細_444筆.xlsx
  - css/style.css
  - RAW DATA/20260412_應援票券訂單_515筆.csv
  - import.html
-->

---
### Requirement: One-time migration for existing shows

The system SHALL provide a one-time migration procedure that scans every existing show, groups its existing income transactions by `excludedMembers`, and creates the corresponding auto-generated tax reserve expenses. After migration, every show with income SHALL have the correct set of auto-generated tax reserve expenses.

#### Scenario: Migration populates all shows

- **WHEN** the migration is executed on a sheet containing N shows with income
- **THEN** every show with income has auto-generated tax reserve expense(s) matching its income groups, and shows without income have none

<!-- @trace
source: tax-reserve-and-fund-payment
updated: 2026-04-24
code:
  - RAW DATA/20260410_看我笑話｜第 2 季 5 月號_活動報名狀態_142筆.xlsx
  - RAW DATA/20260412_應援訂單_85筆.csv
  - js/api.js
  - js/analytics.js
  - RAW DATA/20260410_看我笑話｜第 2 季 4 月號_活動報名狀態_148筆.xlsx
  - js/import.js
  - RAW DATA/20260410_2026 好竹弋漫才專場 《直球》_活動報名狀態_75筆.xlsx
  - js/transaction.js
  - .DS_Store
  - js/shared.js
  - gas/Code.gs
  - index.html
  - RAW DATA/20260410_2026 支薪好友喜劇專場 《向上管理》_活動報名狀態_273筆.xlsx
  - RAW DATA/20260412_應援撥款明細_444筆.xlsx
  - css/style.css
  - RAW DATA/20260412_應援票券訂單_515筆.csv
  - import.html
-->
