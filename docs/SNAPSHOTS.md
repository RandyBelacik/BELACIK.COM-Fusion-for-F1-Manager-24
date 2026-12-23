# Career identity and history

F1 Manager 24 overwrites its own past: ratings, contracts and balances hold only today's value, and qualifying,
practice, pit stops and transactions are deleted at the turn of the season
([SAVE_FORMAT.md](SAVE_FORMAT.md#how-long-the-game-keeps-data)). Fusion keeps both. This document describes the
rules; the code is `src/ingestion/career.ts`, `persist.ts` and `persist-extras.ts`, the tests are in
`tests/career-import.test.ts`.

## Three questions, answered apart

1. **Which career is it?** Decided by the save's own id.
2. **Which state of it?** Decided by the in-game date and the number of completed races.
3. **When was it uploaded?** Recorded in the import history. It never decides which data is newer.

## Which career

Names are never compared: two careers can run the same team, and one career can rename it.

| Order | Rule | Result shown in the import report |
|---|---|---|
| 1 | Same `CareerID` from the file header, results of shared races equal | Same career |
| 2 | No id (a bare database): same `Player.UniqueSeed` and `Player.FirstGameDay`, results equal | Same career |
| 3 | A career stored before ids were read: at least one shared race and none that differs | Adopted: the id is added to it |
| 4 | Same id, but a shared race has a different result | New timeline of that career |
| 5 | Anything else | New career |

Rule 4 covers a save that was loaded again and played differently. Mixing the two would produce a season that never
happened, so the second becomes a career of its own, linked to the first with the date of the first different race.

## What an import may change

The newest state, by date and then by completed races, is the **head**. Only the head describes the present.

| Data | Newest state | Older state |
|---|---|---|
| Results, calendar, names | Updates what differs | Adds what is missing |
| Session detail of a race (qualifying, practice, pit stops, power units) | Replaces it for the races it delivers | Adds it for races that have none |
| Dated records (transactions, part designs, budgets, objectives, season records) | Authoritative for the period it covers | Adds earlier periods |
| Present state (ratings, contracts, staff, balances, facilities, fitted parts) | Replaces it | Not touched; kept as a snapshot |
| The time before the career (final tables, results, totals) | Adds what is missing | Adds what is missing |

Data that a newer save no longer contains is never deleted for that reason. The one exception: a race that was still
to come and has left the calendar is removed.

Before this build the import did delete it: loading a save of the second season emptied the qualifying of the first.
`tests/career-import.test.ts` ("keeps last season's session detail that the game cleared") guards the fix. Careers
imported earlier can be completed by importing their older saves again.

## Snapshots

Every state inside a save becomes a row of `career_snapshots`, with driver and team values in
`driver_snapshot_states` and `team_snapshot_states`. One save can add several, because the file holds backups.

- **Drivers:** team, seat, contract end, salary, attributes with maxima, mentality, marketability, aggression,
  improvability, retirement age, super licence.
- **Teams:** balance, cash booked since the ledger began, level and condition of each facility.
- The same state imported twice is refreshed, not repeated. The file's current state wins over a backup of the
  same day.
- At most 40 states are kept per career. Above that, the one with the closest neighbours in time is dropped, never
  the first of a season nor the newest.
- The newest five imports of a career also keep the description of the raw file (names, counts, numeric ranges),
  which [Field coverage](DATA_DICTIONARY.md#coverage-by-area) is counted from.

**Career states** in the app compares two of them. It says what differs between two dates, not when or why it
changed in between: nothing is filled in between two states.

## Example

Save B of [SAVE_FORMAT.md](SAVE_FORMAT.md) holds the states 2028-02-20, 2028-06-23 and 2028-07-03. One import stores
all three and makes 2028-07-03 the head. If a save from May 2028 follows, a fourth state is added and the head stays.
If a save from March 2029 follows, it becomes the head; qualifying and transactions of 2028 stay although the new
file no longer has them.

## Safety

Everything after the upload runs in one transaction under a lock per workspace
(`pg_advisory_xact_lock`), so a failed import changes nothing and two uploads at once cannot create a career twice.
A file counts as a duplicate by its SHA-256 and the version of the adapter: after the adapter learns to read more,
the same file is accepted again.
