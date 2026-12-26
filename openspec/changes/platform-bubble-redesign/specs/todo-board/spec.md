## MODIFIED Requirements

### Requirement: Absolute date display

Every due date and reminder date shown in the UI SHALL include an absolute date in the form `M/D（週）`, e.g. `10/21（三）`. Forms such as `D-3` SHALL NOT be shown. An overdue open todo SHALL add the number of days late after its absolute date.

##### Example: formatting on 2026-12-26

| Stored date | Displayed |
| ----------- | --------- |
| 2027-01-08 | 1/8（五）前 |
| 2026-12-21 | 12/21（一）前・晚了 5 天 |

#### Scenario: Due date label

- **WHEN** a todo is due on 2026-10-21 and today is 2026-10-03
- **THEN** its label reads 「10/21（三）前」

### Requirement: Due date urgency colouring

An open todo's due label SHALL show urgency relative to today in Asia/Taipei: overdue labels SHALL use `--orange` as background with `--ink` text, labels due today through three days ahead SHALL use `--amber` as background with `--ink` text, and later labels SHALL use plain secondary text. Done todos SHALL NOT be coloured.

#### Scenario: Overdue todo

- **WHEN** today is 2026-10-22 and an open todo is due 2026-10-20
- **THEN** its label contains 「10/20（二）前」 and 「晚了 2 天」 on an orange background

## ADDED Requirements

### Requirement: Team workload

The 全部 filter of the todo page SHALL show the number of open todos for each of the eight members above the list.

#### Scenario: See who is busy

- **WHEN** a member opens 待辦 and selects 全部
- **THEN** each of the eight members is listed with their number of open todos, or 沒事 when there are none
