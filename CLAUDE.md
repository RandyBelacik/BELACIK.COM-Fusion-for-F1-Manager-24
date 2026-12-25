# CLAUDE.md: BELACIK.COM Fusion

Read this first, then `docs/PROJECT_OVERVIEW.md` for the current state and `docs/README.md` for the index.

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
npm run db:generate # after schema changes; commit drizzle/ (keep the lock_timeout line in 0004)
npm run docs:metrics     # after changes to analytics definitions or parameters
npm run docs:dictionary  # after changes to the field registry or lineage
npm run docs:screens -- <url> <workspace id>  # captures, from the demo career only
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
src/app/            (site)/ landing, docs, about; (app)/ core (championship) (analysis) drivers teams car paddock/* data/* settings; (report)/ printable report; api/search
src/components/     layout/, ui/, tables/, charts/, car/, core/, appearance/, driver/ team/ race/ (one view per tab), explorer/, data/, report/
src/services/       server-only data access + view models (UI never queries the DB directly); tracks.ts applies the circuits a visitor has named
src/lib/tracks.ts   circuits by their name (game and mods): outline, place, race, country; an unknown one is a ring, never a guess
src/lib/share/      cards of a career in a link or a PNG: packed, read strictly, compared (page `app/(share)/share`; no request may carry a card)
src/lib/analytics/  pure metric functions (single source of truth for definitions)
src/lib/reference/  real results before the career (F1DB, CC BY 4.0; written by scripts/build-reference.mjs), matched in lib/analytics/real.ts
src/lib/core/       the Core: graph model, build (rows to graph), layout, shapes, screens/ (what windows show), windows (their places), shell (terminal), pick, place (page to window), findings, notes, show, commands, console
src/lib/format/     formatting; missing values render as "—"
src/ingestion/      canonical model (Zod), adapters/, career.ts (identity, snapshots), persist*.ts, import-service.ts,
                    registry/ (field meanings, lineage, coverage), raw/ (profile, explorer), browser/ (workers, IndexedDB)
src/db/             schema.ts, client.ts (postgres.js or PGlite), migrate.ts
drizzle/            SQL migrations (generated)
scripts/            CLI: migrate, seed demo, import/inspect save, generate docs, take captures
tests/              vitest suites + helpers (synthetic save builder)
docs/               thesis-grade documentation
```

## Conventions

- TypeScript strict; no `any` unless unavoidable at library boundaries.
- Database: every entity belongs to a `data_sources` row; source ids go in `source_ref`
  (unique per source). Results store the team of that session (historical affiliation). Standings are
  derived, never stored. Add constraints in the schema, then `npm run db:generate`.
- Analytics: a metric is a tested function in `src/lib/analytics` plus an entry in `definitions.ts` (or `parameters.ts`),
  which renders `/docs/methodology` and `docs/ANALYTICS_METHODOLOGY.md` (`npm run docs:metrics`). Never treat missing as zero;
  a count over races without the data is unknown. State the sample; below the minimum show why there is no figure.
- Ingestion: new source = new `DataSourceAdapter` in `src/ingestion/adapters` producing the canonical
  dataset. Report assumptions as `warnings`; fail with `SchemaMismatchError` rather than guessing. Every raw field read
  needs a registry entry and a lineage entry (tests fail otherwise). Bump `F1M24_ADAPTER_VERSION` when more is read, so that
  the same file is accepted again.
- History: the import page replaces a stored career by default; adding to a career (`merge`, the default of the CLI) and keeping apart are choices
  (`IMPORT_MODES` in `career.ts`). When adding, an import never deletes what a save merely lacks and an older save only fills gaps. Careers are
  matched by id and by their races, never by name: careers from one shared base save carry the same id (`docs/SNAPSHOTS.md`).
- Before the career: history lives in `past_*` tables (`adapters/f1m24/before.ts`, `services/before.ts`, `/before`), is never joined to a figure of the
  career, and everything that shows it carries `.past-only` (one switch, `BEFORE_KEY` in `lib/appearance.ts`; family `before` in the Core).
- A life is longer than a save: **firsts, ages, milestones, streaks over whole lives and lifetime totals** count what a real driver or constructor did before the career (`lib/analytics/earlier.ts`, `real.ts`,
  `lib/core/earlier.ts`), always labelled, with a plus for a lower limit. Figures of the career itself never do. The owner's example: a first win must not be the first one in the save. The switch is the cookie
  `fusion_history` (`lib/reference/load.ts`); in "save data only" nothing real may show.
- **The entire save first** (asked for by the owner): pages and windows about the career count every season unless one is chosen; what describes the running of a season starts with the newest (`usualOf` in
  `lib/context.ts`, `reach()` in `lib/core/screens/base.ts`). A season is a filter that can be let go. Fusion is for viewing a save, not for managing a team.
- Real data only: the dev fixture is fictional and must stay labelled (`kind = 'dev_fixture'`, banner,
  "Demo" badges). Never present invented numbers as real.
- UI: use the tokens in `globals.css` and components in `src/components/ui`. Long browsable lists use
  `tables/DataGrid` (search, filters, column chooser, density, CSV export); global search and shortcuts live
  in `layout/CommandMenu` and read `/api/search` (workspace-scoped `searchIndex()`). Numbers use `.num`
  (tabular figures); mono only for identifiers. Sentence-case labels, short copy; explanations go in `/docs`.
- Release names in `CHANGELOG.md` are plain and professional noun phrases (the owner's wish): they and every entry are shown on `/about`. Versions: `Build 0.1.N`, N = number of changelog entries (`scripts/build-number.mjs`), shown in the footer. One entry per
  change, and the newest `CHANGELOG.md` heading names the resulting build (a test compares them).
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
- F1M24 mapping (`src/ingestion/adapters/f1m24/mapping.ts`) is verified on two careers (build 1.11.0);
  the findings are in docs/SAVE_FORMAT.md and the registry. Saves are personal data: never commit one;
  use `F1M24_SAMPLE_SAV=path npm test` for the real-save test.
- Extended save data (`adapters/f1m24/extras.ts`, `ingestion/persist-extras.ts`): present state is replaced by the newest
  state only, race detail and dated records are kept. Unverified game codes are shown as stored and marked.
- Raw rows never leave the browser: the explorer works in a Web Worker, copies stay in IndexedDB on request. The uploaded
  file profile holds no text, and only counts for the `Player*` tables. Never read or print player names, logos or mail.
- Visual identity: Fusion is the product, BELACIK.COM the parent brand. Supplied lockups (white text and gradient,
  for dark surfaces only): `public/brand/belacik-com-fusion-light.png` (landing hero headline) and
  `public/brand/belacik-com-light.png` (site footer); README uses the theme pair in `docs/assets/brand/` with the
  `#gh-light-mode-only` / `#gh-dark-mode-only` URL fragments (they follow the GitHub theme setting; `<picture>` with
  `prefers-color-scheme` showed the wrong variant for a light GitHub theme). Never recolour, crop or redraw them, and never place the white lockups on paper. Inside the app the
  brand stays the name in type (`layout/Wordmark`), because the lockup is unreadable at rail size.
- Look ("a reactor in a dark room", asked for by the owner): violet-black application and public site, plasma pink accent, orange-red for
  loss; light look = the same bleached to bone and black (`data-look` on `<html>`, set before the first paint, `lib/appearance.ts`). Tokens in
  `globals.css` (dark values re-declare derived variables such as `--section`, `--matrix-base`); the same hex values stand in
  `charts/theme.ts` and `core/marks.ts`, and `tests/look.test.ts` checks both and the contrast. Square corners, no boxes around sections: hairlines,
  room and large type; light belongs to data: glow in the drawing of the Core, on stages, in posters and around chosen chart lines in the dark look; dark glass only for windows and side panels of the Core;
  gradients only as ground that leads a picture into the page. Chosen items are plates in the accent (`plate`).
- Stages (`components/stage`, asked for by the owner: "push the looks to the limits"): every page opens with a picture painted from its own data (`<Stage art={<XLight/>}>`, one `<name>-light.tsx` each). Every mark is a
  stored or calculated value, `reads` says how it is read, `label` describes it, everything in it is also on the page as text; ink on paper in the light look (`p.ink.paper`), last frame under reduced motion, recomposed
  for a phone (`p.narrow`), nothing drawn without data. Read `stage/light.ts` first. The landing page is one film on the Core (`site/reel`).
  Patterns and records is the exception (rebuilt from zero at the owner's wish because its picture lagged): `patterns/rating-chart.tsx` is a still SVG, uncovered by two boxes that move against each other; nothing on it may paint by itself.
  Archivo wide and heavy (`.display`) for names and titles, JetBrains Mono for figures (`.num`), column headers, panel titles, tabs and
  identifiers. The lockup's heavy italic (`.brand-cut`) and the magenta belong to the wordmark. Purple (`.best`, `lib/analytics/best.ts`) only for
  the best value of a comparable set; P1–P3 use medal chips (`podiumChip()`). Icons: lucide, 16 px, stroke 1.75, never decorative.
  Motion confirms a change, except the slow turn of the Core; off under reduced motion or by setting. Inputs/selects use `.field`. See
  docs/UI_DESIGN_SYSTEM.md and docs/archive/ (audits and studies of earlier builds).
- The Core (`app/(app)/core`, `components/core`, `lib/core`, `services/core.ts`, docs/CORE.md): the start of the application. Every point is a stored
  record; position has a written meaning per formation; a finding states its rule and records; the console refuses what it cannot
  read and says how it read a line. No language model. `lib/core/build.ts` is the only definition
  of nodes and record sets (server and import page share it). Everything that can be chosen must be easy to let go.
  A window is a `ScreenDef` in `lib/core/screens` (pure: graph in, blocks out; numbers from `lib/analytics`), named by one line that `readScreen` and `sayScreen`
  turn back and forth; `tests/core-windows.test.ts` builds each one. What stands beside a point at each distance is `lib/core/captions.ts`; what a line being typed means is `sense.ts`
  (shown through `components/core/seek.ts`). A new page about the career gets a line in `lib/core/place.ts` (a test asks for it) and in `SEASON_PAGES` of `lib/context.ts` when it follows the season. Everyday questions are rules in `meant.ts` (tried last, always said). The canvas is never the only way to something (index, files and console as text). Shapes are placed on demand (`onDemand` in `layout.ts`; seven of them in `figures.ts`, eight in `logic.ts`, eight in `halls.ts`, ten in `ways.ts`, the last three filled by `fill.ts`; 50 in all): never read `positions` of all of them in a loop at start. A new shape also needs a sign (`core/shape-signs.tsx`) and a look at `GAIN`, `HOME` and `ROLL` in `core/gl.ts`. Light, lens and pace live in `lib/core/film.ts`, the length of a scene in `secondsOf` (reading time), other drawings of a chart in `lib/core/drawn.ts` (offered only where the numbers allow it).
- Computer first (asked for by the owner): judge looks and speed at 1920 by 1080 and 2560 by 1440 before a phone. Sizes in rem, never px, except hairlines and light: `html` grows on large windows, canvas and charts ask `lib/text-scale.ts`.
  A new folder of pages gets a `template.tsx` that hands on the one above it (movement from page to page).
- One look for pages and Core: `components/core/deck.tsx` (console and windows on every page) and `backdrop.tsx` (the Core behind it) are loaded after the page by `app-shell`; settings `rail` and `behind` in `lib/appearance.ts`.
  `/patterns` and `/compare/seasons` are windows laid out as pages (`core/sheet.tsx`), so a figure is written once, in `lib/core/screens/patterns.ts` or `seasons.ts` with functions of `lib/analytics/patterns.ts` and `seasons.ts`.
  The Elo rating is a model and is labelled so; points of another era compare scales, never "who would have won". Two seasons are compared over the rounds both have run unless asked otherwise.
- Idle mode and pulse (`lib/core/thoughts.ts`, `core/use-thoughts.ts`, `lib/heart.ts`, `lib/seal.ts`): the Core is the "brain and heart" of the site (the owner's words), but it must not feel overwhelming or forced: what happens by itself is
  rare, small, made of stored records, and ends with the first movement. Shapes are placed in a worker (`lib/core/lay-out.ts`); a worker file never imports a module that creates that worker (the build hangs).
- A scene of the show lights, counts and sounds nothing before `ARRIVES` (`lib/core/score.ts`): by then the shape has come together and the camera stands. The constructors of a season are a picture of their own
  (`lib/core/field.ts`, `core/field-draw.ts`), because light added up over the bands of a shape was unreadable (the owner's words). The rail never opens by itself.
- Two against each other are a `Run` (`lib/core/run.ts`): the arena over the Core (`core/arena*`), the duel on it, the front of *Compare* and the posters read the same steps. The race film (`stage/*`, `lib/analytics/race-run.ts`)
  runs cars at their average pace, along the outline in driving direction (`scripts/build-geo.mjs`), and says so.
- Posters: data in `lib/core/poster.ts` (`DESIGNS`, `readsOf`), drawing in `core/poster-designs.ts` and `poster-wheel.ts` with `poster-kit.ts`, the studio in `core/poster.tsx`. A new design needs an entry in `DESIGNS`, a case in
  `poster-draw.ts` and a sentence in `readsOf` (designs since 0.1.446 stand in `poster-more.ts`, `poster-new.ts`, `poster-grand.ts` and `poster-trackside.ts`; styles of the shared card in `share-styles.ts`); `tests/poster.test.ts` draws all of them in every size.
- Following (`lib/follow.ts`, `layout/follow.tsx`, `lib/core/news.ts`): kept in the browser, matched by name; the star in tables is one rule of style (`FollowMarks`). A class name begins rules in one style sheet only (`tests/css-names.test.ts`).
- Two saves (`lib/core/versus.ts`, `screens/versus.ts`, `/compare/saves`): matched by name and date, never by id; a race is the same when the finishing order is. A file opened to compare
  stays in the browser: no request may carry it.
- Sprint qualifying: the save has stages only, so the place is that of the last stage taken part in (`orderFromStages(stages, "sprint")`). Never mix it with qualifying (`stagesOf`), and
  the grid of a sprint is not stored.
- Route groups: `app/(site)` = public landing, `/docs/*`, `/about` (own header/footer, static, no DB); `app/(app)` = the
  application with a left rail and breadcrumb top bar (`layout/app-shell.tsx`, no footer). Nav lives only in
  `components/layout/nav.ts` (`APP_NAV`, `DATA_NAV`, `SITE_NAV`): rail, mobile sheet, breadcrumbs and command menu
  derive from it; page titles use the rail's words. Captures live in `src/app/(site)/screens` (static imports, so their address changes with their
  content) and `docs/screenshots`; both come from the demo career.
- Analysis workspace (`app/analysis`): parameters are defined once in `lib/analytics/parameters.ts` (label, unit,
  provenance measured/calculated, formula); /docs/methodology renders them from there. Never add an estimated or
  predicted parameter; no lap or telemetry data was found in any save (see docs/archive/research/motorsport-software-analysis.md).
- Colour: team colours go through `teamColor()` (`lib/color.ts`, readable on the dark surface); charts with several
  series use `resolveSeriesColors()` (ΔE check incl. protan/deutan; the later of two clashing lines takes a palette colour).
  SERIES_COLORS live in `charts/palette.ts` so server components can import them (importing values from a
  "use client" module yields a reference). ECharts SVG needs literal hex values (`charts/theme.ts`), not `var()`.
- Charts: a drawn chart is a `ChartFrame` with `build(env)`; use `baseOption`/`axisStyle`/`lineSeries` (`charts/style.ts`) so that the
  settings of the user apply and the PNG is the same drawing. A chart made of rows gets `chart="id"` on its `Panel` (`charts/panel-tools`).
  Settings live in localStorage (`lib/chart-prefs.ts`, parsed strictly). ECharts, export and settings are loaded on demand: never import `engine`,
  `export` or `look-panel` statically from a page.
- Car page (`app/(app)/car`, `components/car`, `lib/analytics/car.ts`, `lib/car-knowledge.ts`): label the origin of every statement (`car/tags`), never
  sum part values, never convert them to physical units, never rank a value whose direction is unknown.
- Import stages (`ingestion/browser/stages.ts`) show only what the worker reported; no percentages.
- Saves are parsed in the browser (`src/ingestion/browser`, Web Worker); the server only receives the
  canonical dataset (Vercel Hobby: 4.5 MB request limit). Adapter code must stay platform-neutral
  (Uint8Array, no Buffer/node: imports); platform pieces live in `src/ingestion/platform`.
- Reading: loaders in `services/data.ts` and `extended.ts` are cached per request (React `cache`), so never sort or change what they return in place. `careerText` (`services/core.ts`) keeps the graph of a career until its
  next import; what else changes a career must be part of its key. The wordmark font (`app/fonts`) holds the letters of "BELACIK.COM Fusion" only.
- Multi-user without accounts: every source/import belongs to a workspace (secret link + httpOnly
  cookie, `src/lib/workspace.ts`). Every query in `src/services/data.ts` must be scoped with `scoped()`,
  including lookups by id. `DISABLE_WEB_IMPORTS=1` is the read-only kill switch.
