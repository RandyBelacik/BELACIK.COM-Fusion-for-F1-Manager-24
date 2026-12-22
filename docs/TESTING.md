# Testing

| Command | What it runs |
|---|---|
| `npm test` | Vitest: unit and integration tests in `tests/` |
| `F1M24_SAMPLE_SAV=file.sav npm test` | The same plus the test on a real save |
| `npm run typecheck`, `npm run lint` | TypeScript (strict), ESLint |
| `npm run build` | Production build with prerendering |

CI runs all of them except the real-save test on every push to `main` and every pull request. Integration tests use
PGlite in memory, which is PostgreSQL itself, so constraints and migrations are really exercised.

## Suites

| File | Guards |
|---|---|
| `unpack`, `save-header` | Container: zlib headers, several databases in one stream, size limits, truncated files; career id, dates and game build from the header |
| `f1m24-adapter` | Mapping on a **synthetic** save with the traps of the real one (F2 and F3 rows, sprint shootout, history before the career, coded names), check against the championship table, same result in browser and Node, schema mismatch |
| `import-pipeline` | Counts, duplicates, rollback, database constraints, team of the day, separate workspaces, untrusted browser data, limits, retention |
| `untrusted-upload` | Small files that expand to millions of values, lists that are too long, broken metadata, no values in logs, deletion of import records and profiles with a career |
| `career-import` | Identity: same name but different career, renamed career, adoption of older imports, timelines. History: last season's detail survives, an older save only fills gaps, snapshots above the limit, two uploads at once |
| `extended` | Present state is replaced and not doubled, contract holder, season records, clean pit stops |
| `registry` | Every field the adapter reads is described, every named column and page exists, the data dictionary is current |
| `raw-explorer` | Profiles hold no text, paging, filters, search by readable name, names checked before SQL, read-only SQL, comparison of two states |
| `analytics`, `metrics`, `parameters`, `best`, `definitions` | Every metric on hand-built results: retirements, non-starts, sprints, ties, missing data, small samples; the documented definitions match the code |
| `build-number` | The build number equals the number of changes in the changelog |
| `analysis-workspace`, `context`, `search`, `color` | Analysis data equal the standings, season carried between pages, search and page links limited to the workspace, distinguishable team colours |

## Latest results

22 December 2026, Build 0.1.30; the tests were run again for Build 0.1.98:

| Check | Result |
|---|---|
| Tests with a real save | 191 of 191 passed in 19 files |
| Typecheck, ESLint, production build | No errors |
| Upgrade from Build 0.1.28 on PostgreSQL 16 | Results, points and qualifying of an existing career unchanged; a real save then imported into the same workspace |
| Import of two real careers | Points agree with the game's championship table |
| Links followed from the overview | 144 pages, no error and none slow |
| axe-core, 1440 px and 390 px | No finding on the pages checked |
| Text contrast | At least 4.5:1 on the pages measured |
| Season report | Two pages on A4 for both seasons printed |

## Not covered

- Browser tests in CI. The browser checks above are scripted and started by hand.
- Saves of other game builds, and saves made during a session.
- Behaviour under many simultaneous visitors.
