## MODIFIED Requirements

### Requirement: Key scope and authentication

Every `/api/claude/*` endpoint except `link` and `version` SHALL authenticate only by `Authorization: Bearer <key>` and SHALL ignore the browser session cookie. A missing, malformed, unknown, or revoked key SHALL return 401. A key whose owner is not approved or lacks dev ticket access (for example `finance_partner`) SHALL return 403. A key SHALL reach only dev tickets, notes, todos, internal events, and the names and dates of performances and uploads. No `/api/claude/*` response SHALL contain an amount, a transaction, a settlement or a count of pending Oen lines, and no `/api/claude/*` endpoint SHALL write or approve financial data. Keys SHALL NOT be accepted by any page, server action, or API outside `/api/claude/*`.

#### Scenario: Browser session alone is refused

- **WHEN** a signed-in member's browser calls `GET /api/claude/tickets` or `GET /api/claude/notes` with its session cookie and no Bearer key
- **THEN** the response is 401

#### Scenario: Key cannot read finance

- **WHEN** a request to a finance page or finance API carries a valid `jk_cl_` key and no session cookie
- **THEN** the request is treated as not signed in

## ADDED Requirements

### Requirement: Agent overview

`GET /api/claude/overview` SHALL return in one response what the key owner should do next: their waiting items in the same order as the home page, the next performance with date, start time, venue and days left, the next seven days with every day listed even when empty, and the next scheduled upload. Each item SHALL carry an absolute link to its page. When a source cannot be read the response SHALL name it in `unavailable`, so that missing data is never presented as nothing to do. For money the response SHALL carry only a link that opens the web form.

#### Scenario: One call answers what is next

- **WHEN** a member's agent requests the overview
- **THEN** it receives the waiting items, the next performance, seven dated days and the next upload

#### Scenario: Pending money stays out

- **WHEN** Oen lines are pending approval
- **THEN** the overview contains neither their count nor their amount

#### Scenario: Calendar cannot be read

- **WHEN** the public performance calendar cannot be loaded
- **THEN** `unavailable` contains 公開演出日曆 and the rest of the response is still returned

### Requirement: Agent todo and event operations

Through `/api/claude/*` a member SHALL be able to list open todos (`mine`, `all`, `unclaimed`), create a todo, mark a todo done or not done, and create an internal event, with the same role check, storage and audit actor as the web page. A new todo SHALL be assigned to the key owner unless `assignees` names other members; an empty list leaves it unclaimed. An unknown show, an unknown or ambiguous member name, a date that does not exist, or an empty title SHALL return 400 with a Chinese reason and store nothing. Editing, reassigning and deleting SHALL remain on the web.

#### Scenario: Todo recorded by an agent

- **WHEN** 柏文's agent creates 「寄合約」 for 12 月號 due 2027-01-05
- **THEN** the todo appears on the web under 12 月號, assigned to 柏文, and the audit log names 柏文 as the actor

#### Scenario: Date that does not exist

- **WHEN** an agent creates an event on 2027-02-30
- **THEN** the API returns 400 and no event is stored

#### Scenario: Unknown member

- **WHEN** an agent assigns a todo to 路人
- **THEN** the API returns 400 naming the members who can be assigned
