## Purpose

The 射程範圍 bank account holds money of both 看我笑話工作室 and 支薪好友. This capability defines how the platform states how much of the account belongs to each side so the bank balance can be checked against the books.

## ADDED Requirements

### Requirement: Account balance split by owner

The finance overview SHALL show the amount of money that is expected to be in the 射程範圍 bank account now, split into 看我笑話工作室 and 支薪好友, together with their total. The figures SHALL cover all records regardless of the selected year. A transaction SHALL belong to 支薪好友 when every member sharing it is 傑哥 or 柏文, and to 看我笑話工作室 otherwise. A settlement SHALL be deducted from the side recorded on it. System tax reserves SHALL NOT be deducted because the money is still in the account. Transactions, settlements, and repayments dated after today SHALL NOT affect the balance until their date arrives. An expense advanced by a member SHALL be deducted only to the extent it has been repaid. Unpaid distributions of 傑哥 and 柏文 from studio transactions SHALL count as 看我笑話工作室 money.

#### Scenario: Duo-only show and shared show

- **WHEN** a shared show has income 80,000 and a venue cost of 10,000, a duo-only show has income 30,000, and 柏文 has been paid 12,000 recorded as 支薪好友
- **THEN** 看我笑話工作室 shows 70,000, 支薪好友 shows 18,000, and the total shows 88,000

#### Scenario: Advance not repaid yet

- **WHEN** a member advanced a 1,000 expense and 400 has been repaid
- **THEN** the balance is reduced by 400 and 600 is listed as owed to members

### Requirement: Balance composition

Each side SHALL list what its balance is made of: undistributed member money, common fund, tax reserve, advances owed to members, and the net amount recorded but not yet moved. The listed amounts SHALL add up to the side's balance, and lines other than undistributed member money SHALL be omitted when they are 0. The common fund amount SHALL equal the fund balance calculated for the latest year with data.

#### Scenario: Composition adds up

- **WHEN** the overview shows a side's balance
- **THEN** the sum of the listed lines equals that balance

### Requirement: Compare with the bank balance

The section SHALL let the user type the current bank balance and SHALL show whether the bank has more, less, or exactly the expected total, with the difference and likely causes. The typed value SHALL NOT be stored.

#### Scenario: Bank has less than expected

- **WHEN** the expected total is 280,000 and the user types 265,000
- **THEN** the section states that the bank is 15,000 short

### Requirement: Records whose money has not moved yet

Users with finance access SHALL be able to mark a transaction as not yet moved in or out of the account and to clear that mark. Marked transactions SHALL be excluded from the balance and listed in the section, as SHALL transactions dated after today. The mark SHALL NOT change profit and loss, member distribution, or tax reserve figures. System rows, member-advanced expenses, and rows imported from Oen payouts SHALL NOT be markable.

#### Scenario: Income not received yet

- **WHEN** a 50,000 sponsorship is marked as not yet received
- **THEN** the balance drops by 50,000, the row is listed as not yet moved, and member distributions stay the same

### Requirement: Settlement records which side it pays

A settlement for 傑哥 or 柏文 entered on the platform SHALL require choosing whether it pays 看我笑話工作室 or 支薪好友 money. Settlements for other members SHALL always be 看我笑話工作室. A settlement written without a side SHALL default to 看我笑話工作室.

#### Scenario: Side is required for the duo

- **WHEN** a user submits a settlement for 柏文 without choosing a side
- **THEN** the settlement is not saved and the user is asked to choose

#### Scenario: Other members

- **WHEN** a user selects 巧達 in the settlement form
- **THEN** no side choice is shown and the settlement is saved as 看我笑話工作室
