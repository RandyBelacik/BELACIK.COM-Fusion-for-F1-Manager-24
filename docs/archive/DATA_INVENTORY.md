# Data inventory

Status: audit of the code base as of 2026-12-18 (Build 0.1.19). Section 7 lists what was implemented from it.
Every field listed here was read in `src/db/schema.ts`, `src/ingestion/canonical.ts` or the F1 Manager 24
adapter (`src/ingestion/adapters/f1m24/{mapping,adapter,extras}.ts`). "Displayed" means a page or component
renders the value; it was established by reading the services (`src/services/*.ts`) and the pages/components.

Route groups (`src/app/(site)`, `src/app/(app)`) do not change URLs, so this document names **routes** (e.g.
`/paddock/pit-stops`).

Legend for provenance:

- **M (measured)**: value copied from the save as the game stores it (possibly unit-converted, e.g. s → ms).
- **D (derived at import)**: computed by the adapter from save values (stated how).
- **S (snapshot)**: describes the save at its current in-game date (`source_snapshots.as_of_date`); replaced on
  every import of the source (`src/ingestion/persist-extras.ts` deletes and re-inserts).
- **A (application)**: created by the application, not from the save.

---

## 1. Data sources

### 1.1 Game save tables read by the F1M24 adapter

Core (`F1M24_TABLES` in `src/ingestion/adapters/f1m24/mapping.ts`, used in `adapter.ts`):

| Save table | Required | Columns used | Goes to |
|---|---|---|---|
| `Staff_BasicData` | yes | StaffID, FirstName, LastName, CountryID, DOB_ISO | `drivers`, `staff_members` |
| `Staff_DriverData` | yes | StaffID, LastKnownDriverNumber, DriverCode (+ Marketability, Aggression, Improvability, HasSuperLicense in extras.ts) | `drivers`, `driver_profiles` |
| `Teams` | yes | TeamID, TeamNameLocKey / TeamName, CountryID, Formula | `teams`; Formula filters F1 |
| `Races` | yes | RaceID, SeasonID, TrackID, Day, State (WeekendType is mapped but not queried) | `seasons`, `races` |
| `Races_Results` | yes | RaceID, DriverID, TeamID, FinishingPos, Points, DNF, StartingPos, Laps, FastestLap | `race_results` (session race) |
| `Races_SprintResults` | no | RaceID, DriverID, TeamID, FinishingPos, ChampionshipPoints, DNF, LapCount, RaceFormula | `race_results` (session sprint) |
| `Races_QualifyingResults` | no | RaceID, DriverID, TeamID, FinishingPos, QualifyingStage, FastestLap, RaceFormula, SprintShootout | `qualifying_results` |
| `Races_Tracks` | no | TrackID, Name, CountryID | `circuits`, race names via `GRAND_PRIX_BY_TRACK` |
| `Countries` | no | CountryID, EnumName | nationality / country text |
| `Player` | no | FirstGameDay, TeamID | career start (filter only), `source_snapshots.player_team_id` |
| `Races_DriverStandings` | no | SeasonID, DriverID, Points, RaceFormula | **not stored**; used only for the import cross-check warning |
| `Teams_Colours` | no (checked ad hoc) | ColourID, TeamID, Colour | `teams.color` |

Extended (`extras.ts`; each table is optional, a missing one adds a warning):

| Save table | Columns used | Goes to |
|---|---|---|
| `Player_State` | Day | `source_snapshots.as_of_date` |
| `Staff_GameData` | StaffID, StaffType, RetirementAge, Retired | role mapping, `driver_profiles.retirement_age/retired` |
| `Staff_Enum_PerformanceStatTypes` | Value, Name | attribute keys |
| `Staff_PerformanceStats` | StaffID, StatID, Val, Max | `driver_attributes`, `staff_attributes` |
| `Staff_Contracts` (ContractType = 0) | StaffID, TeamID, PosInTeam, StartDay, EndSeason, Salary, StartingBonus, RaceBonus, RaceBonusTargetPos | `contracts`, `staff_members` |
| `Staff_Driver_RaceRecordBeforeGameStart` | StaffID, Formula, Total* columns, BestChampionPlace, BestFinish, FirstRace, FirstWin | `driver_career_records` (scope before_game) |
| `Staff_Driver_RaceRecordPerSeason` | StaffID, SeasonID, TeamID, Total* columns ... | `driver_career_records` (scope season, F1 teams only) |
| `Races_PracticeResults` (RaceFormula = 1) | RaceID, PracticeSession, DriverID, TeamID, BestLapTime, LapCount, TimeOnTrack | `practice_results` |
| `Races_PitStopTimings` | RaceID, TeamID, DriverID, PitStopID, PitStopStage, Duration, Lap, IncidentDelay | `pit_stops`, `pit_stop_stages` |
| `Races_PitStopResults` | RaceID, TeamID, DriverID, FinishPosition, FastestPitStopTime, Points | `pit_stop_awards` |
| `Finance_TeamBalance` | TeamID, Balance | `team_finances` |
| `Finance_Transactions` + `Finance_Enum_TransactionType` | TeamID, Day, Value, TransactionType, AffectsCostCap; enum Name | `finance_transactions` |
| `Buildings_HQ` + `Buildings` + `Building_Enum_Types` | TeamID, BuildingID, Type, UpgradeLevel, DegradationValue, Name | `team_facilities` |
| `Parts_Designs` + `Parts_Enum_Type` | DesignID, PartType, TeamID, DesignNumber, DayCreated, DayCompleted, DesignCost, BuildCost | `part_designs` |
| `Parts_Enum_Stats` + `Parts_Designs_StatValues` | DesignID, PartStat, Value, UnitValue (deprecated stats skipped) | `part_design_stats` |
| `Parts_CarLoadout` | DesignID (COUNT per design) | `part_designs.fitted` |

Values read from the save but **discarded** (worth noting, they are not in the DB):

- `Races_Results.FastestLap` is a lap **time** in seconds; only a boolean `fastest_lap` (minimum per race) is
  stored. Each driver's best race lap is lost (`adapter.ts`, "Main race results").
- `Races_QualifyingResults.QualifyingStage` is used to pick the row of the latest stage reached; the stage
  itself (Q1/Q2/Q3 elimination) is not stored. Q1/Q2 lap times of drivers who advanced are dropped.
- `Races_DriverStandings` (game's own championship) only feeds the "Check passed/FAILED" warning string.
- `Player.FirstGameDay` (career start) is used for scoping but not stored.
- `Races.State` is used only for the "complete without results" warning.
- `Staff_DriverData.AssignedCarNumber` is mentioned in docs/DATA_EXTRACTION.md but not read.
- Sprint grid: `gridPosition` is always `null` for sprints (adapter sets it; sprint shootout rows are excluded).

### 1.2 Canonical dataset (`src/ingestion/canonical.ts`)

`canonicalDataset` = `source` {slug, name, game, kind} + `drivers[]` + `teams[]` + `circuits[]` +
`seasons[]` (each with `races[]` holding `results[]`, `qualifying[]`, `practice[]`, `pitStops[]` (with
`stages[]`), `pitStopAwards[]`) + optional `extras` {asOfDate, playerTeamRef, driverProfiles (with
attributes), staff (with attributes), contracts, careerRecords, teamFinances, transactions, facilities,
partDesigns (with stats)} + `warnings[]`. Relational consistency is checked by `findConsistencyErrors()` /
`findExtrasErrors()` (duplicate refs/positions/grids, unknown refs, sprint without `hasSprint`, results on a
race not completed, wins/podiums > starts).

### 1.3 Database tables (`src/db/schema.ts`)

Application: `workspaces`, `data_sources`, `imports`.
Core results: `drivers`, `teams`, `circuits`, `seasons`, `races`, `race_results`, `qualifying_results`.
Extended snapshot: `source_snapshots`, `driver_profiles`, `driver_attributes`, `staff_members`,
`staff_attributes`, `contracts`, `driver_career_records`, `team_finances`, `finance_transactions`,
`team_facilities`, `part_designs`, `part_design_stats`.
Extended session detail: `practice_results`, `pit_stops`, `pit_stop_stages`, `pit_stop_awards`.

### 1.4 Entity-relationship map

```mermaid
erDiagram
  workspaces ||--o{ data_sources : owns
  workspaces ||--o{ imports : owns
  data_sources |o--o{ imports : "produced by"
  data_sources ||--o{ drivers : owns
  data_sources ||--o{ teams : owns
  data_sources ||--o{ circuits : owns
  data_sources ||--o{ seasons : owns
  data_sources ||--o| source_snapshots : "snapshot of"
  imports |o--o{ seasons : "last updated"
  seasons ||--o{ races : contains
  circuits |o--o{ races : "held at"
  races ||--o{ race_results : has
  races ||--o{ qualifying_results : has
  races ||--o{ practice_results : has
  races ||--o{ pit_stops : has
  races ||--o{ pit_stop_awards : has
  pit_stops ||--o{ pit_stop_stages : "split into"
  drivers ||--o{ race_results : scores
  drivers ||--o{ qualifying_results : sets
  drivers ||--o{ practice_results : runs
  drivers ||--o{ pit_stops : "car of"
  drivers |o--o{ pit_stop_awards : "car of"
  teams ||--o{ race_results : "represented in"
  teams ||--o{ qualifying_results : "represented in"
  teams ||--o{ practice_results : "represented in"
  teams ||--o{ pit_stops : crew
  teams ||--o{ pit_stop_awards : crew
  teams |o--o| source_snapshots : "player team"
  drivers ||--o| driver_profiles : has
  drivers ||--o{ driver_attributes : rated
  drivers ||--o{ driver_career_records : "career of"
  teams |o--o{ driver_career_records : "season team"
  staff_members ||--o{ staff_attributes : rated
  teams ||--o{ contracts : employs
  drivers |o--o| contracts : "holder (arc)"
  staff_members |o--o| contracts : "holder (arc)"
  teams ||--o| team_finances : balance
  teams ||--o{ finance_transactions : ledger
  teams ||--o{ team_facilities : HQ
  teams ||--o{ part_designs : designs
  part_designs ||--o{ part_design_stats : stats
```

Every extended table also carries `source_id → data_sources` (cascade) so it is workspace-scoped.
`contracts` is an exclusive arc (`num_nonnulls(driver_id, staff_id) = 1`).

---

## 2. Table-by-table inventory

Column "UI" lists route + component (file). Services: `src/services/data.ts` (core), `extended.ts`
(paddock/extended), `views.ts` (view models). "Not displayed" = no page or component renders it (it may still
be loaded).

### 2.1 Application tables

**workspaces** (A)

| Field | Meaning | UI |
|---|---|---|
| id, public_id | Surrogate key; 128-bit secret in link/cookie | public_id only inside the share link on `/data/sources` (`copy-link.tsx`) |
| created_at, last_seen_at | Creation / last visit; retention purge (`WORKSPACE_RETENTION_DAYS`) | not displayed |

**data_sources** (A, name derived from save)

| Field | Meaning | UI |
|---|---|---|
| slug, game | `f1m24-<career>`, game id | `/data/sources` (page.tsx) |
| name | "F1 Manager 24 · <career or player team>" | everywhere as "Career" meta (profile heroes, season header, compare pickers) |
| kind | game_save / dataset / dev_fixture | FIXTURE badges, fixture banner, `/data/sources` |
| created_at | Row creation | `/data/sources` |
| workspace_id | Scope | not displayed |

**imports** (A)

| Field | Meaning | UI |
|---|---|---|
| adapter, filename, file_sha256, file_bytes, status, started_at, finished_at | Audit of an import | `/data/history` list, `/data/history/[id]` |
| records_extracted/inserted/updated/skipped | Counts | `/data/history`, `/data/history/[id]` |
| summary.entities, summary.warnings | Per-entity counts; adapter warnings incl. the standings cross-check | `/data/history/[id]` (warnings are free text) |
| error | Failure text | `/data/history/[id]` |

### 2.2 Core results tables

**drivers** (M)

| Field | Meaning / provenance | UI |
|---|---|---|
| source_ref | Save StaffID | not displayed |
| first_name, last_name | M; literal or heuristic loc-key (D) | everywhere |
| abbreviation | M (DriverCode, validated A–Z 2–4) | `/drivers/[id]` hero "Code"; `/drivers` DataGrid (hidden column); search keywords |
| nationality | M via Countries (D: camel split) | `/drivers/[id]` hero, `/drivers` grid + filter |
| date_of_birth | M (normalised) | `/drivers/[id]` hero "Born"; age on driver Profile panel and `/paddock/market` (`ageAt(dob, as_of_date)`) |
| racing_number | M (LastKnownDriverNumber) | `/drivers/[id]` hero + watermark; `/drivers` grid; search |

**teams** (M)

| Field | Meaning | UI |
|---|---|---|
| source_ref | TeamID | not displayed |
| name | M (loc key / fallback) | everywhere |
| nationality | M | `/teams/[id]` hero "Base"; `/teams` grid |
| color | M (first `Teams_Colours` ARGB) | swatches, chart series everywhere (via `onLight()`/`onDark()`) |

**circuits** (M)

| Field | Meaning | UI |
|---|---|---|
| name | `GRAND_PRIX_BY_TRACK` circuit name or split track name (D) | `/races`, `/races/[id]`, `/seasons/[id]` calendar, search |
| country | M | **not displayed** (the race's own `races.country` is shown instead) |
| source_ref | TrackID | not displayed |

**seasons** (D)

| Field | Meaning | UI |
|---|---|---|
| year | SeasonID | everywhere |
| status | D: completed when every race has results, else in_progress | StatusBadge on `/seasons`, `/seasons/[id]`, driver/team season tables; dashboard "Champion" vs "leader"; `titleFight()` |
| last_import_id | Last import that touched it | not displayed; used by `pickDefaultSeason()` |

**races** (M/D)

| Field | Meaning | UI |
|---|---|---|
| round | D: order of Races.Day within season | everywhere |
| name | D: official event name from track | everywhere |
| country | M (track country) | `/races` table, `/races/[id]` meta |
| race_date | M (Day serial → ISO) | `/races`, `/races/[id]`, `/seasons/[id]` calendar, dashboard podium subtitle |
| has_sprint | D: any sprint result | "Format" columns, dashboard, results matrix, titleFight sprints left |
| completed | D: has results | Status columns, `/seasons` progress, coverage denominator |
| source_ref, circuit_id | RaceID, FK | not displayed (circuit via join) |

**race_results** (M; session race or sprint)

| Field | Meaning | UI |
|---|---|---|
| session | race / sprint | `/races/[id]` (two classifications), sprint points in analytics |
| team_id | team in that session | everywhere (historical affiliation) |
| grid_position | M (StartingPos; null for sprint) | `/races/[id]` Grid + gained column; `/drivers/[id]` recent results; avgGrid, positions gained, `/analysis` grid/gained; race summary "Winner started"; coverage "Grid positions" |
| finish_position | M; null when DNF | everywhere |
| status | D: DNF flag → dnf, else finished (dsq/dns never produced by the F1M24 adapter) | StatusBadge, DNF counts |
| points | M | everywhere |
| laps_completed | M (Laps / LapCount) | `/races/[id]` classification "Laps" column; race summary uses the winner's laps (`race-summary.tsx`). **Not in `ResultFact`** (`factSelect` in data.ts omits it) so no analytics use it |
| fast_lap (fastest_lap) | D: minimum positive FastestLap of the race | `/races/[id]` icon, race summary, `/analysis` event, `fastestLaps` stat (computed; not shown on profile stat strip) |

**qualifying_results** (M)

| Field | Meaning | UI |
|---|---|---|
| position | M (row of latest stage reached) | `/races/[id]` Qualifying panel; pole in `/races`, `/seasons/[id]`; poles stat; `/analysis` quali_pos; H2H qualifying |
| best_lap_ms | M (FastestLap s × 1000, of the latest stage) | `/races/[id]` lap + gap to pole; `/analysis` pole_gap_pct, teammate_gap_pct; insights "pace", "teammates"; coverage "Qualifying lap times" |
| team_id | team | swatches |

### 2.3 Extended snapshot tables (S)

**source_snapshots**

| Field | Meaning | UI |
|---|---|---|
| as_of_date | Player_State.Day | Paddock header "Save date" (`paddock/shared.tsx`), driver Contract panel subtitle, team "On <date>", age calculations, market "contracts ending this season" (year of as_of_date) |
| player_team_id | Player.TeamID | **only** `/paddock/finances` "Your team" badge. Not used on dashboard, team pages, market, development, facilities, pit stops |

**driver_profiles** (M; F1M24 `Staff_DriverData`, `Staff_GameData`)

| Field | UI |
|---|---|
| marketability | `/drivers/[id]` Profile panel; `/paddock/market` column |
| aggression | `/drivers/[id]` Profile panel only |
| improvability | `/drivers/[id]` Profile panel only |
| retirement_age | `/drivers/[id]` Profile panel only |
| retired | **not displayed**, not used |
| super_licence | `/drivers/[id]` Profile; `/paddock/market` column |

**driver_attributes** (M; long format, nine driver stats, `value` + `max`)

UI: `/drivers/[id]` "Driver ratings" radar + meters (`driver-extended.tsx`); mean (`attributeAverage`) in that
panel's subtitle and as "Rating" in `/paddock/market`. Not used in any comparison (`/compare/drivers`) or in
`/analysis`.

**staff_members** (M; four roles)

| Field | UI |
|---|---|
| first_name, last_name, role | `/teams/[id]` Personnel table (`team-extended.tsx`) |
| nationality, date_of_birth | **not displayed** |
| source_ref | not displayed |

There is no staff page; staff are visible only in the team Personnel table.

**staff_attributes** (M) — only the mean (`attributeAverage`) as "Rating" in `/teams/[id]` Personnel.
Individual staff attributes are **not displayed**.

**contracts** (M; current contracts of F1 teams)

| Field | UI |
|---|---|
| team_id, driver_id/staff_id | driver Contract panel, team Personnel, market Team column |
| position_in_team | `seatLabel()` in driver Contract, team Personnel, market "Seat" (positions 6/7 flagged unverified) |
| start_date | **not displayed** (not selected by any view) |
| end_season | driver Contract, team Personnel, market column + "Contracts ending this season" stat |
| salary | driver Contract, team Personnel, team "Contract salaries" stat (sum), market column, median salary, highest paid |
| starting_bonus | driver Contract only ("Signing bonus") |
| race_bonus, race_bonus_target_position | driver Contract only ("Race bonus … for Pn or better") |

**driver_career_records** (M; game's own statistics)

| Field | UI (`/drivers/[id]` "All-time record") |
|---|---|
| scope, series, season, team_id | Period, Series, Team columns |
| starts, wins, podiums, poles, fastest_laps, points, championships, best_finish | displayed |
| finishes | **not displayed** |
| points_finishes | **not displayed** |
| sprint_wins | **not displayed** |
| best_championship_position | **not displayed** |
| first_race_year, first_win_year | **not displayed** |

Records are not compared with the totals derived from imported results (`docs/KNOWN_LIMITATIONS.md` notes
this).

**team_finances** (S) — `balance`: `/paddock/finances` bar chart + table + balance series anchor;
`/teams/[id]` "Bank balance" stat and chart.

**finance_transactions** (M; full daily ledger from 2024-01-01)

| Field | UI |
|---|---|
| txn_date | balance reconstruction (`balanceSeries`) on `/paddock/finances`, `/teams/[id]` |
| amount | income/expense/net totals, category table, balance series |
| category | category tables on `/paddock/finances` ("Where the money goes", largest income/expense) and `/teams/[id]` |
| affects_cost_cap | **not displayed and not even selected** by any service (`listFinances`, `getTeamExtended` omit it) |

No time bucketing (monthly cash flow) exists; ledger is used only as totals and the cumulative balance line.

**team_facilities** (S)

| Field | UI |
|---|---|
| facility, level | `/paddock/facilities` pips matrix + total level ranking; `/teams/[id]` Facilities |
| condition | `/paddock/facilities` team mean (built facilities) + cell tooltip; `/teams/[id]` percentage (warn < 85%) |

**part_designs** (M)

| Field | UI |
|---|---|
| part_type, design_number | `/paddock/development` per-part tables, `/teams/[id]` Car development |
| fitted | choice of "current design" and "not fitted" note |
| completed_date | only as a flag: "in progress" on team page; fallback for current design |
| design_cost | summed: "Design spend" chart (`/paddock/development`), team "Design spend" column |
| created_date | **not displayed** (loaded by `listDesigns` via `select()`) |
| build_cost | **not displayed** (loaded, unused) |
| source_ref | not displayed |

Count "Designs created" on `/paddock/development` counts **all** rows of `Parts_Designs` for the team, which
may include designs that existed before the career start (no date filter); caption says "since the start of
the career".

**part_design_stats** (M)

| Field | UI |
|---|---|
| stat, unit_value | `/paddock/development`: value shown is `unitValue ?? value` for the **current design only** |
| value | shown only when unit_value is null |

Stats of non-current designs (history of development) are **not displayed**. Units are unverified
(`docs/KNOWN_LIMITATIONS.md`).

### 2.4 Extended session-detail tables (M, completed career races only)

**practice_results**

| Field | UI |
|---|---|
| session, best_lap_ms | `/races/[id]` FP1–FP3 panels (pos by lap, gap to session best); `/drivers/[id]` Practice table |
| laps | `/races/[id]` "Laps"; `/drivers/[id]` "n laps" |
| time_on_track_s | **not displayed, not selected by `getDriverExtended`** (loaded by `getRaceExtended` via `select()` only) |

Coverage panel counts races with practice.

**pit_stops**

| Field | UI |
|---|---|
| stop | `/races/[id]` "stop N" label (N > 1) |
| lap | `/races/[id]` "Lap" column only; selected by `listSeasonPitStops` but unused on `/paddock/pit-stops` |
| duration_ms | `/races/[id]`, `/paddock/pit-stops` (summary, fastest 10), `/drivers/[id]` Pit stops, `/teams/[id]` Median pit stop |
| incident_delay_ms | `/races/[id]` "+x.x" and red bar; used to split clean/incident stops in `pitStopSummary`; mean incl. delays |

**pit_stop_stages** — `/races/[id]` stacked breakdown bar per stop; `/paddock/pit-stops` "Average time per
stage" (`listStageAverages`, SQL `avg` over stages > 0). No spread/consistency per stage.

**pit_stop_awards** — `/races/[id]` "Fastest pit stop award" table (position, car, time, points);
`/paddock/pit-stops` pit crew championship (sum points, award wins).

---

## 3. Stored but unused or underused fields (exhaustive)

| Table.field | Current use | Opportunity |
|---|---|---|
| `race_results.laps_completed` | Shown in race table and winner laps | Not in `ResultFact`; no retirement lap, laps share, mileage, reliability by distance |
| `race_results.grid_position` vs `qualifying_results.position` | Each shown separately | No grid-vs-quali difference (grid changes/penalties) |
| `race_results.fastest_lap` | Icon, event | `fastestLaps` stat computed but only in all-time game record, not in derived stat strip/compare |
| `qualifying_results.best_lap_ms` | Gaps per session | No season-long pace ranking table outside `/analysis`; no per-team car pace |
| `practice_results.time_on_track_s` | none | Practice mileage, programme length |
| `practice_results.laps` | Shown raw | Not summed (mileage per driver/team), not related to results |
| `practice_results.best_lap_ms` | Raw + session gap | No practice→qualifying correlation |
| `pit_stops.lap` | Race table only | Stop timing (first-stop lap share), strategy (number of stops) |
| `pit_stops.stop` | "stop N" label | Stops per car per race (1-stop vs 2-stop) |
| `pit_stops.incident_delay_ms` | Clean/incident split, mean | Incident rate %, mean delay per incident, time lost per team |
| `pit_stop_stages.stage` names | Averages | Spread per stage, bottleneck vs best crew, wing stages frequency |
| `pit_stop_awards.time_ms / points` | Race table, season sum | Award position average, consistency |
| `team_facilities.condition` | Shown | Not related to anything (maintenance need, vs results) |
| `team_facilities.level` | Shown, total | No facility-vs-results relation |
| `part_designs.design_cost` | Summed | Cost per design, per part type, per stat gain |
| `part_designs.build_cost` | **unused** | Build spend, total part cost |
| `part_designs.created_date` | **unused** | Development rate (designs per month), timeline |
| `part_designs.completed_date` | Flag only | Lead time (completed − created), completion timeline |
| `part_design_stats.value` / `unit_value` | Current design only | Improvement between successive designs; history |
| `contracts.start_date` | **unused** | Tenure (as_of − start), contract length |
| `contracts.starting_bonus` | Driver panel only | Total contract cost, team commitments |
| `contracts.race_bonus`, `race_bonus_target_position` | Driver panel only | Bonus exposure: results at or better than target × bonus (counts are exact from results) |
| `driver_career_records.finishes, points_finishes, sprint_wins, best_championship_position, first_race_year, first_win_year` | **unused** | Experience years, conversion rates, reconciliation with derived totals |
| `driver_career_records` (scope season) | Shown in a table | Not reconciled with derived season stats |
| `driver_profiles.marketability` | Shown | No relation to salary |
| `driver_profiles.aggression` | Profile only | vs DNF rate / positions gained (exploratory) |
| `driver_profiles.improvability` | Profile only | vs age (descriptive only; project forbids predictions) |
| `driver_profiles.retirement_age` | Profile only | Years until stored retirement age (market) |
| `driver_profiles.retired` | **unused** | Filter in market; data-quality (retired driver under contract?) |
| `driver_profiles.super_licence` | Shown | Count of eligible non-contracted drivers |
| `driver_attributes` | Driver page, market mean | Not in compare, not vs results, not teammate-relative |
| `staff_members.nationality, date_of_birth` | **unused** | Staff age, staff directory |
| `staff_attributes` (individual) | **unused** (only mean) | Staff profile radar, staff vs crew/development outcomes (exploratory) |
| `finance_transactions.category` | Totals | Category trends over time, spending vs results |
| `finance_transactions.affects_cost_cap` | **unused, not selected** | Cost-cap-relevant spend per team |
| `finance_transactions.txn_date` | Balance line | Monthly cash flow, burn rate |
| `source_snapshots.as_of_date` | Header, ages | Freshness warning, "season elapsed" fraction |
| `source_snapshots.player_team_id` | Finances badge only | Highlight "your team" everywhere, player-team dashboard |
| `circuits.country` | **unused** | (duplicate of `races.country`; low value) |
| `seasons.last_import_id` | Default season only | "Updated by import #n" link |
| `imports.summary.warnings` (cross-check) | Free text | Structured data-quality badge (passed/failed) |

---

## 4. Existing calculations

Analytics (`src/lib/analytics`):

| Function | File | What |
|---|---|---|
| `computeDriverStats` | driver-stats.ts | entries, starts, wins, podiums, poles, points, sprintPoints, classifiedFinishes, bestFinish, avgFinish, avgGrid, avgQualifying, dnfs, dsqs, dnfRate, pointsPerStart, avgPositionsGained, fastestLaps |
| `round1` | driver-stats.ts | 1-decimal rounding of point sums |
| `computeTeamStats` | team-stats.ts | raceWeekends, entries, points, pointsPerRace, wins, podiums, oneTwos, avgFinish, dnfs, driverContribution |
| `driverStandings`, `constructorStandings` (`build`) | standings.ts | points + countback ordering, shared positions |
| `pointsProgression` | progression.ts | cumulative points per round |
| `positionProgression` | progression.ts | championship position per round (exported and tested, not used by any page; `/analysis` computes `champ_pos` in `buildChannels`) |
| `headToHead` | head-to-head.ts | shared races, race/quali ahead, neither classified, as teammates |
| `titleFight` | season-summary.ts | max race/sprint points, points available, contenders, decided |
| `poleConversion` | season-summary.ts | races won from pole |
| `recentForm` | season-summary.ts | last n main races |
| `placesChanged` | season-summary.ts | Σ|grid − finish| per race |
| `median`, `mean` | extended.ts | helpers |
| `pitStopSummary` | extended.ts | per team stops, fastest, medianClean, mean incl. delays, withIncident, under2_5s |
| `financeByCategory` | extended.ts | income/expense/net/count per category |
| `balanceSeries` | extended.ts | backward balance reconstruction, opening balance |
| `attributeAverage` | extended.ts | mean attributes scaled 0–100 |
| `latestDesigns` | extended.ts | latest design per team/part + counts (exported, not used by any page; `/paddock/development` and `team-extended.tsx` use their own `currentDesign` logic) |
| `buildChannels` | parameters.ts | 11 round-by-round parameters + events |
| `channelSummary`, `fiveNumber`, `stdDev` | parameters.ts | n/min/max/mean; five-number summary (type 7); population SD |
| `seasonInsights` | insights.ts | pace, gainer, consistent, form, teammates, reliability |

Calculations inside pages/services (not in `lib/analytics`, so not unit-tested there):

| Where | Calculation |
|---|---|
| `src/services/extended.ts` `listStageAverages` | SQL `avg(duration_ms)` per team × stage, stages > 0 |
| `src/services/extended.ts` `seasonCoverage` | distinct races with quali laps / grid / pit stops / practice |
| `src/services/views.ts` `latestTeamOf` | team of latest result |
| `/paddock/pit-stops` page | pit crew championship (sum award points, award wins); fastest 10 stops; best stage per column |
| `/paddock/finances` page | income/expense/net per team, largest category, outlier rule (> 5× median balance excluded from charts) |
| `/paddock/facilities` page | total level, mean condition of built facilities |
| `/paddock/development` page | `currentDesign` (fitted, else newest completed), designs count, design spend, top value per stat |
| `/paddock/market` page | median salary, highest paid, contracts ending in as-of year, age |
| `team-extended.tsx` | salary bill, per-part counts/spend, fitted/newest design |
| `driver-extended.tsx` | clean-stop median, fastest stop, incident count |
| `race-summary.tsx` | biggest gainer, winner's laps, places changed |
| `/races/[id]` page | gained per result, gap to pole per qualifier |
| `race-extended.tsx` | FP gap to session best, stop bar scaling at P90 |
| `/seasons/[id]` | different winners, different pole sitters |
| adapter `extractF1m24` | standings cross-check vs `Races_DriverStandings` (warning) |

---

## 5. Potential new calculations

Rules carried over from the project: never treat missing as zero; never add an estimated or predicted
parameter (CLAUDE.md, `parameters.ts`); a definition lives once in `src/lib/analytics`, is documented in
`docs/ANALYTICS_METHODOLOGY.md` and on `/docs/methodology`, and is tested. All sample sizes below must be shown in the
UI next to the value. The verified sample save is early season (as-of 2024-05-20, docs/DATA_EXTRACTION.md),
so most per-driver samples are single-digit races; correlations across teams have n ≈ 10–11.

Notation: for a driver *d* in a season, `R_d` = main-race results with status ≠ dns, `C_d` ⊂ `R_d`
classified finishes, `Q_d` qualifying rows. Spearman ρ = Pearson correlation of ranks (average ranks for ties).

### 5.1 Race and qualifying (driver level)

1. **Qualifying → race delta**
   Formula: `Δqr = quali_position − finish_position` over races in `C_d` with a qualifying row; report mean and
   median. Fields: `qualifying_results.position`, `race_results.finish_position`. Level: driver/season, also per
   race. Why: separates Saturday from Sunday performance independent of grid changes. Caveats: DNFs excluded
   (report count); mixes strategy, car and driver. Viz: diverging bar per driver; new `/analysis` parameter
   `quali_to_finish` (calculated). Where: `/analysis`, `/compare/drivers` metric row.

2. **Grid vs qualifying difference (grid change)**
   Formula: `g = grid_position − quali_position` per main race where both exist; count races with `g ≠ 0`.
   Fields: grid, quali position. Level: race/driver. Why: flags grid penalties or pit-lane starts without
   claiming the cause. Caveat: the save does not store the reason; label "grid differs from qualifying", not
   "penalty". Viz: marker in `/races/[id]` classification; count in data-quality panel.

3. **Points conversion rate**
   Formula: `points_finishes_d / |R_d|`, where a points finish is a main-race result with points > 0;
   also `points_d / max_points_available` with max = Σ over the driver's rounds of the session maximum
   observed (as `titleFight`). Fields: points, session. Level: driver/team/season. Why: normalises for car
   level in midfield. Caveat: the observed-max denominator follows the same rule as `titleFight`; small n.
   Viz: metric row in `/compare/drivers`; column in `/drivers` grid.

4. **Retirement lap and laps-completed share**
   Formula: race distance `L_r = max(laps_completed)` over classified finishers of race r (the winner's laps);
   `share = laps_completed / L_r`; for DNFs "retired on lap laps_completed + 1 of L_r" (state as "completed
   n of L laps" to avoid assuming). Season mileage `Σ laps_completed`; team reliability `Σ laps / Σ L_r` over
   its entries. Fields: laps_completed, status. Level: result/driver/team. Why: distinguishes first-lap
   retirements from late ones; reliability as distance completed rather than a binary count. Caveat:
   lapped cars have fewer laps although finished; the save has no retirement cause. Viz: laps bar in race
   table; "distance completed %" stat on `/teams/[id]`; reliability bar chart. Needs `lapsCompleted` added to
   `ResultFact`/`factSelect`.

5. **Teammate battle over the season**
   Formula: per round, cumulative `qualiAhead_a, qualiAhead_b`, `raceAhead_a, raceAhead_b` (rules of
   `headToHead`), median `teammate_gap_pct` so far, and points split `points_a / (points_a + points_b)`.
   Fields: results, qualifying, best_lap_ms. Level: team pair/season. Why: the fairest driver comparison (same
   car). Caveat: mid-season line-up changes split the pair; small n. Viz: step chart of cumulative H2H, plus
   gap distribution box plot. Where: `/teams/[id]` new panel, `/drivers/[id]` H2H panel extension.

6. **Qualifying pace ranking (car + driver)**
   Formula: per driver median `pole_gap_pct` over sessions with a lap; per team median of both cars' best
   lap gap (`min` of the two cars per session). Fields: best_lap_ms. Level: driver/team/season. Why: lap-time
   based pace is more precise than positions. Caveat: the lap stored is from the last stage reached (Q1/Q2
   laps of the same driver are not stored), so track evolution across stages biases eliminated drivers;
   mention it. Viz: ranked horizontal bar / dot plot. Where: `/analysis` summary, `/compare/teams`.

7. **Practice → qualifying relationship**
   Formula: per race Spearman ρ between best FP (min over sessions) rank and qualifying position; per driver
   `practice_gap_pct = (best FP lap − session-best FP lap) / session-best × 100`. Fields: practice best_lap_ms,
   session; quali position/lap. Level: race/driver. Why: shows whether practice order predicts Saturday
   (descriptive, computed after the fact). Caveat: fuel loads and programmes are not recorded; reserve
   drivers in FP1 add rows; ρ per race with ~20 drivers. Viz: scatter FP rank vs quali rank. Where:
   `/races/[id]` practice section.

8. **Practice mileage**
   Formula: `Σ laps` and `Σ time_on_track_s` per driver/team per weekend and season; share of FP1 run by a
   non-race driver. Fields: practice laps, time_on_track_s, contracts.position_in_team. Level: driver/team.
   Why: uses a never-shown column; shows track-time allocation. Caveat: none beyond completeness (coverage).
   Viz: stacked bars per team. Where: `/races/[id]`, `/teams/[id]`.

9. **Consistency**
   Formula: already `stdDev` of finishes; add IQR and the coefficient of variation of points per round
   `CV = sd/mean`. Level: driver. Caveat: n ≥ 4 like insights. Viz: box plot (exists in `/analysis`).

10. **Fastest-lap count in derived stats** — `fastestLaps` already computed in `computeDriverStats`; show it.

### 5.2 Season / championship level

11. **Lead changes**: count rounds i > 1 where the leader of `positionProgression` differs from round i−1
    (ties: leader set changes). Fields: results. Why: volatility of the title fight. Viz: number + leader ribbon
    under the progression chart. Where: `/seasons/[id]`, dashboard hero.
12. **Dominance / concentration**: win share `wins_top / races`; points share of the leader
    `points_1 / Σ points`; Herfindahl index `HHI = Σ (points_i / Σ points)²` for drivers and constructors.
    Caveat: early-season values swing; show n rounds. Viz: stat tiles + Lorenz-style bar. Where: `/seasons/[id]`.
13. **Points-system sensitivity**: recompute standings from finish positions with alternative tables (e.g.
    current table without sprint points; 25-18-15… without fastest-lap point; 10-8-6-5-4-3-2-1; 10-6-4-3-2-1).
    Formula: `points_alt(d) = Σ table[finish_position]`; compare ranks. Fields: finish_position, session.
    Why: shows how robust the order is. Caveat: counterfactual: drivers/teams would race differently; label
    "same results, different table", not a prediction. Viz: slope chart ranks. Where: `/seasons/[id]` tab or
    methodology-explained panel.
14. **Gap to leader per round** — already a parameter; add "maximum lead" and "rounds led" per driver.
15. **Outliers (z-scores)**: robust z = `(x − median) / (1.4826·MAD)` for pit-stop duration within team,
    points per round within driver, finish vs grid. |z| > 3 flagged. Caveat: MAD = 0 with tiny samples → no
    z; never remove, only flag. Where: `/paddock/pit-stops`, `/analysis` events.

### 5.3 Pit stops (team / race level)

16. **Pit stop consistency**: per team over clean stops: IQR = Q3 − Q1 (`fiveNumber`), `CV = sd / mean`,
    P90; incident rate = `stops with incident / stops`; mean delay per incident
    `Σ incident_delay_ms / incidents`; total time lost to incidents. Fields: duration_ms, incident_delay_ms.
    Why: median alone hides variability. Caveat: n stops per team per season can be < 20; show n. Viz: box
    plot per team (horizontal), incident rate column. Where: `/paddock/pit-stops`.
17. **Stage bottleneck**: per team and stage `Δ_s = avg_team_s − min_teams avg_s`; bottleneck = argmax Δ_s;
    also stage share `avg_team_s / Σ_s avg_team_s`. Fields: pit_stop_stages. Caveat: wing stages occur only
    on some stops (exclude zero durations as now); averages of few stops. Viz: heatmap team × stage of Δ.
    Where: `/paddock/pit-stops` (extend the stage table).
18. **Stop timing and strategy**: stops per car per race (`max(stop)`), first-stop lap share
    `lap / L_r`. Fields: pit_stops.lap, stop; laps_completed. Why: strategy pattern (1-stop vs 2-stop).
    Caveat: the save has no tyre compounds, so strategy is counted, not explained; relation to finish is
    association only. Viz: strip chart of stop laps per race. Where: `/races/[id]`, `/paddock/pit-stops`.
19. **Award consistency**: mean award position per team, share of top-3 awards. Where: `/paddock/pit-stops`.

### 5.4 Car development (team level, snapshot)

20. **Development rate**: designs per month = count of designs with `created_date` in month m; lead time
    `completed_date − created_date` (days) per design, median per team/part. Fields: part_designs dates.
    Caveat: designs that predate the career may carry dates before `as_of_date`'s season start; filter by
    first race date of the career season (career start itself is not stored). Viz: timeline / Gantt per team,
    monthly bars. Where: `/paddock/development`, `/teams/[id]`.
21. **Stat improvement per design**: for consecutive design numbers k−1 → k of a team and part,
    `Δ_stat = unit_value_k − unit_value_{k−1}` (or `value`); cumulative Δ since first career design.
    Caveat: UnitValue units and the "higher is better" direction are not verified; present raw Δ with sign,
    no "better/worse" colouring. Viz: line chart per stat by design number. Where: `/paddock/development`.
22. **Cost of development**: `design_cost + build_cost` per design; per team per part; cost per unit stat
    change `Σ cost / Σ |Δ_stat|` (only where Δ ≠ 0). Caveat: build cost may be per unit built (unverified).
    Viz: bars. Where: `/paddock/development`.
23. **Fitted vs newest lag**: `newest_completed.design_number − fitted.design_number`. Shows designs completed
    but not on the car. Where: `/teams/[id]`.

### 5.5 Finances (team level)

24. **Monthly cash flow / burn rate**: `Σ amount` per team per calendar month; burn rate = mean monthly net
    expense. Fields: txn_date, amount. Viz: column chart (diverging). Where: `/paddock/finances`, `/teams/[id]`.
25. **Cost-cap relevant spend**: `Σ −amount where affects_cost_cap = true and amount < 0`; share of total
    expenses. Caveat: the cap value is not in the DB, so no utilisation %. Where: `/paddock/finances`.
26. **Cost per point**: `expenses (or cost-cap spend) / constructor points` and points per $M. Caveat:
    expenses since 1 Jan include pre-season; points accrue over the season; association, not efficiency
    proof; division by 0 → null. Viz: scatter spend vs points with team colours. Where: `/paddock/finances`.
27. **Spending mix vs results**: share of each category in expenses per team; Spearman ρ of category share
    vs constructor position (n ≈ 11). Caveat: n tiny, critical |ρ| ≈ 0.62 at α = 0.05 for n = 11; causal
    direction unknown (rich teams spend and score). Viz: heatmap team × category. Where: `/paddock/finances`.

### 5.6 People (driver / staff level, snapshot)

28. **Salary per point**: `salary × (elapsed fraction) / points`, elapsed fraction = completed rounds / total
    rounds, or simply points per $M salary. Fields: contracts.salary, points. Caveat: salary is current
    contract (snapshot) while points may have been scored for another team; restrict to drivers whose current
    contract team equals their team in the season's results. Viz: scatter salary vs points. Where:
    `/paddock/market`.
29. **Contract expiry timeline**: count of contracts by `end_season` and team, plus tenure
    `as_of_date − start_date`. Viz: swimlane/Gantt team × year. Where: `/paddock/market`, `/teams/[id]`.
30. **Bonus exposure**: `race_bonus × #races with finish ≤ race_bonus_target_position` (exact count from
    results; the amount actually paid is not verified). Where: driver Contract panel.
31. **Age profile**: age at as_of_date vs rating (cross-sectional), stored years to retirement
    `retirement_age − age`. Caveat: cross-section, not a career curve; no prediction. Viz: scatter.
    Where: `/paddock/market`.
32. **Attribute vs results**: Spearman ρ between each attribute and avg finish / points per start; better:
    teammate-relative design, `Δattr = attr_a − attr_b` vs teammate qualifying gap median (car held constant).
    Caveat: n ≈ 10 pairs; game ratings change during the season but only the current snapshot is stored.
    Viz: scatter matrix. Where: `/compare/drivers` (attribute rows) or `/analysis` side panel.
33. **Marketability vs salary**, **aggression vs DNF rate / positions gained**: Spearman, exploratory, n shown.
34. **Staff ratings**: individual staff attributes radar; staff rating vs pit-stop median (sporting director /
    crew) or development rate (technical chief, head of aerodynamics): exploratory only, game mechanics
    unverified. Where: `/teams/[id]` Personnel expand.

### 5.7 Facilities (team level)

35. **Facility level vs results**: Spearman ρ between total level (or a specific facility) and constructor
    points / pit-stop median (for a pit-crew facility if such exists; names not verified here). n ≈ 11,
    snapshot vs season-long results. Viz: scatter with ρ and n. Where: `/paddock/facilities`.
36. **Maintenance need**: count of facilities with condition < 0.85 per team (threshold already used in UI);
    mean condition weighted by level. Where: `/paddock/facilities`.

### 5.8 Career records

37. **Experience**: `asOfYear − first_race_year`; years to first win; conversion rates from before_game
    records `wins/starts`, `podiums/starts`, `points_finishes/starts`, `finishes/starts`. Where: `/drivers/[id]`.
38. **Reconciliation**: per driver and season, game `driver_career_records` (scope season) vs
    `computeDriverStats` (starts, wins, podiums, points). Report differences, do not merge.

### 5.9 Data-quality checks (computed, shown on `/data/history/[id]` and the dashboard coverage panel)

| Check | Rule |
|---|---|
| Standings cross-check | Store pass/fail + mismatch count from the existing adapter check as structured data, not only a warning string |
| Results without grid | main-race rows with `grid_position IS NULL` (coverage counts races, not rows) |
| Missing qualifying lap | qualifying rows with `best_lap_ms IS NULL` |
| Grid ≠ qualifying | as calc 2 |
| Classification continuity | finish positions per race/session are 1..k without gaps |
| Points vs table | detect points system: distinct points per finish position; flag non-monotonic |
| One fastest lap per race | exactly one `fastest_lap = true` per main race |
| Laps sanity | classified `laps_completed ≤ L_r`; DNF with `laps_completed = L_r` |
| Pit-stop vs award | stop minimum per car equals award `time_ms` (verified on first race per docs) |
| Design dates | `completed_date ≥ created_date` |
| Ledger continuity | days without transactions, opening balance plausibility |
| People | retired drivers holding a contract; contracted drivers without profile |
| Career records | calc 38 |

---

## 6. Limitations and impossible analyses

- **No lap-by-lap, sector, tyre, fuel, weather, telemetry or position-on-track data** is imported
  (`docs/ANALYTICS_METHODOLOGY.md`, `docs/research/motorsport-software-analysis.md`): no degradation,
  stint pace, undercut, race-pace, gap-to-car-ahead or overtake counts.
- **Per-driver race fastest-lap time** exists in the save (`Races_Results.FastestLap`) but is reduced to a
  boolean; Q1/Q2 lap times and qualifying stage are dropped. Recoverable by extending the adapter.
- **Snapshots are single points in time**: ratings, contracts, facilities, balances and designs describe the
  save date only; no history of attribute change, upgrades or transfers unless several saves of the same
  career are imported (and even then the extended tables are replaced, not versioned).
- **Single verified save, early season**: means and correlations have small n; team-level correlations have
  n ≈ 11 at most. No inference beyond description.
- **Unverified codes**: contract positions 6/7, part stat units (`UnitValue`), whether higher stat values are
  better, building names' effects, transaction category semantics, `affects_cost_cap` meaning beyond its name.
- **No causes**: DNF cause, penalty reason, incident cause are not stored.
- **Status**: the F1M24 adapter never emits `dsq` or `dns`; DSQ/DNS metrics are structurally zero for saves.
- **Pre-career seasons** are skipped (partial seeded history); career start date is not stored.
- **F2/F3** results are filtered out (career records keep series 2/3 before-game rows only).
- **Predictions** (title odds, driver potential, budget forecasts) are excluded by project rule.

Potential future integrations:
- Store discarded save values: race fastest-lap time per driver, qualifying stage + per-stage laps, game
  standings (for reconciliation), career start date, `Races.WeekendType`.
- Snapshot versioning (keep one snapshot per import) to enable rating/finance trends across saves.
- Other adapters (`DataSourceAdapter`): F1 Manager 23 saves; public historical datasets (e.g. a results
  dataset) as `kind = 'dataset'` for real-world comparison, clearly labelled.
- Game string tables for exact names and enum meanings.

---

## 7. Ranked shortlist (value ÷ effort, implement now)

| # | Calculation / view | Effort | Target route |
|---|---|---|---|
| 1 | Data-quality panel: structured standings cross-check, grid ≠ quali, missing grid/quali laps, classification gaps, one-fastest-lap rule (5.9) | low | `/data/history/[id]`, dashboard coverage panel |
| 2 | Laps completed share + "completed n of L laps" for DNFs + team distance-completed reliability (calc 4); add `lapsCompleted` to `ResultFact` | low | `/races/[id]`, `/teams/[id]`, `/analysis` parameter |
| 3 | Qualifying → race delta and grid-vs-quali difference (calcs 1–2) as calculated parameters | low | `/analysis`, `/compare/drivers` |
| 4 | Pit-stop consistency: IQR, CV, incident rate, time lost; box plot per team (calc 16) | low | `/paddock/pit-stops` |
| 5 | Stage bottleneck heatmap Δ to best crew (calc 17) | low | `/paddock/pit-stops` |
| 6 | Show unused career-record fields + experience + reconciliation with derived totals (calcs 37–38) | low | `/drivers/[id]` |
| 7 | Teammate battle over the season (cumulative H2H + gap distribution, calc 5) | medium | `/teams/[id]`, `/drivers/[id]` |
| 8 | Development timeline: designs per month, lead time, build + design cost, stat Δ per design (calcs 20–22) | medium | `/paddock/development`, `/teams/[id]` |
| 9 | Monthly cash flow, cost-cap spend (`affects_cost_cap`), cost per point scatter (calcs 24–26) | medium | `/paddock/finances`, `/teams/[id]` |
| 10 | Championship dynamics: lead changes, win share, HHI, points-system sensitivity (calcs 11–13) | medium | `/seasons/[id]` (tiles on dashboard) |
| 11 | Market analytics: contract expiry timeline, tenure, salary per point, marketability vs salary; player team highlighted (calcs 28–29, 33) | medium | `/paddock/market` |
| 12 | Practice mileage + practice → qualifying correlation (calcs 7–8, uses `time_on_track_s`) | medium | `/races/[id]`, `/drivers/[id]` |

Cheap side wins: "Your team" badge everywhere `player_team_id` applies; fastest-lap count in derived stats;
facility level vs results scatter with ρ and n (calc 35) on `/paddock/facilities`.

### Implemented in Build 0.1.19

- From item 2: `lapsCompleted` is now part of `ResultFact`; new calculated analysis parameter **Race distance
  completed** (laps ÷ winner's laps × 100, every starter).
- From item 3: new calculated analysis parameter **Qualifying to finish** (qualifying position − finishing position).
- From item 4: pit crew table on `/paddock/pit-stops` shows **spread (IQR) of clean stops** and **incident rate**.
- Label fix: "Designs created" on `/paddock/development` now says it counts every design stored in the save.
- Linked view: on `/seasons/[id]` the drivers' standings table drives the points chart (tick to draw, hover to
  emphasise).

Everything else in the shortlist stays open; DSQ/DNS never being produced by the F1M24 adapter is noted in
`docs/KNOWN_LIMITATIONS.md`.
