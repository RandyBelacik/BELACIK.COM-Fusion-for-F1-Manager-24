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
| `tests/search.test.ts` | Global search index: lists only the current workspace's seasons, races, drivers and constructors, with correct links; nothing without a workspace |
| `tests/import-pipeline.test.ts` | Real PostgreSQL engine (PGlite in memory): migrations, insert/update/unchanged counts, duplicate detection, rollback on invalid data, unknown references, DB CHECK and FK enforcement, historical affiliation, source deletion and re-import, workspace isolation, untrusted browser datasets, per-workspace limits, retention purge |

## Results (2026-12-17, Build 0.1.16)

- `npm test`: 6 files, 61 tests passed, 1 skipped (the real-save test, which needs `F1M24_SAMPLE_SAV`).
- With `F1M24_SAMPLE_SAV` pointing at the author's save: 62 of 62 passed.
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
