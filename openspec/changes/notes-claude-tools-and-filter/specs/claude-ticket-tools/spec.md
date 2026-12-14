<!--
最後更新：2026-12-14 17:05（台北時間）
誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
修改摘要：Note API 改成目前行為：分類（演出筆記／看笑營運／自訂分類／未分類筆記）、依最近更新排序、舊值相容、create_note 可帶 category 且和 show 擇一；外掛 category 不寫死選項。
-->
## ADDED Requirements

### Requirement: Note API

Through `/api/claude/notes` a linked member SHALL be able to list notes, read one note, and add a note. Each note SHALL carry its category and its show. The category SHALL be 「演出筆記」 when the note has a show; otherwise the note's own category (「看笑營運」 or a member-created custom category) when it has one; otherwise 「未分類筆記」. A show SHALL carry its id, name, date, and series. Listing SHALL default to non-archived notes ordered by last update, newest first, SHALL accept an optional category (演出筆記, 看笑營運, any existing custom category, 未分類筆記; the legacy values 看我笑話, 現代問題維修中心, 專場 filter notes whose show has that series, and 未分演出, 其他, 其他筆記 mean 未分類筆記), an optional show by id or exact name, and an optional archived flag, and SHALL also return every category (built-in and custom, in the order 演出筆記, 看笑營運, custom categories by creation, 未分類筆記, each with its note count, zero included) and the shows that currently have notes with their counts. An unknown category SHALL return 400 listing the current categories; an unknown show SHALL return 400 with a Chinese reason. Reading an unknown or malformed note id SHALL return 404 「找不到這則筆記」.

Adding a note SHALL require text of 1 to 4000 characters after trimming, SHALL accept either an optional show by id or exact name among performances only, or an optional category that is 「看笑營運」 or an existing custom category, but not both; a category of 「未分類筆記」 or none SHALL add an uncategorized note. Giving a show together with a category, giving the category 「演出筆記」, or giving an unknown category SHALL return 400 with a Chinese reason. The response SHALL be 201 with the note's id, page URL, category, and show. The key owner SHALL be recorded as author and the note SHALL appear on the web notes page. Custom categories SHALL NOT be created through this API. Notes endpoints SHALL additionally require the key owner to have access to the notes area; otherwise they SHALL return 403 「你沒有筆記頁的權限」.

##### Example: listing filters

| Query | Result |
| ----- | ------ |
| none | every non-archived note, most recently updated first |
| `category=看笑營運` | non-archived notes without a show whose category is 看笑營運 |
| `category=募資` (an existing custom category) | non-archived notes in 募資 |
| `category=未分類筆記` or `category=未分演出` | non-archived notes without a show or category |
| `category=專場` | non-archived notes whose show's series is 專場 |
| `show=第 2 季 11 月號` | non-archived notes of that show |
| `category=亂寫` | 400 「分類只能是：演出筆記、看笑營運、募資、未分類筆記」 |
| `show=不存在的演出` | 400 「找不到這場演出：不存在的演出」 |

##### Example: adding a note

| Body | Response |
| ---- | -------- |
| text 「讓觀眾投票決定結局」 | 201, category 未分類筆記, show null |
| text 「開場改快問快答」, show 「第 2 季 11 月號」 | 201, category 演出筆記, that show |
| text 「下週對帳」, category 「看笑營運」 | 201, category 看笑營運, show null |
| text 「找贊助」, category 「募資」 (existing custom category) | 201, category 募資, show null |
| text 「x」, show 「第 2 季 11 月號」, category 「看笑營運」 | 400 「show 和 category 只能擇一…」 |
| text 「x」, category 「廠商」 (no such category) | 400 「找不到分類「廠商」。分類只能是：…」 |
| text of only spaces | 400 「請填寫筆記內容」 |
| text of 4001 characters | 400 「筆記內容最多 4000 字」 |
| show naming a ledger entry | 400 「找不到這場演出：<name>」 |

#### Scenario: Note added through Claude shows on the notes page

- **WHEN** 柏文 asks Claude to add 「開場改快問快答」 to 「第 2 季 11 月號」 and confirms
- **THEN** the notes page lists the note with author 柏文 and show tag 「第 2 季 11 月號」

#### Scenario: Operations note added through Claude

- **WHEN** 柏文 asks Claude to add 「下週對帳」 as a 看笑營運 note and confirms
- **THEN** the notes page lists it under 看笑營運 with no show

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

The `jokesonme` plugin SHALL provide the tools `whoami`, `link_account`, `list_tickets`, `get_ticket`, `create_ticket`, `act_on_ticket`, `list_notes`, `get_note`, and `create_note`. The `category` of `list_notes` and `create_note` SHALL be a free string (not a fixed enum) so custom categories work, and `create_note` SHALL send `show` or `category` as given and relay the platform's 400 reason. The descriptions of `create_ticket`, `act_on_ticket`, and `create_note` SHALL begin by requiring Claude to show the content to the user and get agreement before calling. `link_account` SHALL save the key to the local settings file with owner-only permissions. When no settings file exists or the platform returns 401, every tool except `link_account` SHALL return the same Chinese instructions for generating a link code on the 我的 page and telling Claude 「連結看我笑話，代碼 jk_link_…」. When the platform answers 404 without a Chinese error (the endpoint is not deployed yet), the tool SHALL say the platform has not been updated for this feature. The plugin's API version SHALL equal the platform's `API_VERSION`.

#### Scenario: Unlinked member asks to file a ticket

- **WHEN** a member who has never linked asks Claude to file a ticket
- **THEN** Claude replies with the linking instructions and no ticket is created

#### Scenario: Unlinked member asks for notes

- **WHEN** a member who has never linked asks Claude to list notes
- **THEN** Claude replies with the linking instructions and the platform is not called

#### Scenario: Listing notes by show

- **WHEN** a linked member asks Claude for the notes of 「第 2 季 11 月號」
- **THEN** Claude calls `list_notes` with that show and shows each note's category, show, author, time, and excerpt

#### Scenario: Custom category is not limited by the tool schema

- **WHEN** a member has created the category 「募資」 on the web and asks Claude for its notes or to add a note to it
- **THEN** `list_notes` and `create_note` accept 「募資」 as `category` (the tool schema lists common values as examples, not a fixed set) and the platform decides whether it exists
