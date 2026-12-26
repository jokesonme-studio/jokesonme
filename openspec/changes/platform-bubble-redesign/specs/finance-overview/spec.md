## ADDED Requirements

### Requirement: Money page order

The finance overview, labelled 「錢」, SHALL present its sections in this order: pending Oen lines when any exist, with a link to the pending inbox; the four key figures; monthly income and expense beside recent transactions; member distribution; shows; membership; and the 射程範圍 account reconciliation last. The pending message SHALL NOT offer approval of lines from the overview. Every figure SHALL equal the figure shown before the redesign for the same data.

#### Scenario: Pending lines

- **WHEN** 8 Oen lines are pending
- **THEN** the first section states 8 and links to the pending inbox, and no line is approved by selecting it

#### Scenario: Nothing pending

- **WHEN** no Oen line is pending
- **THEN** the page starts with the key figures

#### Scenario: Figures unchanged

- **WHEN** the overview is compared before and after the redesign on the same data
- **THEN** every amount is identical
