## MODIFIED Requirements

### Requirement: Quick add from finance overview

The finance overview SHALL show 「新增收支」 in the page header: an icon button on phones, a labelled button at 1000px and above. Tapping it SHALL first ask which project the entry belongs to, offering performances through the shared show picker and every show of kind `ledger` in a separate group. After a project is chosen, the system SHALL open the same add-transaction sheet used on the show finance page, bound to that project, with a way to go back and choose another project. Saving SHALL use the same transaction save action, and the overview figures SHALL reflect the new entry without a manual reload. The finance page of a single show SHALL show 「記一筆收支」 in its header, which opens the sheet for that show; `?new=1` SHALL open the same sheet.

#### Scenario: Add an expense to a performance from the overview

- **WHEN** a finance member on 財務總覽 taps 新增收支, chooses the performance 「12 月號」, enters an expense of 3000 in 場地租借 and taps 新增
- **THEN** the transaction is saved under 「12 月號」, the overview shows 「已新增到「12 月號」」, and the 花掉 figure grows by 3000

#### Scenario: Add to a non-performance ledger

- **WHEN** a finance member taps 新增收支 and chooses 「共同基金支出」 under 非演出科目
- **THEN** the add-transaction sheet opens titled 「新增收支・共同基金支出」

#### Scenario: Change project before saving

- **WHEN** the sheet is open for one project and the member taps 換一個專案
- **THEN** the project chooser appears again and nothing is saved
