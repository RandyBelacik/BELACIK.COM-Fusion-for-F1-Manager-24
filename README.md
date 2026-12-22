<div align="center">

<img alt="BELACIK.COM Fusion for F1 Manager 24" src="docs/assets/brand/fusion-for-f1-manager-24-light.png#gh-light-mode-only" width="520">
<img alt="BELACIK.COM Fusion for F1 Manager 24" src="docs/assets/brand/fusion-for-f1-manager-24-dark.png#gh-dark-mode-only" width="520">

**Reads an F1 Manager 24 save and turns your career into a database you can explore.**

[**Open the app**](https://belacikcom-fusion-for-f1-manager-24-taupe.vercel.app) ·
[Documentation](docs/README.md) ·
[Methodology](docs/ANALYTICS_METHODOLOGY.md) ·
[Thesis (Slovak)](MATURITNA_PRACA.md) ·
[Changelog](CHANGELOG.md)

</div>

![Analysis workspace: three drivers compared over a season on one round axis](docs/screenshots/analysis.png)

<sub>Screenshots show the built-in demo career, which is fictional.</sub>

F1 Manager 24 keeps a career in SQLite databases compressed inside the save file. Fusion opens the file
in your browser, maps those tables onto its own model, checks the result against the game's championship
table and stores the career in PostgreSQL.

## What it does

- **Follows a championship:** standings, the title fight, a results grid, race pages with gaps, grid to finish,
  pit stops and weather, and a printable season report.
- **Explains a driver or a car:** qualifying and race pace, teammate comparison, form, ratings, contract,
  reliability, results by circuit type.
- **Analyses:** up to five drivers and four measures on one shared cursor, with range statistics and CSV export.
- **Shows the team behind it:** the driver market, finances, car parts, facilities and pit crews.

**It keeps the history the game deletes.** When a season ends, the game removes its qualifying, practice, pit stop
stages and transactions. Fusion keeps the state of every save you import and compares any two dates.

**It opens the raw data.** The Data explorer reads every table of a save in your browser, with the known meaning of
each field, linked records, filters and read-only SQL. A coverage page shows how far each field is understood and used.

**It says where a value comes from.** Each figure is either stored by the game or calculated with a
[published formula](docs/ANALYTICS_METHODOLOGY.md). A missing value is "—", never 0.

| | |
|---|---|
| ![Constructor page: the points gap to the next constructor in parts, and the rounds that made it](docs/screenshots/gap.png) | A standings table says how far a constructor is behind. Fusion splits the gap into the better car of each race, the other car and sprints, and lists the rounds that made most of it. |
| ![Data explorer: tables by area, records with resolved names and the inspector of one record](docs/screenshots/explorer.png) | ![Race page: classification with gaps, places gained and overtakes](docs/screenshots/race.png) |

## What it cannot show

Lap and sector times, telemetry and causes of retirements. The save has tables for laps and sectors, but they were
empty in every save examined. The mapping was checked on two careers of game build 1.11.0, and only Formula 1
sessions are imported. See [known limitations](docs/KNOWN_LIMITATIONS.md).

## Use it

1. Find your save. On Windows it is usually in `%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\`.
2. In the app, open **Data → Import a save** and choose the file.
3. Copy the private link from **Data → Workspace and careers**. It opens your workspace on another
   device; anyone who has it can read and delete the workspace.
4. Import a save of every season, or better every few races: older saves fill the gaps, newer ones never erase them.

The file itself is not uploaded, only the career extracted from it.
[What is stored and where](SECURITY.md#what-is-stored-and-where)

## How it works

```mermaid
flowchart LR
  A[".sav"] --> B["Browser<br/>unpack, map, check"]
  A --> X["Browser<br/>Data explorer"]
  B -->|"extracted career"| C["Server<br/>validate, match the career"]
  C -->|"one transaction"| D[("PostgreSQL<br/>results and dated states")]
  D --> E["Metrics and pages"]
```

Next.js, React, TypeScript, PostgreSQL with Drizzle, sql.js and Apache ECharts. Standings and statistics are
calculated from the stored results on every request, so they always agree with the data. Read more:
[architecture](docs/SYSTEM_ARCHITECTURE.md) · [save format](docs/SAVE_FORMAT.md) ·
[data dictionary](docs/DATA_DICTIONARY.md) · [career history](docs/SNAPSHOTS.md) ·
[database](docs/DATABASE_DESIGN.md)

## Run it locally

Node.js 22 or newer. Without `DATABASE_URL`, an embedded PostgreSQL is used.

```bash
npm install
npm run db:migrate
npm run db:seed-fixture    # optional: fictional demo career
npm run dev                # http://localhost:3000
```

Checks, configuration and deployment are in the [development guide](docs/DEVELOPMENT.md).

## Project

Fusion is the practical part of Randy Belacik's maturitná práca, *Databázový a analytický systém pre
spracovanie dát z motoršportu*. The machine-learning module and predictions (chapters 2.6 and 2.7) are
planned, not built.

This is a single-author project, so outside pull requests are not accepted. Report problems as
[issues](../../issues/new/choose). Never attach a save: this repository is public. Report
vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Licence and credits

Copyright © 2026 Randy Belacik. All rights reserved; see [LICENSE](LICENSE). Third-party packages keep
their own licences.

[DatabaseEditor](https://github.com/IUrreta/DatabaseEditor) (GPL-3.0) was read for orientation on the
save format; no code from it is used. Typefaces: Archivo and JetBrains Mono, SIL Open Font License.

F1 Manager 24 is a product of Frontier Developments. F1 and related marks are trademarks of Formula One
Licensing B.V. This project is not affiliated with or endorsed by Frontier Developments, Formula 1 or
the FIA.
