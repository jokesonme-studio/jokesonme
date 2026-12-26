## Purpose

The home page is about the signed-in member: my money, what is waiting for me, my next show and my week. Studio-wide information lives on the page it belongs to.

## ADDED Requirements

### Requirement: Home shows only what concerns the member

The home page SHALL be labelled 「首頁」 and SHALL contain, in this order when stacked: my money, my turn, the next show, my next seven days, my latest notes. It SHALL NOT show other members' workload, other members' notes, studio totals, pending Oen counts, finance schedule reminders or the next upload; those SHALL remain on 待辦 (全部), 筆記, 錢 and 行程.

#### Scenario: Someone else wrote the newest note

- **WHEN** 巧達 wrote the newest note and 柏文 opens the home page
- **THEN** the notes block shows 柏文's own latest notes and not 巧達's

### Requirement: Home shows the next show

The home page SHALL show the next performance: series, name, date, days remaining, start time and venue when recorded, and how many open todos for that show are assigned to the member. Selecting it SHALL open that show's page. When no upcoming performance exists the block SHALL say so and link to the shows page.

#### Scenario: Venue not recorded

- **WHEN** the next show has a date but no venue and no start time
- **THEN** the block shows the date and the days remaining, with no empty placeholder

### Requirement: Home shows my own money for the year

The home page SHALL start with the signed-in member's own money up to the current year, as defined in `finance-overview` "My money", with a link to 錢. An account that is not one of the eight members has no such block. When finance data cannot be read the block SHALL be omitted and the rest of the page SHALL still be shown.

#### Scenario: Member opens the home page

- **WHEN** 柏文 opens the home page
- **THEN** the amount 柏文 has not received yet is visible without opening another page, and it equals the 我的錢 figure on the money page

### Requirement: My turn list

The home page SHALL show one list of everything waiting for the signed-in member: dev tickets whose next step is theirs, and their open todos. Overdue todos SHALL come first, then tickets, then remaining todos by due date with undated last. Ticket rows SHALL follow the rules in `dev-tickets` "My turn list". At most 6 rows SHALL be shown, with the total count in the heading and a link to the full todo list. Todos SHALL be completable in place. Tickets SHALL link to the page where the step is performed and SHALL NOT be completed from the home page. When a source fails to load, the remaining sources SHALL still be shown.

#### Scenario: Order and count

- **WHEN** a member has 1 overdue todo, 1 ticket to accept and 6 dated todos
- **THEN** the heading states 8 items and the 6 rows start with the overdue todo, then the ticket, then 4 todos

#### Scenario: Ticket is not one tap

- **WHEN** a member selects a ticket waiting for their acceptance
- **THEN** the ticket opens and it has not been accepted

#### Scenario: Nothing waiting

- **WHEN** a member has no items
- **THEN** the list shows an empty state and a count of 0 is not displayed in the navigation

### Requirement: My week and my notes

The home page SHALL show the next seven days with performances, internal events and the member's own open todos due that day, and the member's two most recent notes. Uploads SHALL NOT appear in this strip. Selecting a day SHALL open the calendar on that day; selecting a note SHALL open that note.

#### Scenario: Open a day

- **WHEN** a member selects the third day of the week strip
- **THEN** the calendar opens with that date selected

#### Scenario: Whose deadline

- **WHEN** today is 2026-12-26, one todo of 柏文 and one of 巧達 are due 2027-01-01
- **THEN** 柏文 sees only their own todo on 1/1
