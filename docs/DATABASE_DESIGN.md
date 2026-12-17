# Database design

PostgreSQL, schema defined in `src/db/schema.ts` (Drizzle ORM), migrations in `drizzle/`.

## ER diagram

```mermaid
erDiagram
  workspaces ||--o{ data_sources : owns
  workspaces ||--o{ imports : owns
  data_sources ||--o{ drivers : owns
  data_sources ||--o{ teams : owns
  data_sources ||--o{ circuits : owns
  data_sources ||--o{ seasons : owns
  data_sources |o--o{ imports : "produced by"
  seasons ||--o{ races : contains
  circuits |o--o{ races : "held at"
  races ||--o{ race_results : has
  races ||--o{ qualifying_results : has
  drivers ||--o{ race_results : scores
  teams ||--o{ race_results : "represented in"
  drivers ||--o{ qualifying_results : sets
  teams ||--o{ qualifying_results : "represented in"
  imports |o--o{ seasons : "last updated"

  workspaces { serial id PK; text public_id UK; timestamptz created_at; timestamptz last_seen_at }
  data_sources { serial id PK; int workspace_id FK; text slug; text name; text game; source_kind kind }
  imports { serial id PK; int workspace_id FK; int source_id FK; text adapter; text filename; text file_sha256; import_status status; int records_extracted; int records_inserted; int records_updated; int records_skipped; jsonb summary; text error }
  drivers { serial id PK; int source_id FK; text source_ref; text first_name; text last_name; text abbreviation; text nationality; date date_of_birth; int racing_number }
  teams { serial id PK; int source_id FK; text source_ref; text name; text nationality; text color }
  circuits { serial id PK; int source_id FK; text source_ref; text name; text country }
  seasons { serial id PK; int source_id FK; int year; season_status status; int last_import_id FK }
  races { serial id PK; int season_id FK; int circuit_id FK; text source_ref; int round; text name; date race_date; bool has_sprint; bool completed }
  race_results { serial id PK; int race_id FK; session_type session; int driver_id FK; int team_id FK; int grid_position; int finish_position; result_status status; numeric points; int laps_completed; bool fastest_lap }
  qualifying_results { serial id PK; int race_id FK; int driver_id FK; int team_id FK; int position; int best_lap_ms }
```

## Tables

| Table | Purpose | Natural key (unique) |
|---|---|---|
| `workspaces` | One visitor's private space; `public_id` (128 random bits) is the secret in their link and cookie | `public_id` |
| `data_sources` | One universe of data: a game career, a dataset, or the dev fixture | `(workspace_id, slug)` |
| `imports` | Audit trail of every import attempt, including failures and duplicates | — (indexed by `(workspace_id, file_sha256)`) |
| `drivers`, `teams`, `circuits` | Entities of a source; `source_ref` is the source's own id | `(source_id, source_ref)` |
| `seasons` | A championship year within a source | `(source_id, year)` |
| `races` | A round of a season | `(season_id, round)`, `(season_id, source_ref)` |
| `race_results` | Classification of the main race and sprint | `(race_id, session, driver_id)` |
| `qualifying_results` | Final qualifying classification | `(race_id, driver_id)` |

## Integrity rules

- **Foreign keys everywhere.** Source → entities cascade on delete. Results → driver/team are `RESTRICT`:
  a driver with results cannot be deleted on its own. A whole source is removed with
  `deleteSource()` (`src/ingestion/sources.ts`), which deletes seasons first inside one transaction.
- **CHECK constraints:** points ≥ 0; positions > 0; season year 1950–2100; team colour is `#RRGGBB`;
  `finish_position` is set **iff** `status = 'finished'` (a retirement cannot have a position).
- **Enums** for session type, result status, season status, import status and source kind.
- **Indexes** on natural keys, result → driver/team, import hash and start time.

## Workspaces (multi-user without accounts)

The public site lets anyone import a save. Each visitor's sources and imports belong to a workspace; the
browser holds its `public_id` in an httpOnly cookie, and `/open/<public_id>` opens it on another device.
Every read in `src/services/data.ts` is filtered by the current workspace, including lookups by numeric
id, so guessing another workspace's ids returns "not found". Duplicate detection and source slugs are per
workspace. Workspaces not opened for 90 days are deleted with all their data (checked whenever a new
workspace is created). Deleting a workspace deletes its seasons first, then the workspace, so the
`RESTRICT` keys from results to drivers/teams hold (same rule as `deleteSource()`).

## Historical accuracy

Each result row stores the team the driver represented **in that session**. Driver and constructor
statistics are always computed from those rows, never from a "current team" field (there is none).
The development fixture contains an off-season seat swap and a mid-season replacement; integration tests
check that both keep their historical teams.

## Multiple sources

Internal ids are surrogate keys. Game ids live only in `source_ref`, unique per source. A new game or
dataset needs a new adapter, not a schema change.

## Normalisation

Tables are in third normal form. Standings and statistics are not stored (derived data), which avoids
update anomalies; this is a deliberate trade of some CPU per request for guaranteed consistency. If data
volume grows, materialised views can be added without changing the source tables.

## Import process (persistence)

1. Insert an `imports` row with status `running` (outside the transaction, so failures are recorded).
2. In one transaction: upsert source, drivers, teams, circuits, seasons, races, then results and qualifying
   (`INSERT … ON CONFLICT DO UPDATE … WHERE values changed RETURNING (xmax = 0)` to count inserted /
   updated / unchanged rows). Results of re-imported races that no longer exist in the source are deleted.
3. Update the import row to `succeeded` with counts, or `failed` with the error.

## Extended save data (migration `0002_extended_save_data`)

Read from the save in addition to results (see `docs/DATA_EXTRACTION.md`). All tables carry `source_id`
(cascade) so they are scoped and deleted with their source.

| Table | Content | Key / rule |
|---|---|---|
| `source_snapshots` | As-of date of the save and the player's team | PK `source_id` |
| `driver_profiles`, `driver_attributes` | Marketability, aggression, retirement age, super licence; nine rated attributes | PK `driver_id`; `(driver_id, attribute)` |
| `staff_members`, `staff_attributes` | Technical chief, race engineers, head of aerodynamics, sporting director and their ratings | `(source_id, source_ref)` |
| `contracts` | Current contract of a driver **or** a staff member | exclusive arc: `CHECK (num_nonnulls(driver_id, staff_id) = 1)`, partial unique indexes on each side |
| `driver_career_records` | The game's own career statistics, before the save started (per series) and per season | partial unique index per scope; `season` set iff scope = `season` |
| `practice_results` | Best lap, laps and time on track in FP1–FP3 | `(race_id, session, driver_id)` |
| `pit_stops`, `pit_stop_stages` | Every stop with its stage durations | `(race_id, driver_id, stop)`; PK `(pit_stop_id, stage)` |
| `pit_stop_awards` | The game's fastest-pit-stop award per race | `(race_id, position)` |
| `team_finances`, `finance_transactions` | Balance at the save date and the full ledger | PK `team_id` |
| `team_facilities` | Headquarters buildings: level 0–20, condition 0–1 | PK `(team_id, facility)` |
| `part_designs`, `part_design_stats` | Every car part design with costs, fitted count and stat values | `(source_id, source_ref)`; PK `(design_id, stat)` |

**Replace semantics.** Unlike results (upserted and counted as inserted / updated / unchanged), the
extended tables describe the state of the save at one moment. On every import of a source they are
deleted and inserted again inside the same transaction, so a re-import never leaves stale contracts or
designs behind. This is tested in `tests/extended.test.ts`.
