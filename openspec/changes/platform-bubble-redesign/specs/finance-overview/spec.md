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

For a signed-in account that is one of the eight members, the finance overview SHALL show that member's own figures for the selected year: the amount not received yet (most prominent), the amount earned, the amount received, unreimbursed advances when not zero, each earlier year with an unpaid amount, and the date of the last payout. The figures SHALL equal that member's row in the member distribution for the same year. A negative unpaid amount SHALL be labelled 多領了.

#### Scenario: Earlier year still unpaid

- **WHEN** 柏文 opens the page in 2027 and 600 of the 2026 share has not been paid
- **THEN** 「2026 年還沒領」 600 is listed separately from the 2027 figure
