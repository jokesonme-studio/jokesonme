## ADDED Requirements

### Requirement: Filter notes by category or show

The notes page tabs SHALL read, in this order, 「全部」｜「演出場次」｜「未分演出」｜「已封存」; there SHALL be no separate filter button below the tabs. Pressing 「演出場次」 SHALL open a dialog (`role="dialog"`, `aria-modal="true"`, titled) that lists the shows having notes, grouped under their series 看我笑話, 現代問題維修中心, and 專場 (series without notes are omitted), each show with its date and note count, plus a 「這類全部」 row per series and a 「看全部筆記」 row. Choosing a show SHALL list only that show's notes; choosing 「這類全部」 SHALL list only the notes whose show belongs to that series. Only one condition SHALL apply at a time. The dialog SHALL close from a visible close button, a tap on the backdrop, and the Esc key, and the page behind it SHALL not scroll while it is open. Opening the dialog, choosing, and closing SHALL work from page links alone, so they keep working when client scripts have not started.

While a condition is active the 「演出場次」 tab SHALL be selected and keep its own label, and a highlighted line directly below the tabs SHALL show the condition's full name (wrapping, never cut off) with links to change the show and to clear; 「看全部筆記」 in the dialog and the 「全部」 tab SHALL each return to every note in one press. The condition SHALL live in the page address (`show=<show id>` or `cat=<series>`, the same meaning as the Claude notes API's `show` and `category`) so reloading keeps it. In 「已封存」 the dialog SHALL list the shows of archived notes and choosing keeps the 「已封存」 view (`v=archived&show=…`); opened from 「未分演出」, choosing goes to 「全部」. A note moved to a show that no longer matches SHALL disappear from the filtered list immediately. Access SHALL follow the notes page (admin and members; not `finance_partner`).

##### Example: filtering

| Notes in 「全部」 | Choice in 「演出場次」 | Cards shown | Highlighted line below tabs |
| ----------------- | ---------------------- | ----------- | --------------------------- |
| A on 「第 2 季 11 月號」 (看我笑話), B on 「現代問題維修中心 3」, C without show | 看我笑話 → 這類全部 | A | 看我笑話（這類全部）的筆記 |
| same | 「現代問題維修中心 3」 | B | 現代問題維修中心 3的筆記 |
| same | 看全部筆記 | A, B, C | (none) |

##### Example: dialog groups

| Notes in 「全部」 | Groups in the dialog |
| ----------------- | -------------------- |
| two on 「第 2 季 11 月號」, one on 「第 2 季 10 月號」 (both 看我笑話), one without show | 看我笑話 (3): 第 2 季 11 月號 (2), 第 2 季 10 月號 (1) |
| only notes without show | none; the dialog says no note is on a show yet |

#### Scenario: Pick a show on a phone and clear

- **WHEN** a member on a 390px-wide screen presses 「演出場次」, chooses 「第 2 季 11 月號」, then opens 「演出場次」 again and presses 「看全部筆記」
- **THEN** the dialog opens, the list then shows only that show's notes with the 「演出場次」 tab selected and the highlighted line below showing 「第 2 季 11 月號」, and finally every non-archived note shows again with the highlighted line gone and the 「全部」 tab selected

#### Scenario: Close without choosing

- **WHEN** the dialog is open and the member taps the backdrop, presses the close button, or presses Esc
- **THEN** the dialog closes and the list and its condition are unchanged

#### Scenario: Reassigned note leaves the filtered list

- **WHEN** the list is filtered to 「第 2 季 11 月號」 and a member moves one of its notes to another show
- **THEN** that card disappears from the list without reloading
