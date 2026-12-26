## Purpose

Quick capture lets a member write something down first and decide what it is second, from any page, so that notes, todos, money and events no longer require finding the right page.

## ADDED Requirements

### Requirement: Quick capture entry point

The system SHALL offer 「記一筆」 on every signed-in page to `admin` and `member`: as the centre button of the phone navigation, and in the lower part of the desktop sidebar, directly above 開發 and 工具. On desktop the `N` key SHALL open it unless focus is in an input, a text area, a select or an editable element, or a modifier key is held. On the notes page `N` SHALL keep opening the existing new-note window. `finance_partner` SHALL NOT see 「記一筆」.

#### Scenario: Shortcut while writing a note

- **WHEN** a member types the letter n inside a note
- **THEN** the letter is entered and the capture panel stays closed

#### Scenario: Finance partner

- **WHEN** a `finance_partner` opens the finance page
- **THEN** no 「記一筆」 control is rendered

### Requirement: Capture kind suggestion

The panel SHALL offer four kinds: 筆記, 待辦, 收支, 行程. While the member has not picked a kind by hand, the system SHALL preselect one from the text, in this order: 收支 when the text contains a currency sign or a number followed by 元; 行程 when it contains a date in `M/D` or `M月D日` form or the words 明天, 開會 or 排練; 待辦 when it contains 記得, 確認 or 要去; otherwise 筆記. A kind picked by hand SHALL NOT change when the text changes. When opened from a control that names a kind, that kind SHALL count as picked by hand.

#### Scenario: Suggestion from text

- **WHEN** a member types text without picking a kind
- **THEN** the matching kind is preselected

##### Example: suggested kinds

| Text | Kind |
| ---- | ---- |
| 明信片 324 元 | 收支 |
| 3/20 排練 | 行程 |
| 記得訂便當 | 待辦 |
| 八個人同時自我介紹 | 筆記 |

#### Scenario: Manual choice wins

- **WHEN** a member picks 筆記 and then types 「明信片 324 元」
- **THEN** 筆記 stays selected

### Requirement: Capture saves through existing flows

筆記 SHALL be saved as a note, 待辦 as a manual todo assigned to the author, and 行程 as an internal event, each with the same validation, role check and audit trail as its own page. 行程 SHALL require a date chosen in the panel. 收支 SHALL NOT be saved from the panel: it SHALL open the existing transaction form with the text as the note, the parsed amount when exactly one amount is present, and the chosen show. The panel SHALL let the member choose a show or no show for 筆記 and 待辦, and SHALL default to the show whose page is open, otherwise to the next show.

#### Scenario: Money goes through the full form

- **WHEN** a member captures 「明信片 324 元」 as 收支 and continues
- **THEN** the transaction form opens with amount 324 and note 「明信片 324 元」, and no transaction exists until that form is saved

#### Scenario: Event without a date

- **WHEN** a member saves 行程 without choosing a date
- **THEN** the panel asks for a date and nothing is stored

### Requirement: Capture never loses text

When saving fails the panel SHALL stay open, keep the text and selections, and show 「沒有存成功，請再試一次」. When saving succeeds the panel SHALL close and a confirmation SHALL name where the item was stored. The save control SHALL be disabled while a save is in progress.

#### Scenario: Save fails

- **WHEN** the server returns an error while saving a todo
- **THEN** the panel stays open with the typed text intact and shows 「沒有存成功，請再試一次」

#### Scenario: Double tap

- **WHEN** a member taps save twice quickly
- **THEN** exactly one item is stored

### Requirement: Capture opens from a link

`?capture=<note|todo|money|event>&text=<text>&date=<YYYY-MM-DD>` on any signed-in page SHALL open the panel with that kind, text and date filled in, SHALL store nothing until the member saves, and SHALL be removed from the address once the panel is open.

#### Scenario: Link prepared by an agent

- **WHEN** a member opens `/home?capture=money&text=明信片 324 元`
- **THEN** the panel shows 收支 with that text and no transaction exists
