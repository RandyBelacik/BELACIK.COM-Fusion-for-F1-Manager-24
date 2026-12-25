<div align="center">

<img alt="BELACIK.COM Fusion for F1 Manager 24" src="docs/assets/brand/fusion-for-f1-manager-24-light.png#gh-light-mode-only" width="520">
<img alt="BELACIK.COM Fusion for F1 Manager 24" src="docs/assets/brand/fusion-for-f1-manager-24-dark.png#gh-dark-mode-only" width="520">

**Reads an F1 Manager 24 save and turns your career into a database you can explore.**

Opens the save in your browser, checks it against the game's own championship table and keeps every
season, race, contract and car part in PostgreSQL.

![Next.js](docs/assets/badges/next.svg)
![React](docs/assets/badges/react.svg)
![TypeScript](docs/assets/badges/typescript.svg)
![Tailwind CSS](docs/assets/badges/tailwind.svg)<br>
![PostgreSQL](docs/assets/badges/postgresql.svg)
![SQLite](docs/assets/badges/sqlite.svg)
![Apache ECharts](docs/assets/badges/echarts.svg)
![Vercel](docs/assets/badges/vercel.svg)

[**Open the app**](https://belacikcom-fusion-for-f1-manager-24-taupe.vercel.app) ·
[Documentation](docs/README.md) ·
[Methodology](docs/ANALYTICS_METHODOLOGY.md) ·
[Thesis (Slovak)](MATURITNA_PRACA.md) ·
[Changelog](CHANGELOG.md)

![The Core: a career as a reactor of its records, with index, findings, timeline and console](docs/screenshots/core.png)

<sub>Screenshots show the built-in demo career, which is fictional.</sub>

</div>

---

## Features

| Feature | What you get |
|---|---|
| <img src="docs/assets/icons/atom.svg" width="20" align="absmiddle" alt=""> **The Core** | Every record of the career as one living graph in fifty formations. 56 kinds of windows bring the tables and charts of the whole application over it, side by side and linked. The closer the camera, the more is written beside each point, and what is typed lights up before `Enter`. A console and a terminal answer questions such as `most wins 2025` or `who can still win the title`, on every page; a guided show, a replay, a pinboard and export as picture, video or CSV complete it ([how it works](docs/CORE.md)). It grows before your eyes while a save is imported |
| <img src="docs/assets/icons/history.svg" width="20" align="absmiddle" alt=""> **The entire save** | Every page counts the whole career first and one season on request. First wins, ages, streaks and lifetime totals of real drivers include their real results before the save, or only the save if you prefer |
| <img src="docs/assets/icons/trophy.svg" width="20" align="absmiddle" alt=""> **Championship** | Standings after every round, the title fight, a results grid and a printable season report |
| <img src="docs/assets/icons/flag.svg" width="20" align="absmiddle" alt=""> **Race weekends** | Gaps, grid to finish, overtakes, pit stops, weather and safety cars |
| <img src="docs/assets/icons/user-round.svg" width="20" align="absmiddle" alt=""> **Drivers** | Qualifying, sprint qualifying and race pace, teammate comparison, form, ratings and contract |
| <img src="docs/assets/icons/shield.svg" width="20" align="absmiddle" alt=""> **Constructors** | Both cars against the field, and the points gap to the rival split into its parts |
| <img src="docs/assets/icons/activity.svg" width="20" align="absmiddle" alt=""> **Analysis** | Up to five drivers and four measures on one shared cursor, range statistics, CSV export |
| <img src="docs/assets/icons/waypoints.svg" width="20" align="absmiddle" alt=""> **Patterns** | Elo rating, every driver against every other, streaks, what a grid place is worth, form in the rain, and the championship under the points of other eras. A record book with lap records, rivalries, margins and milestones |
| <img src="docs/assets/icons/image-down.svg" width="20" align="absmiddle" alt=""> **Posters and posts** | A driver, constructor, race, season or career as a picture made of its results, in twenty-six designs to share or print, a log of every weekend with your notes, and any table as a post for a forum |
| <img src="docs/assets/icons/calendar-sync.svg" width="20" align="absmiddle" alt=""> **Two seasons** | Title race, table, line-ups and circuits of any two seasons side by side, over the same number of rounds |
| <img src="docs/assets/icons/wrench.svg" width="20" align="absmiddle" alt=""> **Car engineering** | The car part by part: stored values, place in the field, development, and what they mean on a real car |
| <img src="docs/assets/icons/image-down.svg" width="20" align="absmiddle" alt=""> **Your own charts** | Colours, lines, axes and labels of every chart, saved looks, and export as PNG for dark or light pages |
| <img src="docs/assets/icons/coins.svg" width="20" align="absmiddle" alt=""> **Operations** | Driver market, finances, car development, facilities and pit crews |
| <img src="docs/assets/icons/history.svg" width="20" align="absmiddle" alt=""> **Career history** | Keeps the qualifying, practice, pit stops and transactions the game deletes, and compares any two dates or two different saves. A save file opened only to compare it never leaves the browser |
| <img src="docs/assets/icons/table-properties.svg" width="20" align="absmiddle" alt=""> **Data explorer** | Every raw table of a save in your browser, with field meanings, linked records and read-only SQL |
| <img src="docs/assets/icons/calculator.svg" width="20" align="absmiddle" alt=""> **Traceability** | Each figure is stored by the game or calculated with a [published formula](docs/ANALYTICS_METHODOLOGY.md); a missing value is "—", never 0 |
| <img src="docs/assets/icons/lock.svg" width="20" align="absmiddle" alt=""> **Privacy** | No account; the save file stays on your device and only the extracted career is stored |

## Screenshots

| Overview | Analysis workspace |
|---|---|
| ![Overview: a gate for every race in the colour of its winner, and the line of one team across them](docs/screenshots/overview.png) | ![Analysis workspace: three drivers compared over a season on one round axis](docs/screenshots/analysis.png) |

| Race weekend | Data explorer |
|---|---|
| ![Race page: the race on the outline of its circuit, the order beside it, and what decided it](docs/screenshots/race.png) | ![Data explorer: tables by area, records with resolved names and the inspector of one record](docs/screenshots/explorer.png) |

| Car engineering | The Core, Cortex formation |
|---|---|
| ![Car engineering: the car as a drawing with the values of the selected part](docs/screenshots/car.png) | ![The Core: a driver selected, with the records and people around them](docs/screenshots/cortex.png) |

| Entire career of a driver | The Core, Vortex formation |
|---|---|
| ![Driver page: a wheel with a ray for every race and the name in its middle](docs/screenshots/driver.png) | ![The Core: the answer to "most wins", with the wins lit at the tip of the vortex](docs/screenshots/vortex.png) |

| The Core, windows over the picture | The Core, City formation |
|---|---|
| ![The Core: standings, points race, last race and results grid as four windows side by side](docs/screenshots/windows.png) | ![The Core: every constructor a district, every driver a tower with one floor per race](docs/screenshots/city.png) |

| The Core, Globe formation | The Core, Wall formation |
|---|---|
| ![The Core: race weekends as spires at the circuits of the world](docs/screenshots/globe.png) | ![The Core: one driver selected on the wall of rounds and drivers, with the file, notes and charts](docs/screenshots/file.png) |

| All shapes of the Core | The Core, Crown formation |
|---|---|
| ![The fifty shapes, each with what its places mean](docs/screenshots/shapes.png) | ![The Core: points of the season as height, so the line on top leads the championship](docs/screenshots/crown.png) |

| The Core, Galaxy formation | The Core, Bloom formation |
|---|---|
| ![The Core: a spiral arm for every constructor, from the first day at the centre to the last at the rim](docs/screenshots/galaxy.png) | ![The Core: a petal for every driver of every season, as long as the points](docs/screenshots/bloom.png) |

| The Core, Sun formation | The Core, Pyramid formation |
|---|---|
| ![The Core: a ring for every season, divided by the constructors' share of the points](docs/screenshots/sun.png) | ![The Core: a step for every finishing place, with the wins at the top](docs/screenshots/pyramid.png) |

| Poster of a career | Patterns: duels |
|---|---|
| ![The poster studio with the career as a wheel](docs/screenshots/poster.png) | ![Patterns page: every driver against every other](docs/screenshots/patterns.png) |

| Two drivers in the arena | Poster of a driver |
|---|---|
| ![Two drivers against each other at the end of their run: a row for every race, and the border between them](docs/screenshots/arena.png) | ![The poster studio with a driver as a city, a tower for every race](docs/screenshots/poster-driver.png) |


| | |
|---|---|
| **Two seasons side by side**<br>Title race, table, line-ups and circuits of any two seasons. A season that still runs is compared over the same number of rounds. | ![Compare seasons: two seasons with their leaders and what changed](docs/screenshots/seasons.png) |
| **One disc per season**<br>In the Collider formation the seasons stand on one axis. Around a disc runs the year, from its middle outwards the finishing place, so two seasons can be seen against each other. | ![The Core: seasons as discs on one axis](docs/screenshots/collider.png) |
| **Where the points went**<br>A standings table says how far a constructor is behind. Fusion splits the gap into the better car of each race, the other car and sprints, and lists the rounds that made most of it. | ![Constructor page: the points gap to the next constructor in parts, and the rounds that made it](docs/screenshots/gap.png) |

## What it cannot show

Lap and sector times, telemetry and causes of retirements. The save has tables for laps and sectors, but they were
empty in every save examined. The mapping was checked on two careers of game build 1.11.0, and only Formula 1
sessions are imported. See [known limitations](docs/KNOWN_LIMITATIONS.md).

## Use it

1. Find your save. On Windows it is usually in `%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\`.
2. In the app, open **Data → Import a save** and choose the file.
3. Copy the private link from **Data → Workspace and careers**. It opens your workspace on another
   device; anyone who has it can read and delete the workspace.
4. The game deletes qualifying, practice and pit stops when a season ends. Make a separate save after the last race of every season, import all of them and choose *Add to its career*.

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

| Technology | What it does here |
|---|---|
| Next.js, React, TypeScript | Pages, server components and the import endpoint |
| Tailwind CSS | Interface, with its own [design system](docs/UI_DESIGN_SYSTEM.md) |
| PostgreSQL, Drizzle ORM | Relational model, constraints and migrations |
| SQLite (sql.js) | Opens the databases inside the save, in the browser |
| Apache ECharts | Interactive charts |
| WebGL 2 | The Core, drawn without a library |
| Vercel, Neon | Hosting and the production database |

Standings and statistics are calculated from the stored results on every request, so they always agree with the
data. Read more: [architecture](docs/SYSTEM_ARCHITECTURE.md) · [save format](docs/SAVE_FORMAT.md) ·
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
Real results before a career: [F1DB](https://github.com/f1db/f1db) (CC BY 4.0). Circuits: [f1-circuits](https://github.com/bacinger/f1-circuits) (MIT) and [f1-circuits-svg](https://github.com/julesr0y/f1-circuits-svg) (CC BY 4.0); land: Natural Earth.
Icons: [Lucide](https://lucide.dev) (ISC) and [Simple Icons](https://simpleicons.org) (CC0); the logos belong to their owners.

F1 Manager 24 is a product of Frontier Developments. F1 and related marks are trademarks of Formula One
Licensing B.V. This project is not affiliated with or endorsed by Frontier Developments, Formula 1 or
the FIA.

---

<div align="center">

Made by [**Randy Belacik**](https://github.com/RandyBelacik) · practical part of a maturitná práca

</div>
