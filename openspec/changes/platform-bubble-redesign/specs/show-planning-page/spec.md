## MODIFIED Requirements

### Requirement: Monthly planning page

Each performance SHALL have one page that gathers everything about it. The header SHALL show the series, name, date in `M/D（週）` form, days remaining, start time and venue when recorded, and the five stages with the current one marked; members SHALL change the stage from the header before the performance date. Below it the page SHALL show 筆記 with an inline composer, 待辦 with done and total counts, 錢 with that show's income, expense and a link to its finance page, and 影片 when uploads match the show. Below 1000px a switch SHALL offer 總覽, 筆記, 待辦, 錢 and 影片, starting on 總覽; 影片 SHALL be omitted when nothing matches. New notes, todos and transactions started here SHALL be attached to this show. The shows page SHALL list only `performance` rows in two groups: upcoming (dated on or after today, ascending) and 「已演出／其他」 (dated before today, undated, or archived). `finance_partner` SHALL NOT access planning pages.

#### Scenario: Open October show

- **WHEN** a member opens 「第 2 季 10 月號」
- **THEN** the header shows its date, days remaining and stage, followed by its notes, todos and money

#### Scenario: Shows page grouping

- **WHEN** today is 2026-10-03 and performances are 10 月號 (10/24), 11 月號 (11/21), 9 月號 (9/26), 《直球》(undated)
- **THEN** the upcoming group lists 10 月號 then 11 月號, 「已演出／其他」 lists 9 月號 and 《直球》, and no ledger row appears

#### Scenario: Write a note on the show page

- **WHEN** a member types 「開場改成觀眾投票」 into the 筆記 composer on the 10 月號 page and presses 存
- **THEN** the note is attached to 10 月號 and appears at the top of that page's notes

#### Scenario: Figures match finance

- **WHEN** a member compares the 錢 section with the same show's finance page
- **THEN** income and expense are identical

### Requirement: Shows page emphasises only the next show

The shows page SHALL show the next two performances as coloured cards and the rest as white cards. Every card SHALL show date, series, name, stage, number of notes, and done and total todos when the show has todos. The 「已演出／其他」 group SHALL be collapsed by default behind a control showing its count.

#### Scenario: Default shows page

- **WHEN** a member opens the shows page while 10 月號 is next and 11 月號, 12 月號 follow
- **THEN** 10 月號 and 11 月號 are coloured cards, 12 月號 is a white card, and past or undated shows are hidden until 「已演出／其他（N）」 is tapped

## ADDED Requirements

### Requirement: Show page lists matching uploads

Each scheduled upload that came from a specific performance SHALL record that show's id. The show page SHALL list the uploads recorded for it with date, title and status, and SHALL link to 上片規劃. An upload without a recorded show SHALL NOT be listed on any show page. Matching SHALL NOT rely on show names.

#### Scenario: Recorded show

- **WHEN** a member opens 「看我笑話｜第 2 季 12 月號 feat 神秘大來賓」
- **THEN** 《看我訪談》, 《看我心臟病》 and 《看我壞孩子》 are listed with their dates

#### Scenario: Similar name in another series

- **WHEN** a member opens 「現代問題維修中心｜第 2 季 10 月號」
- **THEN** 《看我觸發》, which came from 「看我笑話｜第 2 季 10 月號」, is not listed
