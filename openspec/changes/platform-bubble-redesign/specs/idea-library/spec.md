## MODIFIED Requirements

### Requirement: Idea library page

The platform SHALL provide a notes page labelled 「筆記」 (notes saved from the web, by Claude, or by `/靈感`、`/筆記`、`/note` in LINE) listing every non-archived note by default as speech bubbles spoken by their author, in columns or as a list, with the member's own notes distinguishable by colour and side, with the filter list, sort, search, and exactly one button to add a note, in the page header; it is absent under 已封存. `/ideas?note=<id>` SHALL open that note and `/ideas?new=1` SHALL start a new note; an id that is not listed SHALL show 「找不到這則筆記，可能已經封存了」. Opening a card SHALL show the note on the Keep-style note screen (read first, tap the text to edit in place, archive from the top or ⋮); archived notes SHALL be restorable from 已封存, with undo offered after archiving or restoring. Admin and members SHALL access it; `finance_partner` SHALL NOT. Explanatory copy about the LINE commands SHALL appear only in empty states.

#### Scenario: View notes

- **WHEN** a member opens the notes page
- **THEN** 全部筆記 is selected and every non-archived note is listed, most recently updated first

#### Scenario: Finance partner cannot open notes

- **WHEN** a finance partner opens `/ideas`
- **THEN** access is refused like other non-finance pages

#### Scenario: Open a note from the home page

- **WHEN** a member selects the latest note on the home page
- **THEN** the notes page opens with that note on screen, and reloading the page does not open it again

### Requirement: Keep-style note screen

Opening a note SHALL use one screen modelled on Google Keep, in the site's visual style: full screen on phones and a centred window on desktop, with the same behaviour on both. The top bar SHALL hold only icons: a back arrow (← saves at once and closes; Esc does the same) and an archive icon (restore for archived notes), plus a quiet autosave status (儲存中…／已儲存／離線，稍後重試). The rest of the screen SHALL be the note itself.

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

- **WHEN** a member on a phone taps the only 「＋」 (in the page header) and chooses 看笑營運 in the centred window
- **THEN** a new note opens for editing with the title focused and the chip showing 看笑營運; pressing Esc in the window instead would have created nothing

#### Scenario: Phone Back returns to the notes page

- **WHEN** a member on a phone opens a note from 看笑營運, edits its text, and presses the phone's Back
- **THEN** the note screen closes, the edit is saved, and the member is on the notes page still filtered to 看笑營運 instead of the previous site page; pressing Back again goes to that previous page
