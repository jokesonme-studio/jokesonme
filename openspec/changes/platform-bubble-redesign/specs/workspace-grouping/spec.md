## Purpose

Workspace grouping keeps every function of the troupe platform reachable from six entries on both phone and desktop, without changing any existing address.

## ADDED Requirements

### Requirement: Seven main sections

The platform SHALL group its pages into seven sections: 首頁 (`/home`, `/todos`), 演出 (`/shows`, `/deals`), 行程 (`/calendar`, `/youtube-schedule`), 筆記 (`/ideas`), 錢 (`/finance`), 開發 (`/tickets`), 工具 (`/tools`). Pages that share a section SHALL be connected by one switch below the page title: 演出 and 商演, 月曆 and 上片規劃. Below 1000px, where 開發 has no navigation item of its own, 工具箱 and 開發 SHALL also be connected by such a switch. Every existing address SHALL keep working and SHALL mark its section as current.

#### Scenario: Old address

- **WHEN** a member opens `/youtube-schedule` on a phone
- **THEN** the upload schedule is shown, 上片規劃 is selected in the switch, and 行程 is the current section

#### Scenario: Reach dev tickets on a phone

- **WHEN** a member opens 工具 on a phone and selects 開發
- **THEN** the dev ticket board opens

### Requirement: Upload plan shows which video goes out on which day

The platform SHALL provide the YouTube upload plan at `/youtube-schedule` as 上片規劃 under 行程. It SHALL state the next upload first, then list every planned week grouped by month, each with its date and weekday, video title, the show it came from and its status (已上片, 剪輯中, 待剪, 重點片, 缺片). A week without a video SHALL be listed as 缺片 with the recorded suggestions for filling it. On phones the dated list SHALL come before the suggestions. The home page, the calendar, the show page and this page SHALL read the same schedule, so that a date changed once changes everywhere. The schedule SHALL remain a file in the repository and SHALL be read-only on the web.

#### Scenario: Read the plan

- **WHEN** a member opens 上片規劃 on 2026-12-26
- **THEN** the page states 維修中心 ep11 on 12/30（三） as next, and lists the weeks from 12/23 to 3/24 under their months

#### Scenario: Missing week

- **WHEN** a member looks at 3/17
- **THEN** the week is marked 缺片 and the four recorded suggestions are shown

#### Scenario: One source

- **WHEN** an upload's date changes in the schedule
- **THEN** the calendar, the show page and 上片規劃 all show the new date

### Requirement: Uploads appear on the calendar

The calendar SHALL show scheduled YouTube uploads together with performances and internal events, each kind distinguishable by its colour and by its text label in the day list. Gap weeks SHALL NOT appear as uploads. Uploads SHALL be read-only on the calendar.

#### Scenario: Upload day

- **WHEN** a member selects 2027-01-27
- **THEN** the day list shows 《看我訪談》 labelled 上片 with no edit control

#### Scenario: Gap week

- **WHEN** a member views 2027-03-17
- **THEN** no upload marker is shown on that day
