# Testing

| Command | What it runs |
|---|---|
| `npm test` | Vitest: unit + integration tests in `tests/` |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript) |
| `npm run build` | Production build, including prerender checks |

## Suites

| File | Covers |
|---|---|
| `tests/analytics.test.ts` | Metric definitions (starts, averages excluding DNFs, sprint handling, null handling, half points), standings countback and shared positions, historical team attribution, team stats, progression, head-to-head rules |
| `tests/unpack.test.ts` | Run twice, with `node:zlib` and with the browser's `DecompressionStream`: zlib header validation, raw SQLite, GVAS + zlib container, multiple databases, unsupported files, decompression cap, truncated databases |
| `tests/f1m24-adapter.test.ts` | Adapter on a **synthetic** save that reproduces the traps of the real one (F2/F3 rows, sprint shootout, pre-career history, literal and key names, unpadded dates): mapping, race dates, colours, fastest lap, qualifying stage selection, standings cross-check (pass and fail), browser/server parity, schema mismatch. Plus an optional test on a real save (`F1M24_SAMPLE_SAV`) |
| `tests/extended.test.ts` | Extended-data metrics (median, finance categories, balance series, attribute averages, latest designs), replace semantics on re-import, contract exclusive arc at both layers, unknown references, one per-season career record per team |
| `tests/parameters.test.ts` | Analysis parameters on hand-built facts: round axis, sprint points in round points, cumulative points, championship position and gap to leader, gaps for unclassified finishes, gap to pole and to teammate only from lap times, events, rolling average skipping retirements, qualifying to finish, race distance as a share of the winner's laps; range summary, quartiles, standard deviation; season insights only above their minimum samples |
| `tests/analysis-workspace.test.ts` | Coverage counts and parameters on the database path (PGlite): lap times loaded, cumulative points equal the standings, workspace isolation |
| `tests/search.test.ts` | Global search index: lists only the current workspace's seasons, races, drivers and constructors, with correct links; nothing without a workspace |
| `tests/best.test.ts` | "Best value" rule: direction, ties, missing values never best, no highlight with fewer than two values or all equal |
| `tests/color.test.ts` | Colour checks: readable team colours on the dark surface, OKLab ΔE with protan/deutan simulation (a real clash in the demo is caught), palette switch for clashing teams and for compared teammates, lighter teammate only in crowded charts |
| `tests/import-pipeline.test.ts` | Real PostgreSQL engine (PGlite in memory): migrations, insert/update/unchanged counts, duplicate detection, rollback on invalid data, unknown references, DB CHECK and FK enforcement, historical affiliation, source deletion and re-import, workspace isolation, untrusted browser datasets, per-workspace limits, retention purge |

## Results (2026-12-18, Build 0.1.20)

- `npm test`: 10 files, 95 tests passed, 1 skipped (the real-save test, which needs `F1M24_SAMPLE_SAV`).
  `npm run typecheck`, `npm run lint` and `npm run build` clean.
- Visual check of 0.1.20 (Playwright against `next start`, development fixture): all 24 routes at 1440×900
  (viewport and full page) and four iPhone 13 views captured each design round, no console errors; an
  independent design review scored every round (`docs/design/CRITIC_REVIEW.md`).
- Build 0.1.22: `npm test` 99 passed, 1 skipped (the real-save test, no save in the environment);
  `npm run typecheck`, `npm run lint` and `npm run build` without errors. Browser check against `next start`
  with the development fixture (1440 px and 390 px): landing hero and footer lockups, standings +/− column,
  readout range statistics, teammate finish margin; README rendered on GitHub in light and dark themes.
- With `F1M24_SAMPLE_SAV` pointing at the author's save: 62 of 62 passed in Build 0.1.16. Not re-run for
  0.1.17–0.1.19 (the save was not available in the development environment); these releases do not change ingestion.
- Browser check of 0.1.19 (Playwright script against `next start`, development fixture, 1440 px and 390 px):
  landing, documentation, about and 404 pages; header group menus (open, Escape, outside click, navigation);
  mobile navigation sheet; linked standings (tick and hover); no console errors.
- Browser check of 0.1.18 (Playwright script against `next dev`, development fixture, 1440 px and 390 px):
  overview insights and coverage, insight → workspace links, shared cursor tooltip, arrow/Home keys,
  Shift+wheel zoom and the range summary, CSV export contents, teammates preset, recently viewed in search.
- Browser check (Playwright script against `next start`, two real saves): every page, the global search,
  keyboard shortcuts, column chooser and season results grid worked without console errors; the
  README screenshots come from this run.
- Manual end-to-end check in Chromium (Playwright script, not committed): the real save imported in the
  browser in under 1 s; a second browser saw no data, could not open the first workspace's driver, team,
  race, season or import pages by id, and saw the data after opening the private link.
- `npm run typecheck`, `npm run lint`: no errors.
- `npm run build`: succeeded (all routes partially prerendered).
- Manual end-to-end check with Playwright (headless Chromium) against `next start` on a real PostgreSQL 16
  server: all pages returned 200 without browser console errors; web upload of the synthetic save
  succeeded and showed the import summary.

## Not yet covered

- Automated browser tests in CI (Playwright test suite) for navigation, sorting, filtering and search;
  the browser checks so far are scripted but run by hand.
