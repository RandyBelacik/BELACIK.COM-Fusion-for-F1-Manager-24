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
| `tests/unpack.test.ts` | zlib header validation, raw SQLite, GVAS + zlib container, multiple databases, unsupported files, decompression cap, truncated databases |
| `tests/f1m24-adapter.test.ts` | Adapter on a **synthetic** save: mapping, round ordering, DNF handling, qualifying stage selection, sprint team inference, Formula filter, schema mismatch reporting, localisation keys |
| `tests/import-pipeline.test.ts` | Real PostgreSQL engine (PGlite in memory): migrations, insert/update/unchanged counts, duplicate detection, rollback on invalid data, unknown references, DB CHECK and FK enforcement, historical affiliation, source deletion and re-import |

## Results (2026-12-17)

- `npm test`: 4 files, 35 tests passed.
- `npm run typecheck`, `npm run lint`: no errors.
- `npm run build`: succeeded (all routes partially prerendered).
- Manual end-to-end check with Playwright (headless Chromium) against `next start` on a real PostgreSQL 16
  server: all pages returned 200 without browser console errors; web upload of the synthetic save
  succeeded and showed the import summary.

## Not yet covered

- Automated browser tests (Playwright test suite) for navigation, sorting and filtering.
- A real F1 Manager 24 save (none available yet).
