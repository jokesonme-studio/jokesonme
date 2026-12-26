## MODIFIED Requirements

### Requirement: My turn list

The home page SHALL include in its single 「輪到你」 list the tickets where it is the viewer's turn: tickets the viewer owns that are `in_progress`, and tickets in `review` that the viewer is the one to review — the reporter when someone else did the work, or an admin when the reporter did the work themself. A `review` ticket that another person is to review SHALL NOT be listed for an admin. Each row SHALL show `J-<n>`, the title, and whether it awaits review, is in development, or has a merged PR awaiting 交付, and SHALL link to `/tickets?t=<n>`. When no ticket is the viewer's turn, no ticket row and no separate ticket section SHALL be rendered.

##### Example: whose turn

| Ticket | Viewer | Listed |
| ------ | ------ | ------ |
| in_progress, owner 柏文 | 柏文 | yes (development) |
| in_progress, owner 柏文 | Jesse (admin) | no |
| review, reporter 巧達, owner 柏文 | 巧達 | yes (review) |
| review, reporter 巧達, owner 柏文 | Jesse (admin) | no |
| review, reporter 柏文, owner 柏文 | Jesse (admin) | yes (review) |
| review, reporter 柏文, owner 柏文 | 柏文 | no |

#### Scenario: Nothing to do

- **WHEN** a member with no owned in-progress ticket and nothing to review opens the home page
- **THEN** 「輪到你」 contains no ticket row
