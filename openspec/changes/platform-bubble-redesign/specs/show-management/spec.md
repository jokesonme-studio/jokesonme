## ADDED Requirements

### Requirement: Show start time, venue and preparation stage

A performance SHALL optionally store a start time, a venue of 1 to 60 characters, and a preparation stage of 發想, 籌備 or 售票. `admin` and `member` SHALL be able to edit them. Existing shows SHALL keep working with all three empty. The displayed stage SHALL be 演出 on the performance date and 收尾 after it regardless of the stored value; before the date it SHALL be the stored value, or 發想 when none is stored. Changes SHALL be recorded in the audit log.

#### Scenario: Stage follows the date

- **WHEN** a show stored as 售票 is viewed
- **THEN** the displayed stage depends on today's date in Taipei

##### Example: displayed stage for a show dated 2027-03-27

| Stored | Today | Displayed |
| ------ | ----- | --------- |
| (none) | 2027-01-05 | 發想 |
| 售票 | 2027-03-26 | 售票 |
| 售票 | 2027-03-27 | 演出 |
| (none) | 2027-03-28 | 收尾 |

#### Scenario: Invalid stage

- **WHEN** a request stores a stage outside the three values
- **THEN** the database rejects it and the show is unchanged
