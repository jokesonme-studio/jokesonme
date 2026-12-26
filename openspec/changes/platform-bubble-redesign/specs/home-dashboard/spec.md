## Purpose

The home page answers three questions as soon as a member opens the platform: what is the next show, what is waiting for me, and what happens this week.

## ADDED Requirements

### Requirement: Home shows the next show first

The home page SHALL be labelled 「首頁」 and SHALL start with the next performance: series, name, date, days remaining, and start time and venue when recorded. Selecting it SHALL open that show's page. When no upcoming performance exists the block SHALL say so and link to the shows page.

#### Scenario: Venue not recorded

- **WHEN** the next show has a date but no venue and no start time
- **THEN** the block shows the date and the days remaining, with no empty placeholder

### Requirement: Home shows my own money for the year

Directly below the next show, the home page SHALL show the signed-in member's own money for the current year, as defined in `finance-overview` "My money", with a link to 錢. An account that is not one of the eight members SHALL see the studio's net income for the year instead. When finance data cannot be read the block SHALL be omitted and the rest of the page SHALL still be shown.

#### Scenario: Member opens the home page

- **WHEN** 柏文 opens the home page
- **THEN** the amount 柏文 has not received yet this year is visible without opening another page, and it equals 柏文's 還沒付 figure on the money page

### Requirement: My turn list

The home page SHALL show one list of everything waiting for the signed-in member: shows with Oen lines pending approval, dev tickets whose next step is theirs, and their open todos. Overdue todos SHALL come first, then approvals and tickets, then remaining todos by due date with undated last. Ticket rows SHALL follow the rules in `dev-tickets` "My turn list". At most 6 rows SHALL be shown, with the total count in the heading and a link to the full todo list. Todos SHALL be completable in place. Approvals and tickets SHALL link to the page where the step is performed and SHALL NOT be completed from the home page. When a source fails to load, the remaining sources SHALL still be shown.

#### Scenario: Order and count

- **WHEN** a member has 1 overdue todo, 1 pending Oen show, 1 ticket to accept and 5 dated todos
- **THEN** the heading states 8 items and the 6 rows start with the overdue todo, then the approval and the ticket, then 3 todos

#### Scenario: Approval is not one tap

- **WHEN** a member selects the pending Oen row
- **THEN** the pending inbox opens and no line has been approved

#### Scenario: Nothing waiting

- **WHEN** a member has no items
- **THEN** the list shows an empty state and a count of 0 is not displayed in the navigation

### Requirement: Home week, team and latest note

The home page SHALL also show the next seven days with performances, internal events and uploads; the next scheduled upload with its date and title; the number of open todos for each of the eight members; the most recent note; and the existing finance schedule reminders when any apply. Selecting the next upload SHALL open the upload plan. Selecting a day SHALL open the calendar on that day.

#### Scenario: Open a day

- **WHEN** a member selects the third day of the week strip
- **THEN** the calendar opens with that date selected

#### Scenario: Next upload

- **WHEN** today is 2026-12-26 and the next scheduled upload is 維修中心 ep11 on 2026-12-30
- **THEN** the home page shows 維修中心 ep11 and 12/30（三）, and selecting it opens the upload plan
