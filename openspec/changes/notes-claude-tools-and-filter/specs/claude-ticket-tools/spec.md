## ADDED Requirements

### Requirement: Note API

Through `/api/claude/notes` a linked member SHALL be able to list notes, read one note, and add a note. Each note SHALL carry its category and its show: the category SHALL be the series of the note's show (看我笑話, 現代問題維修中心, or 專場, using the same guess as the web page when the show has no series) or 「未分演出」 when the note has no show. Listing SHALL default to non-archived notes newest first, SHALL accept an optional category, an optional show given by id or exact name, and an optional archived flag, and SHALL also return the categories and the shows that currently have notes with their counts. An unknown category or show SHALL return 400 with a Chinese reason. Reading an unknown or malformed note id SHALL return 404 「找不到這則筆記」. Adding a note SHALL require text of 1 to 4000 characters after trimming, SHALL accept an optional show by id or exact name among performances only, SHALL record the key owner as author, and SHALL make the note appear on the web notes page. Notes endpoints SHALL additionally require the key owner to have access to the notes area; otherwise they SHALL return 403 「你沒有筆記頁的權限」.

##### Example: listing filters

| Query | Result |
| ----- | ------ |
| none | every non-archived note |
| `category=專場` | non-archived notes whose show's series is 專場 |
| `category=未分演出` | non-archived notes without a show |
| `show=第 2 季 11 月號` | non-archived notes of that show |
| `category=亂寫` | 400 「分類只能是：看我笑話、現代問題維修中心、專場、未分演出」 |
| `show=不存在的演出` | 400 「找不到這場演出：不存在的演出」 |

##### Example: adding a note

| Body | Response |
| ---- | -------- |
| text 「讓觀眾投票決定結局」 | 201, note without a show, category 未分演出 |
| text 「開場改快問快答」, show 「第 2 季 11 月號」 | 201, note on that show, category of that show's series |
| text of only spaces | 400 「請填寫筆記內容」 |
| text of 4001 characters | 400 「筆記內容最多 4000 字」 |
| show naming a ledger entry | 400 「找不到這場演出：<name>」 |

#### Scenario: Note added through Claude shows on the notes page

- **WHEN** 柏文 asks Claude to add 「開場改快問快答」 to 「第 2 季 11 月號」 and confirms
- **THEN** the notes page lists the note with author 柏文 and show tag 「第 2 季 11 月號」

#### Scenario: Revoked key cannot read notes

- **WHEN** a member revokes their key and Claude on that computer then lists notes
- **THEN** the platform returns 401 and no note content is returned

## MODIFIED Requirements

### Requirement: Key scope and authentication

Every `/api/claude/*` endpoint except `link` and `version` SHALL authenticate only by `Authorization: Bearer <key>` and SHALL ignore the browser session cookie. A missing, malformed, unknown, or revoked key SHALL return 401. A key whose owner is not approved or lacks dev ticket access (for example `finance_partner`) SHALL return 403. A key SHALL reach only dev tickets and notes. Keys SHALL NOT be accepted by any page, server action, or API outside `/api/claude/*`.

#### Scenario: Browser session alone is refused

- **WHEN** a signed-in member's browser calls `GET /api/claude/tickets` or `GET /api/claude/notes` with its session cookie and no Bearer key
- **THEN** the response is 401

#### Scenario: Key cannot read finance

- **WHEN** a request to a finance page or finance API carries a valid `jk_cl_` key and no session cookie
- **THEN** the request is treated as not signed in

---
### Requirement: Plugin tools

The `jokesonme` plugin SHALL provide the tools `whoami`, `link_account`, `list_tickets`, `get_ticket`, `create_ticket`, `act_on_ticket`, `list_notes`, `get_note`, and `create_note`. The descriptions of `create_ticket`, `act_on_ticket`, and `create_note` SHALL begin by requiring Claude to show the content to the user and get agreement before calling. `link_account` SHALL save the key to the local settings file with owner-only permissions. When no settings file exists or the platform returns 401, every tool except `link_account` SHALL return the same Chinese instructions for generating a link code on the 我的 page and telling Claude 「連結看我笑話，代碼 jk_link_…」. When the platform answers 404 without a Chinese error (the endpoint is not deployed yet), the tool SHALL say the platform has not been updated for this feature. The plugin's API version SHALL equal the platform's `API_VERSION`.

#### Scenario: Unlinked member asks to file a ticket

- **WHEN** a member who has never linked asks Claude to file a ticket
- **THEN** Claude replies with the linking instructions and no ticket is created

#### Scenario: Unlinked member asks for notes

- **WHEN** a member who has never linked asks Claude to list notes
- **THEN** Claude replies with the linking instructions and the platform is not called

#### Scenario: Listing notes by show

- **WHEN** a linked member asks Claude for the notes of 「第 2 季 11 月號」
- **THEN** Claude calls `list_notes` with that show and shows each note's category, show, author, time, and excerpt
