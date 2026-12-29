## MODIFIED Requirements

### Requirement: Page header economy

Every main page SHALL start with its name as the `h1` and at most one primary action; the home page SHALL greet the member instead. Detail pages SHALL show a back link to their parent page. The header SHALL NOT repeat the platform name or show a logo. Pages that share a section SHALL place one segmented switch in the header, and every option SHALL be reachable at 375px. Instructional copy SHALL appear only in empty states. On phones the home header SHALL provide 演出, 工具 and the member's account.

#### Scenario: Reach the shows from a phone

- **WHEN** a member opens the home page at 375px
- **THEN** 演出, 工具 and their account are reachable in the header without scrolling

#### Scenario: Finance tabs on a phone

- **WHEN** a member opens the money page at 375px width
- **THEN** 總覽, 演出收支, 待確認 and 紀錄 are all reachable

### Requirement: Icon navigation

Below 1000px the platform SHALL show a floating bottom bar with an icon and label for 首頁, 行程, 錢 and 筆記, and the 「記一筆」 button in the centre. At 1000px and above it SHALL show a left sidebar with 首頁, 待辦, 演出, 錢, 行程, 筆記 at the top, and 記一筆, 開發, 工具 and the member's account at the bottom. The 首頁 item in the sidebar SHALL show the number of items waiting for the member when it is above 0. 錢 SHALL show the number of Oen lines pending approval when it is above 0, at every width, for accounts other than `finance_partner`. The current section SHALL be marked by colour and by `aria-current`; in the bottom bar, which has no 待辦 item, `/todos` SHALL mark 首頁. `finance_partner` SHALL see only 錢 and their account at every width.

#### Scenario: Phone navigation

- **WHEN** a member views the app at 390px width
- **THEN** the bar shows 首頁, 行程, 記一筆, 錢, 筆記 in that order

#### Scenario: Desktop navigation

- **WHEN** a member views the app at 1280px width
- **THEN** the sidebar lists all eight sections and the bottom bar is not shown

#### Scenario: Finance partner navigation

- **WHEN** a `finance_partner` views the app at 390px width
- **THEN** 錢 and the account are the only destinations

### Requirement: Desktop two-column pages

At 1000px and above the home page, the show page, the calendar and the upload plan SHALL use side-by-side columns: my money and my turn beside the next show, the week and notes; notes beside todos and money; month grid beside the selected day; next upload beside the dated list. Below 1000px they SHALL stack.

#### Scenario: Show page on a laptop

- **WHEN** a member opens a show page at 1280px width
- **THEN** 筆記 is the left column and 待辦 and 錢 are in the right column

## REMOVED Requirements

### Requirement: Visual direction selection

**Reason**: The direction was chosen on 2026-12-26 and is recorded in `brand-design-system`.
**Migration**: None.

#### Scenario: Superseded

- **WHEN** pages are styled
- **THEN** they follow `brand-design-system`
