# Database design

PostgreSQL with 42 tables, defined in `src/db/schema.ts` (Drizzle ORM). Migrations are in `drizzle/`. Where the values
come from is recorded per column in the [data dictionary](DATA_DICTIONARY.md).

## Core model

```mermaid
erDiagram
  workspaces ||--o{ data_sources : owns
  workspaces ||--o{ imports : owns
  data_sources |o--o{ imports : "filled by"
  data_sources |o--o{ data_sources : "timeline of"
  data_sources ||--o{ drivers : has
  data_sources ||--o{ teams : has
  data_sources ||--o{ circuits : has
  data_sources ||--o{ seasons : has
  seasons ||--o{ races : contains
  circuits |o--o{ races : hosts
  races ||--o{ race_results : has
  races ||--o{ qualifying_results : has
  races ||--o{ qualifying_stages : has
  drivers ||--o{ race_results : "drove in"
  teams ||--o{ race_results : "entered"
  data_sources ||--o{ career_snapshots : "dated states"
  career_snapshots ||--o{ driver_snapshot_states : holds
  career_snapshots ||--o{ team_snapshot_states : holds
  imports ||--o| import_profiles : describes

  data_sources { int id PK; int workspace_id FK; text slug; text name; text career_guid; text career_fingerprint; int branch; int parent_source_id FK }
  imports { int id PK; int source_id FK; text file_sha256; int adapter_version; import_status status; jsonb summary }
  seasons { int id PK; int source_id FK; int year; jsonb rules }
  races { int id PK; int season_id FK; int round; date race_date; bool completed; numeric race_temp_c; bool race_rain; int safety_cars }
  race_results { int id PK; int race_id FK; session_type session; int driver_id FK; int team_id FK; int grid_position; int finish_position; result_status status; numeric points; int total_time_ms; int overtakes_won }
  qualifying_stages { int race_id PK; bool shootout PK; int stage PK; int driver_id PK; int position; int lap_ms }
  career_snapshots { int id PK; int source_id FK; date as_of_date; int completed_rounds; bool primary_state; jsonb table_hashes }
  driver_snapshot_states { int snapshot_id PK; int driver_id PK; int team_id FK; bigint salary; jsonb attributes }
  team_snapshot_states { int snapshot_id PK; int team_id PK; bigint balance; jsonb facilities }
```

## Tables

| Group | Tables |
|---|---|
| Workspace and imports | `workspaces`, `data_sources` (a career), `imports` (every attempt, also failed ones), `import_profiles` (description of the raw file) |
| Championship | `seasons`, `races`, `circuits`, `drivers`, `teams`, `race_results` (race and sprint), `qualifying_results` (final order), `qualifying_stages` (Q1 to Q3 and sprint shootout) |
| History | `career_snapshots`, `driver_snapshot_states`, `team_snapshot_states` |
| Session detail | `practice_results`, `pit_stops`, `pit_stop_stages`, `pit_stop_awards`, `powertrain_usage` |
| Dated records | `finance_transactions`, `part_designs`, `part_design_stats`, `team_budgets`, `team_objectives`, `driver_career_records`, `facility_history` |
| Present state | `source_snapshots` (which snapshot is the newest), `driver_profiles`, `driver_attributes`, `staff_members`, `staff_attributes`, `contracts`, `team_finances`, `team_facilities`, `team_expertise`, `pit_crew_attributes`, `car_parts` |

## Rules the database enforces

- **Every entity belongs to a career.** Its id in the save is `source_ref`, unique per career. Two careers never share
  a row, even for the same driver.
- **One career per id and timeline:** unique `(workspace_id, career_guid, branch)`.
- **One state per date:** unique `(source_id, as_of_date, completed_rounds)`.
- **A result is consistent:** a finishing position exists exactly when the status is `finished`; points are not
  negative; one row per race, session and driver.
- **A contract has one holder:** a driver or a staff member, never both
  (`CHECK (num_nonnulls(driver_id, staff_id) = 1)`).
- **Ranges:** condition 0 to 1, facility level 0 to 20, qualifying stage 1 to 3, car 1 or 2, year 1950 to 2100.
- **Deleting:** a career removes everything below it. A driver or team with results cannot be deleted alone
  (`RESTRICT`), so whole careers go through `deleteSource()`, which removes seasons first.
- Every foreign key has an index.

## Design notes

- **Team of the day.** Each result stores the team of that session. There is no "current team" from which history could
  be computed wrongly.
- **Normal form and its exceptions.** Tables are in third normal form. JSON is used where the set of keys belongs to the
  game and is always read as a whole: attributes and facilities of a snapshot, budget categories, season rules, the
  import report and the file profile.
- **Derived data is not stored.** Standings, totals and gaps are calculated on request. The exception is the time before the career
  (`past_standings`, `past_team_totals`): its final tables cannot be derived, because most results behind them are not in the save.
- **History has tables of its own** (`past_standings`, `past_races`, `past_results`, `past_team_totals`). It names people who are no
  drivers of the career, and no query of the career can count it by mistake.
- **Two representations of the present.** Ratings, contracts and facilities exist as rows for the newest state and as
  a snapshot for every state. The rows carry constraints and detail (contract terms, staff) that a comparison of dates
  does not need. Both are written in the same transaction from the same input.
- **Missing is NULL.** No column uses 0 or an empty text for "not known".

## Import

Everything after the upload runs in one transaction under a lock per workspace: duplicate check, career identity,
results, extended data, snapshots, report. Results are written with `INSERT … ON CONFLICT DO UPDATE … WHERE` something
changed, which also yields the counts of inserted, updated and unchanged rows. What a newer and an older save may
change is defined in [SNAPSHOTS.md](SNAPSHOTS.md).

## Workspaces

Each visitor's careers belong to a workspace. Its `public_id` (128 random bits) is in an httpOnly cookie and in the
private link `/open/<public_id>`. Every read in `src/services` is limited to the current workspace, including reads by
id, so an id from another workspace is "not found". Limits: 10 careers, 30 imports a day. A workspace that was not
opened for 90 days is deleted by a later import. Deleting a career also deletes its import records and file profiles.

## Migrations

| Migration | Content |
|---|---|
| `0000` to `0001` | Core model, workspaces |
| `0002`, `0003` | Extended save data, one career record per team and season |
| `0004_career_snapshots` | Career identity, dated states, file profiles, race times, weather, qualifying stages, budgets, fitted parts, power units, expertise |
| `0005_careful_mantis` | The time before the career: final tables, races, results, constructor totals; first grand prix of a circuit |

`0004` and `0005` only add columns, tables and indexes, so existing careers stay readable. Their new columns are empty until a
save is imported again. They give up after 5 seconds if a table is locked, instead of blocking the running site.
