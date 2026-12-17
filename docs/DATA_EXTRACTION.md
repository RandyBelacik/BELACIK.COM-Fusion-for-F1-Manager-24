# Data extraction (F1 Manager 24)

Status: **partially implemented.** The pipeline, unpacker, validation and persistence work and are tested
with a *synthetic* file. The mapping from F1 Manager 24 tables to the canonical model is an
**unverified hypothesis** until it is run against a real save.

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

## What is not yet known

- The exact table and column names of F1 Manager 24's database (`mapping.ts` lists the assumed names).
- How the game encodes dates (race days, birth dates), fastest laps, and team/track names (some are
  localisation keys such as `[StaffName_Forename_Male_X]`).
- Whether F2/F3 results share tables with F1 (the adapter filters `Formula = 1` if such a column exists).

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

## Verifying with a real save (next step)

```bash
npm run inspect:save -- path/to/save.sav --filter Race --sample 2
npm run import:save -- path/to/save.sav --career "My career"
```

`inspect:save` prints every table, its columns, row counts and sample rows without importing anything.
Use it to correct `mapping.ts`, then add a regression test.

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

- Upload size limit (web: 19 MB under Vercel's request limit; CLI: `MAX_IMPORT_BYTES`, default 200 MB).
- Content-based format detection; filename sanitised; decompression cap; SQLite opened in memory with
  sql.js (WebAssembly sandbox, no native code, no filesystem access); no uploaded content is ever executed.
- Uploaded files are not stored; only the SHA-256, size and name are recorded.
- In production, web imports are disabled unless `ALLOW_WEB_IMPORTS=1` (no authentication yet).
