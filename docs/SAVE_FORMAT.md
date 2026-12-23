# F1 Manager 24 save format

What a `.sav` file contains and how Fusion reads it. The game has no public documentation of this format that the
author could find, so everything here was established on files.

**Evidence.** Two saves of two different careers, both game build 1.11.0, holding five dated database states:

| | Save A | Save B |
|---|---|---|
| Size | 3.4 MB | 5.9 MB |
| States inside (in-game date) | 2024-05-20, 2024-02-18 | 2028-07-03, 2028-06-23, 2028-02-20 |
| Tables in the newest state (without SQLite's own) | 329 | 326 |
| Seasons with results | 1 (7 races) | 3 (53 races) |
| Points added up from results against the game's table | all 42 drivers equal | all drivers equal in 2026, 2027 and 2028 (22, 25 and 30) |

Both files carry the marker of an external save tool, so the tables such tools add are listed as their own area in
the [data dictionary](DATA_DICTIONARY.md). Two saves are evidence, not proof: other game builds may differ. Every
import therefore repeats the checks and lists tables and columns it does not know.

## Container

```
GVAS header (Unreal Engine)          class CareerSaveGame, one metadata block per state
└─ one zlib stream                   at offset 94,515 in save A and 28,508 in save B
   ├─ SQLite database                the current state
   ├─ SQLite database                a backup from some days earlier (save B only)
   └─ SQLite database                the state at the start of the career or season
```

- The stream's offset differs per file, so it is searched for: a zlib header has CM = 8 and
  (CMF · 256 + FLG) mod 31 = 0 (RFC 1950). Each database is cut out by the page size (offset 16) and page count
  (offset 28) of its own SQLite header.
- Each metadata block holds the career's id (`CareerID`, 32 hexadecimal digits, equal in all blocks of a career),
  the in-game day, the MD5 of its database and whether a tool changed the save. The branch string
  `++volta24+game+1.11.0` holds the game build.
- The id does not prove a career. Careers started from one shared save, such as a season mod, all keep the `CareerID`,
  `Player.UniqueSeed` and `Player.FirstGameDay` of that save (seen in two saves with different teams and calendars).
  Fusion therefore holds the races against each other as well ([SNAPSHOTS.md](SNAPSHOTS.md#which-career)).
- The date in a block can differ from the database it stands for: in a third save, marked as changed by a tool, the oldest state is 110 days older than its
  block says. Fusion goes by the database and the import report names the difference.
- The blocks also hold the player's name and logo. Fusion does not read those properties.
- A plain SQLite file, such as a `main.db` exported by another tool, is accepted too. It has no career id.

## Conventions inside the database

| Convention | Meaning |
|---|---|
| Day numbers | Days since 1899-12-30: 45353 is 2024-03-02, the date of the 2024 Bahrain race |
| `RaceFormula`, `Teams.Formula` | 1, 2, 3 = Formula 1, 2, 3. Fusion imports Formula 1 only |
| `Races.State` | 0 pending, 1 in progress, 2 complete |
| Names | `[STRING_LITERAL:Value=\|Name\|]` is exact; `[StaffName_Forename_Male_Ed]` is a translation key, shortened to its last part and tidied |
| Retired cars | `DNF` = 1, and still a finishing position (their place in the classification). Fusion stores the status and drops the position |
| `Races_Results.Time` | The car's own race time in seconds. A gap is only meaningful between cars on the same lap |
| `FastestLap` | A lap time in seconds, not a flag |
| `Sponsorship_RaceBonuses` | Three finishing positions per driver and race (0 hard, 1 medium, 2 easy), the chosen one and whether it was met. In both careers *met* equals finishing at or above the position, retirements excluded, for 1,299 of 1,313 chosen targets; the other 14 fall in four races and are not explained. Fusion shows the game's outcome |
| No pit stop | The largest 32-bit float (3.4 · 10³⁸) instead of an empty value |
| Colours | 0xAARRGGBB |
| Attributes | `Staff_PerformanceStats` as value and maximum; the names come from an enumeration table |

## How long the game keeps data

This is the most important property of the format for an analytics tool: **the game deletes detail when a season
ends.** Save B, from 2028, holds race results of 2026 to 2028, but qualifying of 2028 only.

| Kept | Data |
|---|---|
| Whole career | Race and sprint results with times and overtakes, calendar, championship tables, sponsor targets per driver and race, team budgets, season objectives, board confidence in the player, pit crew awards, driver records per season |
| Current season | Qualifying, practice, stages of pit stops, transactions (from 1 January), part designs, power units used |
| Date of the save | Contracts, attributes, balances, facilities, fitted parts and their condition, expertise, pit crew attributes |

A save from every season, or better from every few races, is therefore the only way to keep a whole career. What
happens when several saves are imported is described in [SNAPSHOTS.md](SNAPSHOTS.md).

## What is not in the saves examined

- **Lap and sector times.** `Save_TimingManager_Laps`, `Save_TimingManager_Sectors`, `Save_Strategist_LapHistory`,
  `Save_WeatherHistory` and `Save_CarAI_Race_Stints` exist but were empty in all five states. Whether a save made
  during a session fills them was not tested.
- **Telemetry, fuel and tyre wear over a race:** not found. `Races_Strategies` holds example strategies of the
  2021 season that ship with the game, not what happened in the career.
- **The cause of a retirement:** no field was identified.

## The time before the career

A save also holds history from before its first race. The game seeds it when a career is created and uses it for its record pages.
Fusion reads it since Build 0.1.190 and keeps it apart from the career (`adapters/f1m24/before.ts`). It is real Formula 1 only as
far as the author of the database entered it: a modified database can say anything.

| Data | Table | Save A (starts 2024) | Save B (starts 2026, modified) |
|---|---|---|---|
| Final championship tables | `Races_DriverStandings`, `Races_TeamStandings` | 2020 to 2023 | 2020 to 2025 |
| Engine supplier of each season | `Parts_TeamHistory` | from 2021 | from 2021 |
| Race results | `Races_Results` | 71 races of 2020 to 2023 | none |
| Totals of the constructors | `Teams_RaceRecordBeforeGameStart` | present | empty; only the seasons entered (`Teams`) |
| Totals of the drivers | `Staff_Driver_RaceRecordBeforeGameStart` | present for drivers still in the game | the same |

What is wrong with it, and what the import does:

- **People are missing.** Whoever has left the database is not in the final tables; save B holds 15 of the drivers of 2021. The page names the places that are missing.
- **Points contradict the places** in 15 of the 71 races, all of 2023. They are left empty when they do not fall with the place, exceed 26 or
  go to a place after the tenth.
- **Constructors are mixed up** in 4 races, where three or more cars carry the same one. They are left empty for that race.
- **Only the first two places** are stored for 15 races. Sprints, laps and usable lap times are missing for all.
- **The totals end early**, for the constructors with 2021. `TotalDriverStarts` counts races here, but cars in the tables since the start.
- **Holders of lap records** are not shown: in modified saves the id points to someone else.

In save B the career starts on 2024-12-28 while the first results are from 2026. The seasons 2024 and 2025 are history too: their
final tables are stored without a single result, and the game's own mark of the first race says 2026.

## Reading a save

```
file ─► detect by content ─► unpack ─► open every state (sql.js) ─► map to the canonical dataset
     ─► validate ─► one transaction in PostgreSQL
```

| Step | Where | Rule |
|---|---|---|
| Detect | `src/ingestion/adapters` | By the first bytes (`GVAS` or `SQLite format 3`), never by the file name |
| Unpack | `adapters/f1m24/unpack.ts`, `header.ts` | Output limited to 512 MB, at most 4,096 candidate positions |
| Map | `mapping.ts`, `adapter.ts`, `extras.ts` | Columns are looked up by name. A missing required column stops the import with a list of what was found; a missing optional table is reported and the rest is imported |
| Describe | `raw/profile.ts` | Table and column names, counts and numeric ranges of the current state; no text |
| Validate | `canonical.ts` | Zod schema, then references and ranges |

On the site all of this runs in the visitor's browser, in a Web Worker: `DecompressionStream` for zlib and sql.js
(SQLite compiled to WebAssembly). Only the canonical dataset is sent to the server, as gzip JSON. Reasons: the file
stays on the device, and Vercel's Hobby plan accepts request bodies of at most 4.5 MB. The command line uses the
same adapter with `node:zlib`; a test checks that both give the same result.

What each field means and where it goes is recorded per column in the [data dictionary](DATA_DICTIONARY.md).

## Checking another save

```bash
npm run inspect:save -- path/to/save.sav --filter Race --sample 2   # tables, columns, sample rows
F1M24_SAMPLE_SAV=path/to/save.sav npm test                          # adds the test on a real save
```

The [Data explorer](DATA_EXPLORER.md) shows the same in the browser. Saves are personal data: never commit one.

## Alternatives considered

| Option | Decision |
|---|---|
| Own reader (chosen) | About 250 lines on documented formats (zlib, SQLite); no licence obligations |
| Code of [DatabaseEditor](https://github.com/IUrreta/DatabaseEditor) | GPL-3.0 licence file, LGPL declared in `package.json`. Read for orientation only, no code used |
| The uploaded "Swofty Launcher" 1.5.0 | An installer for an F1 25 mod launcher (inspected with `file` and `strings`, never run). Nothing in it concerns F1 Manager |
