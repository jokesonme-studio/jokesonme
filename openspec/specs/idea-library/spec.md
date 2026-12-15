# idea-library Specification

## Purpose

Keeps the troupe's show ideas from the LINE group in one place where they can be reviewed later and attached to a specific show.

## Requirements

### Requirement: Idea library page

The platform SHALL provide a notes page labelled 「筆記」 (notes saved from the web, by Claude, or by `/靈感`、`/筆記`、`/note` in LINE) listing every non-archived note by default as cards (or a list), with the filter list, sort, search, and exactly one visible button to add a note: floating at the bottom right on phones (the toolbar button is hidden there) and in the toolbar on desktop; it is disabled or absent under 已封存. Opening a card SHALL show the note on the Keep-style note screen (read first, tap the text to edit in place, archive from the top or ⋮); archived notes SHALL be restorable from 已封存, with undo offered after archiving or restoring. Admin and members SHALL access it; `finance_partner` SHALL NOT. Explanatory copy about the LINE commands SHALL appear only in empty states.

#### Scenario: View notes

- **WHEN** a member opens the notes page
- **THEN** 全部筆記 is selected and every non-archived note is listed, most recently updated first

#### Scenario: Finance partner cannot open notes

- **WHEN** a finance partner opens `/ideas`
- **THEN** access is refused like other non-finance pages

---
### Requirement: Assign idea to a show

The category window of the note screen SHALL choose where a note belongs from one list: 演出筆記 with a show picker (ledger rows never offered), 看笑營運, each custom category, 未分類筆記, and 「＋ 新增分類」. Choosing a show SHALL clear the category and choosing a category SHALL clear the show. While 演出筆記 is chosen without a show, a new note SHALL be saved as 未分類筆記 and an edited note SHALL keep its previous category until a show is picked. A note that leaves the current filter SHALL disappear from the list immediately and a message SHALL say where it went.

#### Scenario: Assign to November show

- **WHEN** a member opens 「讓觀眾投票決定結局」, taps the category icon, chooses 演出筆記 and picks 「第 2 季 11 月號」
- **THEN** the note's tag shows that show and the note appears on that show's page

#### Scenario: Move to a custom category

- **WHEN** a member opens a 演出筆記 note, taps the category icon and chooses 募資
- **THEN** the note leaves the show and is listed under 募資

---
### Requirement: Note categories

Every note SHALL belong to exactly one category: 「演出筆記」 when it is on a show; otherwise its own category when it has one (「看笑營運」 or a custom category); otherwise 「未分類筆記」. Notes saved through LINE `/筆記` SHALL be 未分類筆記. Categories SHALL be listed in the order 演出筆記, 看笑營運, custom categories in creation order, 未分類筆記. A note on a show SHALL never also carry a category.

#### Scenario: Category follows the show

- **WHEN** a 看笑營運 note is moved to 「第 2 季 11 月號」
- **THEN** its category becomes 演出筆記 and it no longer appears under 看笑營運

---
### Requirement: Custom note categories

Any member with notes access SHALL be able to add a category from the category window of the note screen or of 「＋」 (「＋ 新增分類」). The name SHALL be trimmed, SHALL be 1 to 20 characters without line breaks, and SHALL NOT be one of the reserved names 演出筆記, 未分類筆記, 全部, 全部筆記, 已封存, 未分演出, 其他, 其他筆記, 看我笑話, 現代問題維修中心, 專場; the database SHALL enforce the same rules and the uniqueness of names. When the name already exists the existing category SHALL simply be chosen. A newly added category SHALL be applied to the note being edited at once (and saved by autosave), and SHALL stay in the category window and the filter list even while it has no notes. Categories SHALL NOT be renamed or deleted in this change. Every new category SHALL be recorded in the audit log with its creator.

##### Example: adding categories

| Input | Result |
| ----- | ------ |
| 「 募資 」 | category 募資 created and chosen |
| 「看笑營運」 | existing category chosen, nothing created |
| 「演出筆記」 | not created; 「「演出筆記」是系統用的名稱，請換一個分類名稱」 |
| 21 characters | not created; 「分類名稱最多 20 字」 |
| only spaces | not created; 「請輸入分類名稱」 |

#### Scenario: Add a category while writing a note

- **WHEN** a member presses 「＋」, presses 「＋ 新增分類」 in the centred category window, types 「募資」 and presses Enter
- **THEN** a new note opens for editing with 募資 selected, the note is saved under 募資 once typed, and 募資 appears in the filter list

---
### Requirement: Filter and sort notes

The notes page SHALL offer one filter list: 全部筆記, 演出筆記 (expandable to its shows: upcoming and this year's shows, other years through a searchable dialog), 看笑營運, each custom category, 未分類筆記, and finally 已封存, each with its count. Only one condition SHALL apply at a time and it SHALL live in the address (`cat=<category>` or `show=<show id>`, `archived=1`, `sort=`, `q=`) with the same meaning as the Claude notes API. Old addresses (`v=`, `pick=`, `cat=未分演出`, series values) SHALL redirect to the equivalent new address; a `cat` naming a custom category that does not exist SHALL redirect to every note. Sorting SHALL default to last update; 「最近演出」 SHALL group notes into 尚未演出, 其他筆記 (看笑營運, custom categories, 未分類筆記), and 已演完. Each card SHALL show one quiet tag: the show's date and short name, or the category name. A search box SHALL filter by text and highlight matches.

#### Scenario: Filter by a custom category

- **WHEN** a member opens the filter list and chooses 募資
- **THEN** the address has `cat=募資` and only 募資 notes are listed

#### Scenario: Unknown custom category in the address

- **WHEN** a member opens `/ideas?cat=不存在` where no such category exists
- **THEN** the page redirects to `/ideas`

---
### Requirement: Keep-style note screen

Opening a note SHALL use one screen modelled on Google Keep, keeping the site's light orange look: full screen on phones and a centred window on desktop, with the same behaviour on both. The top bar SHALL hold only icons: a back arrow (← saves at once and closes; Esc does the same) and an archive icon (restore for archived notes), plus a quiet autosave status (儲存中…／已儲存／離線，稍後重試). The rest of the screen SHALL be the note itself.

- Opening an existing, non-archived note SHALL show it for reading: Markdown rendered, links clickable, no keyboard raised.
- Tapping or clicking any text that is not a link SHALL switch to editing in place, without a separate edit button or page: a title field and a body field in the same type sizes as when reading, focused with the caret at the tapped character, and the tapped line kept at the same height on screen. Tapping a link SHALL open the link and stay in reading.
- 「＋」 (or N) SHALL first open a category window in the centre of the screen titled 「新增筆記到哪個分類？」 with the same list as the category window below. Choosing a category (or, under 演出筆記, a show; or adding a category with 「＋ 新增分類」) SHALL close it and open a new note already editing with the title focused and that category or show applied. Closing it (×, the backdrop or Esc) SHALL create nothing. When an unsaved new-note draft can be restored, 「＋」 SHALL reopen that draft with its own category instead. An archived note SHALL open read-only; tapping its text SHALL NOT edit.
- The bottom bar SHALL hold icon-only buttons (each with `aria-label` and `title`, at least 44×44 px): a category icon, a small chip naming the current category or show, a quiet created／edited time, a character count above 3,500 characters, and ⋮ (author and times, 完成編輯 back to reading, archive). The category list SHALL NOT stay on screen: the category icon (or the chip) SHALL open a category window centred on the screen on phones and desktop alike (never a bottom sheet; margins all round, at most min(80dvh, 560px) tall and scrolling inside, closed by ×, the backdrop or Esc; any text field is blurred first so the phone keyboard closes) with 演出筆記 (this year's shows and an other-years dialog), 看笑營運, every custom category, 未分類筆記 and 「＋ 新增分類」; a choice SHALL apply and autosave at once.
- The screen SHALL follow `window.visualViewport` (`resize` and `scroll`), sizing itself to the visible area, so when the on-screen keyboard opens the top bar stays at the top, the note scrolls in between with the caret line kept visible, and the bottom bar sits directly above the keyboard. Without `visualViewport` the screen SHALL fall back to the full viewport height.
- The browser's or phone's Back SHALL close the open note screen (saving at once, as ← does) or the 「新增筆記到哪個分類？」 window and stay on the notes page with its filter, instead of leaving the page; closing with ←, Esc, the backdrop or archive SHALL NOT leave an extra history entry behind, so Back with nothing open still goes to the previous page.
- The restored-draft notice, the conflict notice with 「改用別處的版本」 and 「用我這裡的內容覆蓋」, the 7-second 「已封存・復原」 bar, focus trapping with an inert background, and the shortcuts N, /, ⌘／Ctrl＋Enter (close) and Esc SHALL keep working.

#### Scenario: Read first, then edit in place

- **WHEN** a member opens 「讓觀眾投票決定結局」 on a phone and taps the word 「投票」 in its body
- **THEN** the note first shows as rendered text with no keyboard, then the body becomes editable with the caret at 「投票」 on the same line of the screen, and what the member types is saved automatically

#### Scenario: Keyboard does not cover the bottom bar

- **WHEN** a member edits a long note on a phone and the keyboard takes the lower half of the screen
- **THEN** the bottom icon bar sits right above the keyboard, the line being typed stays visible above it, and the page does not scroll sideways

#### Scenario: Change the category from the bottom bar

- **WHEN** a member reading a note taps the category icon and chooses 看笑營運
- **THEN** a window centred on the screen opens (not attached to the bottom edge), then closes, the chip shows 看笑營運, and the change is saved without entering editing

#### Scenario: Choose the category before writing

- **WHEN** a member on a phone taps the only 「＋」 (floating at the bottom right) and chooses 看笑營運 in the centred window
- **THEN** a new note opens for editing with the title focused and the chip showing 看笑營運; pressing Esc in the window instead would have created nothing

#### Scenario: Phone Back returns to the notes page

- **WHEN** a member on a phone opens a note from 看笑營運, edits its text, and presses the phone's Back
- **THEN** the note screen closes, the edit is saved, and the member is on the notes page still filtered to 看笑營運 instead of the previous site page; pressing Back again goes to that previous page

---
### Requirement: Note autosave

Adding and editing a note SHALL save as the member types, with no save button: after a short pause, and immediately when the note screen closes, the tab is hidden, or the page is left. Only one save SHALL be in flight at a time. Unsaved content SHALL be kept as a draft on the device, per signed-in member, and offered back when the note is opened again. When offline or the server fails temporarily, saving SHALL retry automatically. When the note was changed elsewhere, saving SHALL stop, show the version saved elsewhere, and let the member choose to keep that version or overwrite it with this one; when the version saved elsewhere already has the text being saved (an earlier response was lost), saving SHALL continue with the newer timestamp instead of reporting a conflict. Closing the note while it is in conflict or stopped on an error SHALL say the content was not saved, not that it will be saved later. Errors that retrying cannot fix (sign-in expired, the signed-in account changed, no notes access, a show or category that does not exist, an archived or missing note) SHALL stop retrying, show a Chinese message, and keep the draft. Each save SHALL carry the id of the member who opened the note. A new note's id SHALL be generated in the browser so a resent create never makes a second note. Emptying an existing note SHALL NOT save; emptying a new note that was already created and then closing it (← or Esc) SHALL archive it (closing the tab instead keeps the last saved text).

#### Scenario: Account switched in another tab

- **WHEN** member A edits a note, goes offline, signs out in another tab and signs in as member B, and the first tab then retries
- **THEN** the server refuses with 401 「登入的帳號換了，請重新整理」, the first tab stops retrying, nothing is written as B, and A's draft stays on the device

#### Scenario: Show deleted while the form is open

- **WHEN** the chosen show no longer exists when the note is saved
- **THEN** the server answers 400 「找不到這場演出」, the form shows it, and saving does not retry every 30 seconds

---
### Requirement: Note autosave API

`POST /api/notes/autosave` SHALL accept only same-site requests (`Sec-Fetch-Site` same-origin or none; without that header, an `Origin` whose host differs from the request host is refused) whose Content-Type is exactly `application/json`, authenticated by the session cookie only. The body SHALL carry `userId`, `text`, and either `id` (update) or `newId` (create), plus `setScope`, `showId`, `category`, `baseUpdatedAt`, and `force`. `showId` SHALL name a performance (never a ledger entry) and `category` SHALL name an existing category; they SHALL NOT both be given when `setScope` is true. Archived notes SHALL NOT be changed. A create whose `newId` already exists SHALL update that note only when it is the member's own, not archived, and unchanged since it was created; otherwise it SHALL answer a conflict or gone. Database foreign-key or check errors SHALL be answered as 400, and other server errors SHALL answer a fixed message without database details.

##### Example: responses

| Situation | Status and message |
| --------- | ------------------ |
| saved | 200 with id, updatedAt, createdAt, created |
| cross-site request | 403 「不接受跨站請求」 |
| Content-Type `text/plain; x=application/json` | 415 「格式不對」 |
| not signed in | 401 「登入已過期，請重新整理頁面後再試（內容已暫存在這台裝置）」 |
| `userId` missing or not the signed-in member | 401 「登入的帳號換了，請重新整理（內容已暫存在這台裝置）」 |
| finance partner, pending, or revoked member | 403 「你沒有筆記頁的權限」 |
| empty text, text over 4000 characters, both show and category | 400 |
| `showId` not a performance, or unknown category | 400 「找不到這場演出」／「找不到這個分類，請重新整理後再選一次」 |
| note missing | 404 「這則筆記已不存在」 |
| note archived | 404 「這則筆記已封存，要編輯請先到「已封存」還原」 |
| `baseUpdatedAt` older than the note | 409 「這則筆記剛在別處被修改」 with the current text |
| unexpected error | 500 「儲存失敗，稍後會自動重試」 |

#### Scenario: Resent create after the note was edited elsewhere

- **WHEN** a create sent on tab close actually succeeded, the note was then edited in another tab, and the old draft is restored and sent again with the same `newId`
- **THEN** the server answers 409 with the current text and does not overwrite it
