## MODIFIED Requirements

### Requirement: Monthly show template

The system SHALL hold one template for show type `monthly`, each item having a title, an assignee name (optional), and an offset in days relative to the performance date (negative = before). Only admin SHALL edit the template. Editing the template SHALL NOT change reminder notes that already exist.

#### Scenario: Admin edits template

- **WHEN** the admin changes an item's offset from -14 to -10
- **THEN** reminder notes created afterwards list the item under 「演出前 10 天」 and existing reminder notes are unchanged

### Requirement: No templates for special shows

Shows of type `special` or `other` SHALL NOT receive a reminder note. Their finance records SHALL behave like any other show.

#### Scenario: Create special show

- **WHEN** a show of type `special` is created
- **THEN** no reminder note is created and the show is selectable on finance pages

## ADDED Requirements

### Requirement: Show reminder note

Saving a show of type `monthly` whose performance date is today or later SHALL create one note attached to that show, titled 「演出提醒」, that lists every template item grouped by offset (「演出前 N 天」, 「演出當天」, 「演出後 N 天」) with the assignee name before the item. The system SHALL NOT create todos from the template. The note SHALL contain no calendar dates, SHALL have no author, and SHALL be shown as written by 「自動提醒」. Members SHALL be able to edit and archive it like any other note.

While attached to its show and not archived, the reminder note SHALL appear only on that show's page: the notes page (list, search and counts), the note count on the show list, and Claude note listings without a show filter SHALL leave it out. An archived reminder note SHALL appear in the archived list.

A show SHALL receive at most one reminder note ever: saving the show again, changing its performance date, or editing, archiving or moving the note SHALL NOT create another one.

#### Scenario: Create monthly show

- **WHEN** a member creates a `monthly` show dated in the future
- **THEN** the show has exactly one reminder note and no todos

#### Scenario: Save again after the note was archived

- **WHEN** the reminder note was edited and archived and the show is saved again
- **THEN** no new reminder note is created and the archived note keeps its text

#### Scenario: Notes page stays free of reminders

- **WHEN** eleven upcoming shows each have a reminder note and a member opens the notes page
- **THEN** none of the eleven notes is listed or counted, and each is visible on its own show page

#### Scenario: Performed show

- **WHEN** a `monthly` show dated yesterday is saved
- **THEN** no reminder note is created

## REMOVED Requirements

### Requirement: Template-generated due dates

**Reason**: Every monthly show produced a batch of todos that had to be ticked off one by one. Jesse decided on 2026-12-26 that a single reminder note per show is enough.

**Migration**: Upcoming monthly shows receive a reminder note through `platform/scripts/oneoff-template-notes-20261226.mts`, which also soft-deletes unfinished template todos of performed shows. Finished template todos stay as history.
