# Research sources

Only sources that were actually consulted are listed, with what was taken from each. "Read" means the
page or file content was retrieved; "Found" means it appeared in search results but was not read.
Dates are when they were consulted (2026-12-17).

## Professional motorsport and analytics software (2026-12-18)

Read for the analysis workspace release; every source, what was verified and what was only a vendor
claim is listed in [archive/research/motorsport-software-analysis.md](archive/research/motorsport-software-analysis.md):
Catapult RaceWatch and Motorsports, ATLAS documentation (McLaren Applied / Motion Applied), Wintax
(Marelli manual and reseller page), F1 Insights powered by AWS, AWS Kinesis/Redshift/Athena/SageMaker/S3/Lambda
product pages, the Udemy course "F1 Data Analysis: Insights into Race Simulation & Telemetry", Oracle
Fusion Applications, KX kdb Insights, Grafana documentation, SciChart, Splunk Search Tutorial and Azure
Data Explorer.

## Existing projects

| Source | Status | Used for |
|---|---|---|
| DatabaseEditor, https://github.com/IUrreta/DatabaseEditor (README, LICENSE, package.json on branch `release`) | Read | F1 Manager 23/24 support, JS + sql.js + pako stack, GPL-3.0 LICENSE vs `LGPL-3.0-or-later` in package.json, credit to xAranaktu's repacker. Source directories could not be read (blocked for automated access). |
| F1-Manager-2022-SaveFile-Repacker, https://github.com/xAranaktu/F1-Manager-2022-SaveFile-Repacker | Found (credited in DatabaseEditor README) | To read next for the exact save layout |
| Racing League Tools organisation, https://github.com/Racing-League-Tools | Read (org page, RLT-Recorder README) | Three public repos: RLT-Recorder (C#, MIT; records F1 game UDP telemetry to dump files that the separate RLT app imports; results and points are computed in RLT, not in this repo), startup_data (JavaScript, contents not read), Racing-League-Tools-Public (info). No F1 Manager save handling found. Reusable idea: dump-then-import pipeline. |
| Swofty Launcher installer (uploaded binaries) | Inspected locally (strings, file type) | See SAVE_FORMAT.md: F1 25 mod launcher installer; not relevant to F1 Manager 24 saves |
| Database Editor on Overtake, https://overtake.gg/downloads/database-editor.70912 | Found | Community distribution of DatabaseEditor |

## Formats and standards

| Source | Used for |
|---|---|
| SQLite database file format, https://www.sqlite.org/fileformat.html | Header fields used to locate and size embedded databases (magic, page size at offset 16, page count at 28, version-valid-for at 92) |
| RFC 1950, ZLIB Compressed Data Format, https://www.rfc-editor.org/rfc/rfc1950 | zlib header validation |

## Platform

| Source | Used for |
|---|---|
| Next.js 16.5 documentation shipped in `node_modules/next/dist/docs` (Cache Components, partialPrefetching, serverActions.bodySizeLimit, mutating data) | Rendering model and configuration |
| Vercel changelog, "Vercel Functions now support request bodies up to 20MiB", https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib | Web upload limit (found via search; confirm on the page before citing in the thesis) |
| Neon free plan documentation, https://neon.com/docs/introduction/free-plan | Found; limits not yet read, verify before choosing a plan |
| Drizzle vs Prisma comparisons, e.g. https://www.prisma.io/docs/orm/v7/more/comparisons/prisma-and-drizzle | Found; decision rests on verified properties (no codegen, SQL-first) rather than these articles |

## Theory sources (thesis chapters 1.1–1.5)

Bibliographic data confirmed through web search on 2026-12-17; the texts themselves were not read
here. Read them before quoting page numbers. Used in [MATURITNA_PRACA.md](../MATURITNA_PRACA.md).

| Source | Used for |
|---|---|
| Codd, E. F. (1970). A Relational Model of Data for Large Shared Data Banks. CACM 13(6), 377–387 | 1.3 relational model |
| Wang, R. Y., Strong, D. M. (1996). Beyond Accuracy: What Data Quality Means to Data Consumers. JMIS 12(4), 5–33 | 1.3 data quality dimensions |
| Tufte, E. R. (1983). The Visual Display of Quantitative Information. Graphics Press | 1.5 data-ink, chartjunk |
| Cleveland, W. S., McGill, R. (1984). Graphical Perception. JASA 79(387), 531–554 | 1.5 ranking of visual encodings |
| Li, D. et al. (2018). ECharts: A declarative framework for rapid construction of web-based visualization. Visual Informatics 2(2), 136–146 | 1.4/1.5 chart library |
| FastF1 README, https://github.com/theOehrly/Fast-F1 (read) | 1.4 existing tools: real-F1 timing, telemetry, Pandas |
| Jolpica-F1 README, https://github.com/jolpica/jolpica-f1 (read) | 1.4 Ergast-compatible open F1 results API |
| F1 Manager 24 release date (23 July 2024), e.g. GamingBolt | 1.2 |
| formula1.com, fastest-lap point scrapped from 2025 (Oct 2024) | 1.1 rule changes |
| AWS, Formula 1 and AWS, https://aws.amazon.com/sports/f1/ | 1.1 data in broadcasts (F1 Insights) |

## Design sources (redesign, December 2026)

| Source | Used for |
|---|---|
| Oracle JET 21.1.1, npm package `@oracle/oraclejet`, file `dist/pcss/oj/21.1.1/oj/all-components/themes/redwood/oj.redwood.cssvars.settings.css` (read 2026-12-17) | Neutral, brand, status and data-visualisation colours of the light theme |
| W3C. Web Content Accessibility Guidelines (WCAG) 2.2, 2023. https://www.w3.org/TR/WCAG22/ | Contrast minimum 4.5:1 and the relative luminance formula used in `src/lib/color.ts` |
| Oracle. APEX 24.2 JavaScript API Reference, interactiveGrid widget (toolbar with search, Actions menu, column chooser, download). https://docs.oracle.com/en/database/oracle/apex/24.2/aexjs/interactiveGrid.html (found 2026-12-17) | Toolbar of the data grid: search, column chooser, row count, CSV download |
| IUrreta, DatabaseEditor README, https://github.com/IUrreta/DatabaseEditor (GPL-3.0; README read 2026-12-17, no code used) | Which save data players care about: season review table, career records, contracts, car performance; inspiration for the season results grid |
| Anthropic `frontend-design`, Vercel `web-design-guidelines`, AccessLint skills (agent skills used while redesigning) | Review checklists; nothing copied into the code |

## Analysis and standings (Build 0.1.22, read 2026-12-18)

| Source | Used for |
|---|---|
| Motion Applied, ATLAS documentation: Displays, Waveform, Numeric and Summary displays, display essentials, Session Properties. https://atlas.motionapplied.com/key-functionality/analyse/viewer/displays/ (stored copies) | Range statistics (std dev, change, slope) in the readout; ▲/▼ movement indicators. See `research/atlas-and-btg-evaluation.md` |
| ThatEd, BTG_Site, https://github.com/ThatEd/BTG_Site (source read at 644b3ae; no licence, no code used) | Standings movement and teammate finish margin (implemented independently); other indicators evaluated and rejected |
| NIST/SEMATECH e-Handbook of Statistical Methods, https://www.itl.nist.gov/div898/handbook/ | Reference for mean, standard deviation, quartiles and least-squares slope in the thesis |

## Workspace, explorer and metrics (Build 0.1.30, read 2026-12-22)

| Source | Used for |
|---|---|
| ATLAS documentation, pages on sessions, parameter browser, waveform, displays, keyboard (https://docs.atlas.motionapplied.com) | Primary reference: one context for all displays, statistics tied to a window, raw, canonical and calculated data kept apart |
| MoTeC i2 product page and feature guide 1.1.4 (https://www.motec.com.au/i2/) | Linked cursor and zoom, report tables next to charts |
| Bosch WinDarab feature page and manual, Cosworth Pi Toolbox manuals, Marelli Wintax manual 2025A | How sessions, runs and channels are organised |
| Datasette documentation, facets, and Datasette Lite README (https://docs.datasette.io) | SQLite explored in the browser inside a Web Worker; links that follow foreign keys |
| DBeaver panels and data editor, Snowflake Snowsight query results and lineage (https://dbeaver.com/docs, https://docs.snowflake.com) | Record inspector, column statistics, lineage from raw field to page |
| Google Dataplex data profiling, dbt documentation site, OpenMetadata profiler | Field profiles and coverage counted in separate stages |
| Grafana dashboard links, Splunk drilldown, Azure Data Explorer parameters | Context carried in links between pages |
| W3C, ARIA Authoring Practices Guide, grid pattern (https://www.w3.org/WAI/ARIA/apg/patterns/grid) | Keyboard behaviour of the explorer |
| FIA, 2025 Formula 1 Sporting Regulations, issue 1, articles 6.4 and 7.2 | Points and countback |
| Brown, L. D., Cai, T. T., DasGupta, A. (2001). Interval Estimation for a Binomial Proportion. Statistical Science 16(2), 101–133 (repository entry, https://repository.upenn.edu/handle/20.500.14332/47517) | Wilson interval for rates from few races |

Several product pages were read as stored copies. Vendor statements about performance were not checked and are not
repeated.

## Car engineering (Build 0.1.131, read 2026-12-23)

| Source | Used for |
|---|---|
| Frontier Developments, car development and research guide, https://www.f1manager.com/2024/news/car-development-research-guide | Which car characteristics a part value feeds |
| Community guide, https://steamcommunity.com/sharedfiles/filedetails/?id=3295235386 | The same, checked against the developer's guide; its weights are not used because other tools use different ones |
| RacingGames, engines of F1 Manager 2022, https://racinggames.gg/f1/f1-manager-2022-engines-powertrain-prices-performances-efficiency-more | Meaning of the engine values |
| NASA, lift equation, https://www.nasa.gov/aeronautics/aeronautics-stem/bga/lift-equation/ | The law behind downforce and drag, and what is missing for a number |
| Mercedes-AMG F1, downforce explained, https://www.mercedesamgf1.com/news/feature-downforce-in-formula-one-explained | Role of floor and wings |
| Autosport, how a Formula 1 car works, https://www.autosport.com/f1/news/how-does-a-formula-1-car-work-wings-diffusers-and-more-explained-4982275/4982275/ | Role of the parts |
| The Race, DRS and aerodynamic losses in traffic, https://www.the-race.com/formula-1/what-is-drs-drag-reduction-system-explained.md and https://www.the-race.com/formula-1/exclusive-new-data-f1-aero-losses-ruining-close-racing.md | DRS effect and dirty air |

The sentences on the car page are written for Fusion; no text, picture or model of the game or of these sources is used.

## Interface technology (Build 0.1.131, read 2026-12-23)

Listed with the decisions in [FRONTEND_TECHNOLOGY.md](FRONTEND_TECHNOLOGY.md). One reference named by the author,
hycaffe.sk, refused automated access and could not be studied.

## The Core and the look around it (read 2026-12-23)

| Source | Used for |
|---|---|
| Description of the OSINT Framework explorer (https://osintframework.com), https://www.greptile.com/grepository/lockfale/osint-framework/docs/public-osint-explorer-ui | A large field opened branch by branch; the index of the Core |
| Bellingcat toolkit, Maltego, https://bellingcat.gitbook.io/toolkit/more/all-tools/maltego | Link analysis: things as nodes, links as evidence |
| cosmos.gl, https://github.com/cosmosgl/graph | How large graphs are drawn on the graphics processor; not used, because a force layout gives positions without meaning |
| The Godfather of FUI, https://riagenic.com/blog/the-godfather-of-fui and Built In, sci-fi UI, https://builtin.com/articles/sci-fi-ui | Interfaces of films, and why most of them would not work as tools |
| f1-circuits by Tomislav Bacinger, MIT License, https://github.com/bacinger/f1-circuits | **Data in the application**: place and outline of 40 circuits (`src/lib/core/geo.ts`, with the licence text). Of these and the next, eleven were drawn against the way they are driven and were turned round, by the directions given in F1DB |
| f1-circuits-svg by julesr0y, CC BY 4.0, https://github.com/julesr0y/f1-circuits-svg | **Data in the application**: place and outline of 38 more circuits of the championship and five older or shorter layouts, for circuits that mods bring (`src/lib/core/geo.ts`, marked `cc`; curves changed to lines) |
| Circuits as mods for F1 Manager 2024 on Overtake.gg, for example https://www.overtake.gg/downloads/kalinago-circuit.87058/ (read 2026-12-24) | How a circuit gets into the game: the pages of Kalinago, Portimão and Yeongam call themselves a replacement of Bahrain or Miami, Hockenheim calls itself an additional circuit; none says what is written into the database |
| Natural Earth, 1:110m land, public domain, https://www.naturalearthdata.com | **Data in the application**: dots for the land of the globe |

| F1DB, https://github.com/f1db/f1db, Creative Commons Attribution 4.0 (downloaded 2026-12-23) | **Data in the application**: results of real drivers and constructors since 1950, reduced to figures per season, the letters of the races and first and last times (`src/lib/reference/f1db.json`, written by `scripts/build-reference.mjs`). Named on `/about`, `/before` and in the windows that use it |

Ten pictures supplied by the author served as reference for form and colour. None of them is part of the repository.

## Writing on a picture that moves (read 2026-12-23)

| Source | Used for |
|---|---|
| Fekete, J.-D., Plaisant, C. (1999). Excentric labeling: dynamic neighborhood labeling for data visualization. CHI 1999, https://drum.lib.umd.edu/handle/1903/973 | Labels only for the neighbourhood of one place, with a line from the word to its point, and a limit on their number |
| Been, K., Daiches, E., Yap, C. (2006). Dynamic map labeling. IEEE InfoVis, https://cs.nyu.edu/visual/home/pub/infovis06.pdf | A label must not appear and vanish, or jump, while the view zooms or moves |
| *Transitions in Dynamic Point Labeling* (2022). arXiv 2202.11562, https://arxiv.org/abs/2202.11562 | Labels written before are kept as long as they fit |

The close view of the Core follows them: one thing in focus, few names, and a choice that holds until something else is clearly nearer.

## Patterns and seasons (read 2026-12-23)

| Source | Used for |
|---|---|
| Petróczy, D. G., Csató, L. (2026). Ranking-based competitive balance measures in Formula One. arXiv 2607.23303, https://arxiv.org/abs/2607.23303 | Distance between two orders (Kemény) as a measure of how much changed, here between grid and finish and between two championship tables |
| Laakso, M., Taagepera, R. (1979). "Effective" Number of Parties. Comparative Political Studies 12(1), 3–27; formula at https://www.tcd.ie/Political_Science/about/people/michael_gallagher/ElSystems/Docts/effno.php | Winners and constructors *as if equal* |
| Powell, B. (2023). Generalizing the Elo rating system for multiplayer games and races: why endurance is better than speed. Journal of Quantitative Analysis in Sports 19(3), 223–243, https://eprints.whiterose.ac.uk/200471 | Elo for races with many entrants |
| F1 Elo ranking, methodology, https://f1-elo-ranking.vercel.app/methodology | Comparing with teammates only, to take the car out |
| Motor Sport Magazine, F1 points system, https://www.motorsportmagazine.com/articles/single-seaters/f1/f1-points-system-how-it-works-and-what-has-changed | Points of the eras since 1961 |

How much the step of the rating matters was tried on a real career of 53 races: with a step of 16 about 10 % of the pairs of drivers change places, with 64 about 16 %.
The window works this out for the career in view.

## Still to research

Normal forms (a database textbook), sports statistics literature beyond the above.
