# Data extraction (F1 Manager 24)

Status: **implemented and verified on one real save.** The unpacker, mapping, validation and persistence
were run on a real F1 Manager 24 save (game build 1.11.0, a custom-team career in its first season,
3.4 MB) supplied by the project author on 2026-12-17. Points derived from the imported race and sprint
results matched the game's own championship table (`Races_DriverStandings`) for all 42 drivers listed for
that season. One save is evidence, not proof: other game builds or later career seasons may differ, which
is why every import repeats this check and reports the outcome.

## What is known (verified)

| Fact | Evidence |
|---|---|
| DatabaseEditor (IUrreta) edits F1 Manager 23 and 24 saves | Repository README: "Open source tool to edit your save files from F1 Manager 23 & 24" |
| DatabaseEditor is JavaScript/Node and depends on `sql.js` and `pako` (zlib) | `package.json` of the repository (version 3.6.3 at time of reading) |
| DatabaseEditor credits xAranaktu's *F1-Manager-2022-SaveFile-Repacker* for the save repacker | README credits |
| DatabaseEditor's LICENSE file is GPL-3.0, while `package.json` declares `LGPL-3.0-or-later` | LICENSE and package.json (conflict noted) |
| The SQLite file header stores page size at offset 16 and page count at offset 28 | sqlite.org file format specification |
| A zlib stream starts with a 2-byte header where CM = 8 and (CMF·256 + FLG) mod 31 = 0 | RFC 1950 |

Together these indicate that an F1 Manager save embeds its game state as an SQLite database inside
zlib-compressed data. The exact byte layout (offsets, chunk headers) used by DatabaseEditor could **not**
be read in this environment (GitHub source pages were blocked for automated access), so it is not
reproduced here and no offsets are hard-coded.

## Findings from the real save

| Finding | Consequence in the adapter |
|---|---|
| The `.sav` starts with `GVAS` (Unreal Engine) and contains two SQLite databases in one zlib stream at offset 94,515: the current game state (331 tables) and an older state of the same career (317 tables, no 2024 results, default team name) | Use the database with the most rows in `Races_Results`; report that a choice was made |
| `Races_SprintResults`, `Races_QualifyingResults` and `Races_DriverStandings` also hold F2 and F3 rows (`RaceFormula` 2 and 3); `Teams.Formula` marks each team's series | Import only `RaceFormula = 1` and F1 teams |
| `Races_QualifyingResults` mixes qualifying and sprint shootout (`SprintShootout` = 1), one row per driver per stage (`QualifyingStage` 1–3) | Exclude sprint shootout; keep each driver's row from the latest stage reached |
| Seasons before the career start (2020–2023 in the sample) are seeded history: some races have only 2 result rows, and derived points disagree with the game's standings for 12–19 drivers per season | Import only seasons from the one containing `Player.FirstGameDay` |
| `Races.Day` and `Player.FirstGameDay` are day serials with epoch 1899-12-30: 45353 = 2024-03-02, the real date of the 2024 Bahrain GP, and the next rounds also match the real 2024 calendar | Race dates are imported |
| `Races.State`: 0 Pending, 1 InProgress, 2 Complete (`Races_Enum_State`) | A race is completed when it has F1 results; a "Complete" race without results is reported |
| Names are literals `[STRING_LITERAL:Value=\|Randy\|]` (exact) or localisation keys `[StaffName_Forename_Male_Ed]` | Literals decoded exactly; keys shortened to the last segment and reported |
| A retired driver (`DNF` = 1) still has a `FinishingPos` (classification order) | Stored as DNF without a finishing position (schema rule) |
| `FastestLap` is a lap time in seconds, not a flag | The fastest lap of a race is the minimum positive value |
| `Teams_Colours.Colour` is 0xAARRGGBB (Ferrari 4293394477 = #E8002D) | First colour of each team imported |
| Nationalities are `CountryID` references to `Countries.EnumName` (e.g. `UnitedKingdom`) | Country name with spaces inserted |
| `Staff_DriverData.LastKnownDriverNumber` is the racing number; `AssignedCarNumber` is the car slot (1/2) | Racing number imported |
| `DOB_ISO` is sometimes unpadded (`2000-7-9`) | Normalised to ISO 8601 |

### Extended data (`src/ingestion/adapters/f1m24/extras.ts`)

| Finding | Consequence in the adapter |
|---|---|
| `Player_State.Day` is the current game day (45432 = 2024-05-20 in the sample) | Stored as the as-of date of the snapshot |
| `Staff_PerformanceStats` holds (StaffID, StatID, Val, Max); names in `Staff_Enum_PerformanceStatTypes`. Drivers have nine stats (cornering … accuracy), other staff types their own subsets | Attributes imported as snake_case keys with value and max |
| `Staff_Contracts.ContractType` 0 = current. Drivers: `PosInTeam` 1/2 race seats, 3 reserve; 6 and 7 also occur and are **not verified** | Only current contracts of F1 teams; unverified positions are shown as "Position N (unverified)" |
| `StaffType` 1–4 = technical chief, race engineer, head of aerodynamics, sporting director | Imported as staff with ratings |
| Career statistics in `Staff_Driver_RaceRecordBeforeGameStart` (per series) and `Staff_Driver_RaceRecordPerSeason` (no series column) | Per-season records are imported for F1 teams only; counts are capped at starts |
| A pit stop's stationary time equals the sum of its stages in `Races_PitStopTimings`: for every awarded stop of the first race this sum equals `Races_PitStopResults.FastestPitStopTime` (checked, e.g. 2.468 s) | Stationary time stored as that sum; the incident delay separately |
| `Races_PitStopResults` stores FLT_MAX (3.4·10^38) as the time of a car without a stop | Imported as "no time" (valid only for 0 < t < 600 s) |
| `Finance_Transactions` covers every day since 2024-01-01 for all F1 teams; `Finance_TeamBalance` is the balance at the save date; categories in `Finance_Enum_TransactionType` | Full ledger imported; balance history reconstructed from it |
| `Buildings_HQ` joined with `Buildings` and `Building_Enum_Types` gives each facility's level (`UpgradeLevel`) and condition (`DegradationValue`, 0–1) | Imported per team |
| `Parts_Designs` + `Parts_Enum_Type` + `Parts_Designs_StatValues` (Value, UnitValue; deprecated stats skipped); `Parts_CarLoadout` shows what is fitted | Designs, costs, stat values and fitted counts imported; the meaning of UnitValue units is not verified |
| `Races_PracticeResults` holds FP1–FP3 for all series (`RaceFormula`) | F1 only |

Every lookup checks that its table and columns exist; a missing table only adds a warning, so older or
newer game builds still import their results. Real sample: 31 drivers, 11 teams, 55 staff, 86
contracts, 24 career records, 374 practice rows, 276 pit stops, 154 award rows, 2,604 transactions,
175 facilities and 189 part designs; no consistency errors.

## Design

```
file ─► detect (magic bytes) ─► unpack ─► open SQLite (sql.js) ─► introspect tables
     ─► map to canonical dataset ─► Zod + relational validation ─► transactional upsert
```

- **Detection** uses file contents (`GVAS` = Unreal Engine save, or `SQLite format 3\0`), never the extension.
- **Unpacking** (`src/ingestion/adapters/f1m24/unpack.ts`) tries each valid zlib header position, inflates
  with a 512 MB output cap and a candidate limit, and slices every SQLite database found using its own
  header. A plain SQLite file (e.g. a `main.db` exported by another tool) is also accepted.
- **Mapping** (`mapping.ts`, `adapter.ts`) resolves columns by introspection with candidate names. A missing
  required table/column fails the import with a *schema mismatch* that lists what the file actually
  contains. Nothing is guessed silently; every assumption that changes data is reported as a warning.
- **Scope:** only drivers/teams that appear in imported sessions are stored; seasons are those with at
  least one result, with their full calendar; a race is "completed" when it has results.

## Where the parsing runs

On the public site the save is parsed **in the visitor's browser** (Web Worker, `DecompressionStream` for
zlib, sql.js WebAssembly for SQLite; `src/ingestion/browser`). Only the extracted dataset (gzip JSON, tens
of KB) is sent to the server, which validates it again with the same Zod schema and consistency checks.
Reasons: Vercel Functions on the Hobby plan accept request bodies of at most 4.5 MB (the 20 MiB option is a
Pro-plan beta; Vercel documentation, "Functions limitations", updated 2026-12-11), and the save file never
leaves the user's device. The same adapter code runs on the server for the CLI (`node:zlib` instead of
`DecompressionStream`); a test checks that both produce identical output.

## Checking another save

```bash
npm run inspect:save -- path/to/save.sav --filter Race --sample 2
F1M24_SAMPLE_SAV=path/to/save.sav npm test   # runs the real-save test (skipped otherwise)
```

`inspect:save` prints every table, its columns, row counts and sample rows without importing anything.
Saves are personal data and are never committed (`*.sav` is git-ignored).

## Options considered

| Option | Verdict |
|---|---|
| Independent parser (chosen) | Small, testable, no licence coupling; robust to offsets because it relies on documented formats. |
| Reuse DatabaseEditor code | GPL-3.0 (licence declarations conflict); copying would impose GPL on this project. Use as reference only. |
| Adapter around DatabaseEditor (run it, read its output) | Adds a heavy Electron/web dependency for a step that is ~150 lines. Rejected. |
| Swofty Launcher | Not applicable: it is a mod launcher for **F1 25** (see below). |

## Swofty Launcher inspection

The uploaded `SwoftyLauncherInstaller-1.5.0` contains two compiled executables, inspected with `file` and
`strings` only (never executed):

| File | Type | SHA-256 |
|---|---|---|
| `SwoftyLauncherInstaller.exe` | PE32+ x86-64 Windows GUI | `5b578154df4384a28e67e44e5b52b81268e8a878128ee301ab15267fe05ecfbd` |
| `SwoftyLauncherInstaller` | ELF 64-bit Linux, stripped | `578f58aec657f648c4652998e74dfa6d1786e201a67ac2df15b82273afd0665a` |

Findings from embedded strings: a Rust program using the egui GUI toolkit and HTTP/zlib crates; it
downloads the latest release from `api.github.com/repos/Swofty-Developments/SwoftyLauncher/releases/latest`
(user agent `swofty-launcher/1.4.0`) and installs a mod launcher. Every game reference is to **F1 25**
(e.g. "Installs the latest release for F1 25", "F1 25 is running. Close the game"). There is no reference
to F1 Manager, `.sav` files or SQLite. There is no source code in the upload. **Conclusion:** it is an
installer for a different game's mod launcher and provides nothing for F1 Manager 24 save extraction.
(The prompt calls it "Swifty"; the binary calls itself "Swofty".)

## Security

- The save never reaches the server; only the extracted dataset does (gzip, at most 4 MB compressed and
  64 MB decompressed). The server treats it as untrusted: full Zod and consistency validation, source kind
  forced to `game_save` so a client cannot create or overwrite fixture data.
- Content-based format detection; filename sanitised; decompression cap; SQLite opened in memory with
  sql.js (WebAssembly sandbox, no native code, no filesystem access); no uploaded content is ever executed.
- Uploaded files are not stored; only the SHA-256 (computed in the browser), size and name are recorded.
- Every visitor's data lives in a private workspace (see DATABASE_DESIGN.md); limits per workspace:
  10 careers, 30 imports per day. `DISABLE_WEB_IMPORTS=1` makes a deployment read-only.
