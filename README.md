# BELACIK.COM Fusion

**Database and analytics system for motorsport simulation data, starting with F1 Manager 24.**

[Live app](https://belacikcom-fusion-for-f1-manager-24-taupe.vercel.app) ·
[Documentation](docs/PROJECT_OVERVIEW.md) · [Thesis (Slovak)](MATURITNA_PRACA.md) ·
[Changelog](CHANGELOG.md)

Import an F1 Manager 24 save and get the standings, a season results grid, race classifications,
head-to-heads, driver ratings and contracts, team finances, car development, facilities and pit-stop
statistics. Everything is derived from the data in your file and checked against the game's own
championship table on every import.

- **Private by design.** The save is parsed in your browser; only the extracted career data reaches
  the server, in a workspace that only your secret link opens. No account needed.
- **Honest numbers.** Every value is either stored in the save or calculated by a documented formula.
  Missing values show as "—", never as 0, and nothing is estimated.
- **Built to extend.** A new simulator is a new adapter that produces the same canonical dataset.

This is the practical part of a Slovak **maturitná práca** (secondary-school thesis) by Randy
Belacik: *Databázový a analytický systém pre spracovanie dát z motoršportu*.

![Championship overview: key figures, progression, latest podium, season insights and standings](docs/screenshots/overview.png)

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Using the app](#using-the-app)
- [Running it locally](#running-it-locally)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [Quality checks](#quality-checks)
- [Troubleshooting](#troubleshooting)
- [Limitations](#limitations)
- [Roadmap](#roadmap)
- [Documentation](#documentation)
- [Contributing and security](#contributing-and-security)
- [Licence and credits](#licence-and-credits)

## Features

| Area | What you get |
|---|---|
| Public site | Landing page (`/`), documentation (`/docs`: getting started, privacy, methodology, data reference) and the project page (`/about`), separate from the application |
| Championship: overview | Championship leader and lead, title fight (points still available, drivers who can still win), next race, constructors' leader, winners, won from pole, latest podium and race facts, season insights (each with its sample, opening the analysis workspace), data coverage, form guide, progression chart, both standings |
| Analysis: workspace | A workspace for one season: pick up to six drivers and four parameters (measured or calculated, e.g. gap to pole, gap to teammate, positions gained, championship position), plotted in stacked panels with one shared cursor and zoom, an event lane (wins, poles, retirements), readout and range summary, finishing-position distribution, shareable link and CSV export |
| Championship: seasons, calendar | Seasons table, standings with countback tie-breaks linked to the points chart (tick a row to draw it, hover to pick out its line), a results grid of every driver in every round, calendar with pole, winner and a season timeline |
| Races | Race summary (podium, pole, fastest lap, places gained), classification, sprint, qualifying, practice sessions, pit stops with stage timings |
| Drivers and constructors | Career totals and per-season records, ratings radar, contract, teammate head-to-head, points per round |
| Operations | Contracts and the driver market, team finances (balance over time, income and spending by category), car part designs, facility levels, pit-crew performance (median, spread, incident rate) |
| Analysis: compare | Up to six drivers or constructors side by side for a season or a whole career |
| Data | In-browser import with validation report, import history, careers and the private workspace link |
| Working with data | Global search (Ctrl+K) with recently viewed records, keyboard shortcuts (`?`), sortable and filterable tables with a column chooser, compact rows and CSV export |

Every import recalculates the standings from the race results and compares them with the game's own
standings, so a wrong mapping is caught instead of shown. Missing values are shown as "—", never as 0.
How each metric is defined is in the documentation (`/docs/methodology`, source: [ANALYTICS_METHODOLOGY.md](docs/ANALYTICS_METHODOLOGY.md)); every table and field is listed in [DATA_INVENTORY.md](docs/DATA_INVENTORY.md).

## Screenshots

Screenshots of the current build with the built-in demo career, which is fictional (real saves are
personal data and are not published).

| | |
|---|---|
| ![Landing page with product name, actions and a screenshot](docs/screenshots/landing.png) | ![Analysis workspace: stacked parameters on one cursor](docs/screenshots/analysis.png) |
| Landing page | Analysis workspace |
| ![Season page: standings linked to the points chart](docs/screenshots/season.png) | ![Season results grid: drivers by round, coloured by outcome](docs/screenshots/season-results.png) |
| Season, linked standings | Season results grid |
| ![Driver page: header in the team colour, form, totals and teammate head-to-head](docs/screenshots/driver.png) | ![Race page: podium, race facts, classification and qualifying](docs/screenshots/race.png) |
| Driver | Race |
| ![Drivers list with search, filters, column chooser and CSV export](docs/screenshots/drivers.png) | ![Global search across drivers, races and pages](docs/screenshots/search.png) |
| Drivers list | Search (Ctrl+K) |
| ![Import page: the save is read in the browser](docs/screenshots/import.png) | ![Methodology in the documentation](docs/screenshots/docs.png) |
| Import | Documentation |

## Using the app

1. Find your save. On Windows the game keeps its saves under
   `%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\` (files ending in `.sav`).
2. Open **Data → Import a save**, choose the file and press **Import**. Parsing takes about a second.
3. The app opens your workspace. Copy its private link from **Data → Workspace and sources** to open
   the same data on another device; anyone with the link can see and delete it.
4. Import a newer save of the same career under the same name to update it; an identical file is
   skipped.

Keyboard: Ctrl+K or `/` to search, `?` for all shortcuts, `g` then a letter to jump to a section.

## Running it locally

Requirements: Node.js 22 or newer and npm. PostgreSQL is optional: without `DATABASE_URL` the app
uses an embedded PostgreSQL (PGlite) stored in `./.data/pglite`.

```bash
npm install
npm run db:migrate        # create the tables
npm run dev               # http://localhost:3000
```

Optional:

```bash
npm run db:seed-fixture                         # fictional demo data, clearly labelled in the UI
npm run inspect:save -- path/to/save.sav        # list the tables inside a save
npm run import:save -- path/to/save.sav --career "My career"   # import from the command line
npm run workspace:list                          # private links of local workspaces
```

The embedded database allows one process at a time: stop `npm run dev` before running a script
against it, or point the script at another folder with `PGLITE_DIR`.

### Deploying

The production site runs on Vercel with a Neon PostgreSQL database. `vercel.json` runs the
migrations during the build when `DATABASE_URL` is set. Saves are parsed in the browser because
Vercel functions accept at most 4.5 MB per request.

## Configuration

Copy `.env.example` to `.env.local` and adjust.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | unset (embedded DB) | PostgreSQL connection string; required in production |
| `DATABASE_POOL_MAX` | 5 | Connections per server instance |
| `DISABLE_WEB_IMPORTS` | unset | `1` makes the deployment read-only |
| `WORKSPACE_RETENTION_DAYS` | 90 | Workspaces not opened for this long are deleted |
| `MAX_SOURCES_PER_WORKSPACE` | 10 | Careers per workspace |
| `MAX_IMPORTS_PER_DAY` | 30 | Imports per workspace per day |
| `MAX_IMPORT_BYTES` | 200 MB | File size limit of the command-line import |
| `FUSION_ALLOW_EMBEDDED_DB` | unset | `1` allows the embedded DB in a production build (local testing only) |

## Project structure

```
src/app/            pages and route handlers (overview, seasons, races, drivers, teams, paddock, compare, data, about)
src/components/     layout, tables (data grid, results grid), charts (ECharts), UI primitives
src/services/       server-only data access, every query scoped to the visitor's workspace
src/lib/analytics/  metric definitions (one place, tested)
src/ingestion/      canonical data model (Zod), F1 Manager 24 adapter, browser worker, persistence
src/db/             schema (Drizzle ORM), database client, migrations runner
drizzle/            SQL migrations
scripts/            command-line import, inspection, migrations, build number
tests/              Vitest suites and a synthetic save builder
docs/               technical and thesis documentation
```

Stack: Next.js 16, React 19, TypeScript (strict), Tailwind CSS 4, PostgreSQL with Drizzle ORM,
Zod, sql.js (SQLite in WebAssembly), Apache ECharts, Vitest. Reasons for each choice are in
[docs/TECHNOLOGY_STACK.md](docs/TECHNOLOGY_STACK.md).

## Quality checks

```bash
npm run typecheck
npm run lint
npm test                                    # unit and integration tests on an in-memory PostgreSQL
F1M24_SAMPLE_SAV=path/to/save.sav npm test  # adds the end-to-end test on a real save
npm run build
```

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| "DATABASE_URL is not set" on `npm start` | Production builds refuse the embedded DB. Set `DATABASE_URL`, or `FUSION_ALLOW_EMBEDDED_DB=1` for a local test |
| Script hangs or reports a lock | The embedded DB is open in `npm run dev`. Stop it or use another `PGLITE_DIR` |
| Import fails with "No embedded database matches the expected F1 Manager 24 tables" or "lacks expected columns" | The file is not an F1 Manager 24 career save, or it comes from an untested game build. Open an issue with the game version (do not attach the save) |
| Import report shows "Check FAILED: points differ from the game's championship table" | Some results could not be mapped; the message names an example driver. Please report it with the game version |
| Operations pages say there is no data | The career was imported before the extended data existed. Import the save again |
| Another device shows no data | Workspaces are per browser. Open your private link from **Data → Workspace and sources** |

## Limitations

The save mapping is verified on F1 Manager 24 build 1.11.0. Only Formula 1 sessions are imported
(no F2 or F3 results, no lap-by-lap data). There are no accounts: a workspace is protected only by
its secret link. The full list is in [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

## Roadmap

| Thesis chapter | Status |
|---|---|
| 2.1–2.5 Architecture, data extraction, database, interface, analytics | Done |
| 2.8 Testing and evaluation | Done (95 automated tests, real-save check) |
| 2.6 AI/ML module: patterns in ratings and results, answers to fixed questions computed from the data | Planned |
| 2.7 Predictions and what-if scenarios, with measured accuracy | Planned |
| More simulators as data sources | Planned |

Experimental AI/ML output will live in its own, clearly labelled section and never mix with measured
data. The design is in chapters 2.6 and 2.7 of [MATURITNA_PRACA.md](MATURITNA_PRACA.md).

## Documentation

| Document | Contents |
|---|---|
| [PROJECT_OVERVIEW](docs/PROJECT_OVERVIEW.md) | Goals and mapping to the thesis chapters |
| [SYSTEM_ARCHITECTURE](docs/SYSTEM_ARCHITECTURE.md) | Components, data flow, security boundaries |
| [DATABASE_DESIGN](docs/DATABASE_DESIGN.md) | Tables, constraints, replace semantics |
| [DATA_EXTRACTION](docs/DATA_EXTRACTION.md) | Save format and verified table mapping |
| [ANALYTICS_METHODOLOGY](docs/ANALYTICS_METHODOLOGY.md) | Metric definitions |
| [UI_DESIGN_SYSTEM](docs/UI_DESIGN_SYSTEM.md) | Tokens, components, interaction patterns, accessibility |
| [TESTING](docs/TESTING.md) | Test suites and latest results |
| [RESEARCH_SOURCES](docs/RESEARCH_SOURCES.md) | Sources used |
| [research/motorsport-software-analysis](docs/research/motorsport-software-analysis.md) | Study of professional motorsport and analytics software (ATLAS, RaceWatch, AWS F1 Insights, Grafana and others) and the resulting feature decisions |
| [DEVELOPMENT_PROGRESS](docs/DEVELOPMENT_PROGRESS.md), [CHANGELOG](CHANGELOG.md) | State and history |

## Contributing and security

This is a thesis project with a single author, so pull requests are not accepted. Bug reports and
ideas are welcome as [issues](../../issues/new/choose); please never attach a save file, because
this repository is public. Report vulnerabilities privately as described in
[SECURITY.md](SECURITY.md).

## Licence and credits

Copyright © 2026 Randy Belacik. All rights reserved; see [LICENSE](LICENSE). Third-party packages
keep their own licences.

- The README of [DatabaseEditor](https://github.com/IUrreta/DatabaseEditor) (GPL-3.0) was read
  for orientation on the save format and on which data players look at; the format itself was
  verified independently on a real save, and this project contains no code from it.
- Typefaces: Archivo (Omnibus-Type) and JetBrains Mono, both under the SIL Open Font License.

F1 Manager 24 is a product of Frontier Developments. This project is not affiliated with or
endorsed by Frontier Developments, Formula 1 or the FIA.
