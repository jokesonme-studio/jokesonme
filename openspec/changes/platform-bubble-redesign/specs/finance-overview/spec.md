## ADDED Requirements

### Requirement: Money page order

The finance overview, labelled 「錢」, SHALL present its sections in this order: pending Oen lines when any exist, with a link to the pending inbox; the signed-in member's own money; the four key figures; monthly income and expense beside recent transactions; member distribution; shows; membership; and the 射程範圍 account reconciliation last. The pending message SHALL NOT offer approval of lines from the overview. Every figure SHALL equal the figure shown before the redesign for the same data.

#### Scenario: Pending lines

- **WHEN** 8 Oen lines are pending
- **THEN** the first section states 8 and links to the pending inbox, and no line is approved by selecting it

#### Scenario: Nothing pending

- **WHEN** no Oen line is pending
- **THEN** the page starts with the member's own money, or with the key figures for an account that is not one of the eight members

#### Scenario: Figures unchanged

- **WHEN** the overview is compared before and after the redesign on the same data
- **THEN** every amount is identical

### Requirement: My money

For a signed-in account that is one of the eight members, the finance overview SHALL show that member's own figures for the selected year: the total not received yet across the selected year and every earlier year (most prominent), split by year when an earlier year is unpaid, the amount earned, the amount received, unreimbursed advances when not zero, and the date of the last payout. The figures of each year SHALL equal that member's row in the member distribution for that year. A year whose balance is negative SHALL count as 0 in the total and SHALL NOT reduce another year; it SHALL be labelled 多領了 only when payouts exceed the earned amount.

#### Scenario: Earlier year still unpaid

- **WHEN** 柏文 opens the page in 2027 and 600 of the 2026 share has not been paid
- **THEN** the total includes the 600 and 「2026 年還沒領」 600 is listed on its own row

#### Scenario: First days of a new year

- **WHEN** it is 2027-01-02, 1000 of the 2026 share is unpaid and 2027 has only an expense
- **THEN** the most prominent figure is 1000
