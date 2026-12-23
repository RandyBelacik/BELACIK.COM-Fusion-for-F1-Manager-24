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
| `car` | Figures of the car page: the design on each car, places with ties, no mixing of scales, unknown stays unknown; every part value has an explanation and a statement of what it cannot tell |
| `preferences` | Anything in browser storage is tolerated, colours only as HEX, sizes inside limits, chart options follow the settings |
| `import-stages` | The stages shown are those the adapter reports, in order and with its counts; a run that failed claims nothing after it |
| `build-number` | The build number equals the number of changes in the changelog |
| `analysis-workspace`, `context`, `search`, `color` | Analysis data equal the standings, season carried between pages, search and page links limited to the workspace, distinguishable team colours |

## Latest results

23 December 2026, Build 0.1.131, on a production build:

| Check | Result |
|---|---|
| Tests with a real save | 207 of 207 passed in 22 files |
| Typecheck, ESLint, production build | No errors |
| Import in the browser | A file that is no save, cancelling, a lost connection, success and a duplicate each end as described |
| Chart export | 17 charts on 16 pages saved as PNG and looked at, on dark, light and transparent ground |
| Interaction script | Look, accent, chart settings after a reload, full screen, table view, reset, car address, search, print: 16 of 16 |
| axe-core, WCAG 2.0 to 2.2 A and AA | 37 pages at 1440, 820 and 390 px in dark or light: no finding, except one button that the demo notice covers until the page is scrolled |
| Sideways scrolling | None on these pages at the three widths |
| Independent review | 8.6 of 10, target of 9 not met ([scores](archive/design/CRITIC_REVIEW_0.1.131.md)) |

Upgrade from an older database, agreement of points with the game and the printed season report were last checked for Build 0.1.30;
the database and the calculations of results have not changed since.

## Not covered

- Browser tests in CI. The browser checks above are scripted and started by hand.
- Saves of other game builds, and saves made during a session.
- Behaviour under many simultaneous visitors.
