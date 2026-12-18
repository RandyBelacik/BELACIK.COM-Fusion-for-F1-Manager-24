<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/fusion-for-f1-manager-24-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/brand/fusion-for-f1-manager-24-light.png">
  <img alt="BELACIK.COM Fusion for F1 Manager 24" src="docs/assets/brand/fusion-for-f1-manager-24-light.png" width="520">
</picture>

<br><br>

**Career analytics for F1 Manager 24.**<br>
Import a save and read your career the way an engineer reads a session: standings, classifications,
comparisons and team operations, every value measured or calculated by a published formula.

<br>

[**Open the app**](https://belacikcom-fusion-for-f1-manager-24-taupe.vercel.app) &nbsp;·&nbsp;
[Documentation](docs/README.md) &nbsp;·&nbsp;
[Methodology](docs/ANALYTICS_METHODOLOGY.md) &nbsp;·&nbsp;
[Thesis (Slovak)](MATURITNA_PRACA.md) &nbsp;·&nbsp;
[Changelog](CHANGELOG.md)

</div>

<br>

![Analysis workspace: parameters on the left, stacked charts for three drivers on one round axis](docs/screenshots/analysis.png)

<sub>Every screenshot uses the built-in demo career, which is fictional. Real saves are personal data and are never published.</sub>

## Why Fusion

F1 Manager 24 stores a complete relational database of your career inside every save, but the game
only shows it a screen at a time. Fusion extracts that database, keeps it in PostgreSQL and turns it
into a working analysis environment: a season you can read like a timing sheet, drivers you can
compare on one cursor, and the team operations the game never charts.

Three rules shape every page:

- **Measured or calculated, never estimated.** Each value is either recorded by the game or derived by
  a documented formula, and labelled as such. Missing values show as "—", never as 0.
- **Checked on every import.** Each driver's points, summed from the imported results, are compared with
  the game's own championship table, so a wrong mapping is reported instead of shown.
- **Private by design.** The save is parsed in your browser. Only the extracted career reaches the
  server, in a workspace that opens with your secret link. No account is needed.

## What you can do

**Championship.** Standings with countback tie-breaks linked to the points chart, a results grid of
every driver in every round, calendar with pole and winner, title-fight arithmetic and season
insights that appear only when their minimum sample is met.

**Analysis.** A workspace for one season: up to six drivers and four of 13 per-round parameters
(gap to pole, gap to teammate, positions gained, championship position and more), stacked on one
shared cursor and zoom, with an event lane, a readout, range statistics (mean, spread, change and
trend), a finishing-position distribution, shareable links and CSV export. Side-by-side comparison of
up to six drivers or constructors.

**Drivers and constructors.** Career totals and per-season records, ratings, contracts, teammate
head-to-head in qualifying and races, points per round.

**Operations.** Contracts and the driver market, team finances rebuilt day by day from the ledger,
car part designs, facility levels and pit-crew performance (median stop, spread, incident rate).

**Working with data.** Global search (Ctrl+K), keyboard navigation, data grids with filters, column
chooser and CSV export, import history with a validation report.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/season-results.png" alt="Season results grid: every driver by round, tinted by outcome"></td>
    <td width="50%"><img src="docs/screenshots/race.png" alt="Race page: podium, race facts, classification and qualifying"></td>
  </tr>
  <tr>
    <td><sub>Season results grid</sub></td>
    <td><sub>Race classification</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/driver.png" alt="Driver page: form, totals and teammate head-to-head"></td>
    <td><img src="docs/screenshots/overview.png" alt="Championship overview: leader, progression, standings and insights"></td>
  </tr>
  <tr>
    <td><sub>Driver profile</sub></td>
    <td><sub>Championship overview</sub></td>
  </tr>
</table>

## How it works

```mermaid
flowchart LR
  A[".sav file"] --> B["Web Worker<br/>GVAS → zlib → SQLite"]
  B --> C["F1 Manager 24 adapter<br/>canonical dataset"]
  C -->|"gzip JSON"| D["Server<br/>Zod schema + consistency checks"]
  D -->|"one transaction"| E[("PostgreSQL<br/>per-workspace data")]
  E --> F["Services + analytics<br/>pure metric functions"]
  F --> G["Pages and charts"]
```

A save is an Unreal Engine GVAS file whose zlib stream holds two SQLite databases. Fusion finds the
current one in the browser, maps the game's tables onto its own canonical model and sends only that
dataset. The server validates everything again and stores it in a single transaction. Standings and
statistics are derived from the stored results on each request, never stored, so they always agree
with the data. Details: [data extraction](docs/DATA_EXTRACTION.md),
[architecture](docs/SYSTEM_ARCHITECTURE.md), [database design](docs/DATABASE_DESIGN.md).

**What a save does not contain.** There are no lap-by-lap times, sector times, telemetry, tyre stints or
gaps in seconds, so Fusion shows none of them. The analysis axis is the championship round.
See [known limitations](docs/KNOWN_LIMITATIONS.md).

## Using it

1. Find your save. On Windows the game keeps them in `%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\`.
2. Open **Data → Import a save** in the [app](https://belacikcom-fusion-for-f1-manager-24-taupe.vercel.app),
   choose the file and press **Import**.
3. Copy your private link from **Data → Workspace and sources** to open the same career on another
   device. Import a newer save under the same career name to update it.

The mapping is verified on game build 1.11.0. Only Formula 1 sessions are imported.

## Development

Next.js 16 · React 19 · TypeScript · PostgreSQL with Drizzle ORM · Zod · sql.js · Apache ECharts ·
Tailwind CSS 4 · Vitest. Reasons for each choice: [technology stack](docs/TECHNOLOGY_STACK.md).

```bash
npm install
npm run db:migrate         # embedded PostgreSQL (PGlite) unless DATABASE_URL is set
npm run db:seed-fixture    # optional: fictional demo career
npm run dev                # http://localhost:3000
```

Configuration, quality checks, deployment and troubleshooting are in the
[development guide](docs/DEVELOPMENT.md). The full documentation index is [docs/README.md](docs/README.md).

## Project

Fusion is the practical part of the Slovak maturitná práca *Databázový a analytický systém pre
spracovanie dát z motoršportu* by Randy Belacik ([thesis text](MATURITNA_PRACA.md)). The AI/ML module
and predictions (thesis chapters 2.6 and 2.7) are designed but not built; when they arrive they will
live in a separate, labelled section and never mix with measured data.

It is a single-author project, so outside pull requests are not accepted. Bug reports and ideas are welcome as
[issues](../../issues/new/choose); never attach a save file, because this repository is public.
Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Licence and credits

Copyright © 2026 Randy Belacik. All rights reserved; see [LICENSE](LICENSE). Third-party packages
keep their own licences.

- [DatabaseEditor](https://github.com/IUrreta/DatabaseEditor) (GPL-3.0) was read for orientation on the
  save format; the format was verified independently and no code from it is used.
- Typefaces: Archivo (Omnibus-Type) and JetBrains Mono, SIL Open Font License.

F1 Manager 24 is a product of Frontier Developments. F1 and related marks are trademarks of Formula One
Licensing B.V. This project is not affiliated with or endorsed by Frontier Developments, Formula 1 or
the FIA.
