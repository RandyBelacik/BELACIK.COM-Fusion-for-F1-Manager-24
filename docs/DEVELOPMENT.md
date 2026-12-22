# Development guide

How to run, configure, check and deploy BELACIK.COM Fusion. Architecture and design decisions are in
[SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md).

## Requirements

Node.js 22 or newer and npm. PostgreSQL is optional: without `DATABASE_URL` the app uses an embedded
PostgreSQL (PGlite) stored in `./.data/pglite`.

## Running locally

```bash
npm install
npm run db:migrate        # create the tables
npm run dev               # http://localhost:3000
```

Optional:

```bash
npm run db:seed-fixture                         # fictional demo career, labelled in the app
npm run inspect:save -- path/to/save.sav        # list the tables inside a save
npm run import:save -- path/to/save.sav --career "My career"   # import from the command line
npm run workspace:list                          # private links of local workspaces
```

The embedded database allows one process at a time: stop `npm run dev` before running a script against
it, or point the script at another folder with `PGLITE_DIR`.

## Configuration

Copy `.env.example` to `.env.local` and adjust.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | unset (embedded DB) | PostgreSQL connection string; required in production |
| `DATABASE_POOL_MAX` | 5 | Connections per server instance |
| `DISABLE_WEB_IMPORTS` | unset | `1` stops imports and the demo; visitors can still delete their data |
| `WORKSPACE_RETENTION_DAYS` | 90 | Workspaces not opened for this long are deleted |
| `MAX_SOURCES_PER_WORKSPACE` | 10 | Careers per workspace |
| `MAX_IMPORTS_PER_DAY` | 30 | Imports per workspace per day |
| `MAX_IMPORT_BYTES` | 200 MB | File size limit of the command-line import |
| `NEXT_PUBLIC_SITE_URL` | production URL on Vercel | Public address used in the sitemap and link previews |
| `FUSION_ALLOW_EMBEDDED_DB` | unset | `1` allows the embedded DB in a production build (local testing only) |

## Quality checks

```bash
npm run typecheck
npm run lint
npm test                                    # unit and integration tests on an in-memory PostgreSQL
F1M24_SAMPLE_SAV=path/to/save.sav npm test  # adds the end-to-end test on a real save
npm run build
```

Test suites and the latest results are listed in [TESTING.md](TESTING.md). Saves are personal data:
never commit one, and never attach one to an issue.

## Generated files

| Command | Writes | When |
|---|---|---|
| `npm run db:generate` | `drizzle/` | After a change of `src/db/schema.ts` |
| `npm run docs:metrics` | Metric tables in `ANALYTICS_METHODOLOGY.md` | After a change of `definitions.ts` or `parameters.ts` |
| `npm run docs:dictionary` | `DATA_DICTIONARY.md` | After a change in `src/ingestion/registry` |
| `npm run docs:screens -- <address> <workspace id>` | Site captures, README screenshots, link preview image | After a visible change; only with the demo career |

The first three are guarded by tests or the migration check, so a forgotten run is noticed.

## Deploying

The production site runs on Vercel with a Neon PostgreSQL database. `vercel.json` runs the migrations
during the build when `DATABASE_URL` is set. Saves are parsed in the browser because Vercel functions
accept at most 4.5 MB per request. The footer shows `Build 0.1.N`, where N is the number of changes
listed in `CHANGELOG.md` (`scripts/build-number.mjs`). Work that reaches `main` without an entry keeps the number.

Preview deployments should have their own database (a Neon branch): with the production `DATABASE_URL` a preview
build would migrate the production database.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| "DATABASE_URL is not set" on `npm start` | Production builds refuse the embedded DB. Set `DATABASE_URL`, or `FUSION_ALLOW_EMBEDDED_DB=1` for a local test |
| Script hangs or reports a lock | The embedded DB is open in `npm run dev`. Stop it or use another `PGLITE_DIR` |
| Import fails with "No embedded database matches the expected F1 Manager 24 tables" or "lacks expected columns" | The file is not an F1 Manager 24 career save, or it comes from an untested game build. Open an issue with the game version (do not attach the save) |
| Import report shows a failed points check | Some results could not be mapped; the message names an example driver. Please report it with the game version |
| A page says "import the save again" | The career was imported by an older build that did not read these fields. The same file is accepted again |
| A past season has no qualifying | The game deletes it when the season ends. Import a save from that season; it fills the gap |
| Another device shows no data | Workspaces are per browser. Open your private link from **Data → Workspace and careers** |

## Conventions

The working rules for code, data, analytics and UI (workspace scoping, "missing is never zero",
measured versus calculated values, design tokens) are in [`CLAUDE.md`](../CLAUDE.md) at the repository
root and in [UI_DESIGN_SYSTEM.md](UI_DESIGN_SYSTEM.md).
