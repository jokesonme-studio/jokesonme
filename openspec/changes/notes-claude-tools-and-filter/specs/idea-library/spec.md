## ADDED Requirements

### Requirement: Filter notes by category or show

The notes page SHALL show a 「篩選」 button in the 「全部」 and 「已封存」 views. Pressing it SHALL reveal the categories 看我笑話, 現代問題維修中心, and 專場 (the series of a note's show) and the shows that have notes in the current view, each with its note count. Choosing a category SHALL list only the notes whose show belongs to that series; choosing a show SHALL list only that show's notes. Only one condition SHALL apply at a time. While a filter is active the button SHALL name the active condition and a 「清除篩選」 control SHALL return to every note of the current view. The condition SHALL live in the page address so reloading keeps it. A note moved to a show that no longer matches SHALL disappear from the filtered list immediately. Access SHALL follow the notes page (admin and members; not `finance_partner`).

##### Example: filtering

| Notes in 「全部」 | Filter | Cards shown |
| ----------------- | ------ | ----------- |
| A on 「第 2 季 11 月號」 (看我笑話), B on 「現代問題維修中心 3」, C without show | category 看我笑話 | A |
| same | show 「現代問題維修中心 3」 | B |
| same | none | A, B, C |

#### Scenario: Filter by show and clear

- **WHEN** a member presses 「篩選」, chooses 「第 2 季 11 月號」, then presses 「清除篩選」
- **THEN** the list first shows only that show's notes with the button reading 「篩選：第 2 季 11 月號」, then shows every non-archived note again

#### Scenario: Reassigned note leaves the filtered list

- **WHEN** the list is filtered to 「第 2 季 11 月號」 and a member moves one of its notes to another show
- **THEN** that card disappears from the list without reloading
