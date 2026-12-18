# CLAUDE.md: BELACIK.COM Fusion

Read this first, then `docs/DEVELOPMENT_PROGRESS.md` for the current state.

## What this is

Next.js web app + PostgreSQL database that imports motorsport simulation data (F1 Manager 24 first),
stores it relationally, and shows statistics, standings, comparisons and charts. Also the practical
part of a Slovak secondary-school thesis, so documentation in `docs/` must stay accurate and
academically defensible (implemented vs partial vs planned, real sources only).

## Next.js version warning

This is Next.js 16.5 with **Cache Components** and **partialPrefetching** enabled. APIs differ from older
versions. Read `node_modules/next/dist/docs/` before using an unfamiliar API. Pattern used everywhere:
page = static shell + `<Suspense fallback={<PageSkeleton/>}>` around an async component that calls
`await connection()` before reading the database. Client hooks like `usePathname`/`useSearchParams`
must also sit under a Suspense boundary. Do not add `export const runtime`.

## Commands

```bash
npm run dev | build | start
npm test            # vitest (unit + PGlite integration)
npm run typecheck   # tsc --noEmit
npm run lint
npm run db:generate # after schema changes; commit drizzle/
npm run db:migrate
npm run db:seed-fixture
npm run import:save -- file.sav [--career "Name"]
npm run inspect:save -- file.sav [--filter Races] [--sample 3]
npm run workspace:list
```

Without `DATABASE_URL`, the app and scripts use PGlite in `./.data/pglite` (single process: stop
`next dev` before running scripts against it, or set `PGLITE_DIR`). Tests use `PGLITE_DIR=memory://`.

## Layout

```
src/app/            (site)/ landing, docs, about; (app)/ dashboard, seasons, races, drivers, teams, analysis, paddock/*, compare/*, data/*; api/search
src/components/     layout/, ui/, tables/, charts/ (ECharts, client)
src/services/       server-only data access + view models (UI never queries the DB directly); extended.ts = paddock data
src/lib/analytics/  pure metric functions (single source of truth for definitions)
src/lib/format/     formatting; missing values render as "—"
src/ingestion/      canonical model (Zod), adapters/, persist.ts (one transaction), import-service.ts
src/db/             schema.ts, client.ts (postgres.js or PGlite), migrate.ts
drizzle/            SQL migrations (generated)
scripts/            CLI: migrate, seed fixture, import/inspect save
tests/              vitest suites + helpers (synthetic save builder)
docs/               thesis-grade documentation
```

## Conventions

- TypeScript strict; no `any` unless unavoidable at library boundaries.
- Database: every entity belongs to a `data_sources` row; source ids go in `source_ref`
  (unique per source). Results store the team of that session (historical affiliation). Standings are
  derived, never stored. Add constraints in the schema, then `npm run db:generate`.
- Analytics: define a metric once in `src/lib/analytics`, document it in
  `docs/ANALYTICS_METHODOLOGY.md` and on `/docs/methodology`, and test it. Never treat missing as zero.
- Ingestion: new source = new `DataSourceAdapter` in `src/ingestion/adapters` producing the canonical
  dataset. Report assumptions as `warnings`; fail with `SchemaMismatchError` rather than guessing.
- Real data only: the dev fixture is fictional and must stay labelled (`kind = 'dev_fixture'`, banner,
  FIXTURE badges). Never present invented numbers as real.
- UI: use the tokens in `globals.css` and components in `src/components/ui`. Long browsable lists use
  `tables/DataGrid` (search, filters, column chooser, density, CSV export); global search and shortcuts live
  in `layout/CommandMenu` and read `/api/search` (workspace-scoped `searchIndex()`). Numbers use `.num`
  (tabular figures); mono only for identifiers. Sentence-case labels, short copy; explanations go in `/docs`.
- Versions: `Build 0.1.N`, N = commit count (`scripts/build-number.mjs`), shown in the footer.
- Thesis context and theory chapters: `MATURITNA_PRACA.md` (Slovak). Keep it in sync with what is implemented.
  Every visible control must work; only real routes in `components/layout/nav.ts`.
- Security: never commit `.env*`, saves (`*.sav`, `*.db`), or credentials. Uploaded files and
  browser-extracted datasets are untrusted: never execute them; size/format checks and full validation.

## Git

The repository is public but all rights reserved (`LICENSE`); do not add an open-source licence. Update
`CHANGELOG.md` with each release.

Develop on a feature branch, open a PR. Descriptive commit messages at meaningful milestones.

## Important decisions (see docs/ for reasons)

- Drizzle over Prisma; postgres.js driver with `prepare: false`; PGlite for local/tests.
- Independent save parser (zlib scan + SQLite header) instead of reusing GPL DatabaseEditor code.
- The uploaded "Swifty/Swofty Launcher" is an F1 25 mod launcher installer: irrelevant to F1M24 saves.
- F1M24 mapping (`src/ingestion/adapters/f1m24/mapping.ts`) is verified on one real save (build 1.11.0);
  the findings are in its header and docs/DATA_EXTRACTION.md. Saves are personal data: never commit one;
  use `F1M24_SAMPLE_SAV=path npm test` for the real-save test.
- Extended save data (`adapters/f1m24/extras.ts`, `ingestion/persist-extras.ts`) is replaced, not upserted, on
  every import of a source. Unverified game codes are shown as stored and marked "unverified".
- Visual identity: Fusion is the product, BELACIK.COM the parent brand. Supplied lockups (white text and gradient,
  for dark surfaces only): `public/brand/belacik-com-fusion-light.png` (landing hero headline) and
  `public/brand/belacik-com-light.png` (site footer); README uses the theme pair in `docs/assets/brand/` with the
  `#gh-light-mode-only` / `#gh-dark-mode-only` URL fragments (they follow the GitHub theme setting; `<picture>` with
  `prefers-color-scheme` showed the wrong variant for a light GitHub theme). Never recolour, crop or redraw them, and never place the white lockups on paper. Inside the app the
  brand stays the name in type (`layout/Wordmark`), because the lockup is unreadable at rail size. Dark graphite application
  (`app/(app)/layout.tsx` sets `data-theme="dark"`), light paper site; tokens in `globals.css` (dark values re-declare
  derived variables such as `--section`, `--matrix-base`). Archivo (condensed `.display` for titles and figures) and
  JetBrains Mono only for identifiers. 1 px borders, no gradients/glass/glows/shadows on panels (the brand lockup's own gradient is artwork, not a UI style), one teal accent,
  brand red only for the wordmark dot and the active nav marker. Purple (`.best`, `lib/analytics/best.ts`) only for
  the best value of a comparable set; P1–P3 use medal chips (`podiumChip()`). Icons: lucide, 16 px, stroke 1.75, never decorative.
  Motion only for menus and dialogs; off under reduced motion. Inputs/selects use `.field`. See docs/UI_DESIGN_SYSTEM.md
  and docs/design/ (audit, team reports, critic review).
- Route groups: `app/(site)` = public landing, `/docs/*`, `/about` (own header/footer, static, no DB); `app/(app)` = the
  application with a left rail and breadcrumb top bar (`layout/app-shell.tsx`, no footer). Nav lives only in
  `components/layout/nav.ts` (`APP_NAV`, `DATA_NAV`, `SITE_NAV`): rail, mobile sheet, breadcrumbs and command menu
  derive from it; page titles use the rail's words. Landing screenshots in `public/screens` come from the demo fixture.
- Analysis workspace (`app/analysis`): parameters are defined once in `lib/analytics/parameters.ts` (label, unit,
  provenance measured/calculated, formula); /docs/methodology renders them from there. Never add an estimated or
  predicted parameter; the save has no lap/telemetry data (see docs/research/motorsport-software-analysis.md).
- Colour: team colours go through `teamColor()` (`lib/color.ts`, readable on the dark surface); charts with several
  series use `resolveSeriesColors()` (ΔE check incl. protan/deutan; palette for clashes and compared teammates).
  SERIES_COLORS live in `charts/palette.ts` so server components can import them (importing values from a
  "use client" module yields a reference). ECharts SVG needs literal hex values (`chartTheme`), not `var()`.
- Saves are parsed in the browser (`src/ingestion/browser`, Web Worker); the server only receives the
  canonical dataset (Vercel Hobby: 4.5 MB request limit). Adapter code must stay platform-neutral
  (Uint8Array, no Buffer/node: imports); platform pieces live in `src/ingestion/platform`.
- Multi-user without accounts: every source/import belongs to a workspace (secret link + httpOnly
  cookie, `src/lib/workspace.ts`). Every query in `src/services/data.ts` must be scoped with `scoped()`,
  including lookups by id. `DISABLE_WEB_IMPORTS=1` is the read-only kill switch.
