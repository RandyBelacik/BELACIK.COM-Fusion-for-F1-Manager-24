# Changelog

Builds are numbered `0.1.N`, where N is the number of commits on `main` (see
`scripts/build-number.mjs`); the current build is shown in the site footer. Entries are grouped by
release; each release lists the build it ends with.

## README theme switch and project tooling (Build 0.1.28)

Fixed
- README: the brand lockup now follows the GitHub theme setting (`#gh-light-mode-only` /
  `#gh-dark-mode-only`); `<picture>` with `prefers-color-scheme` showed the white variant on a light theme.

Added
- CI workflow (`.github/workflows/ci.yml`): route types (`next typegen`), typecheck, lint and tests on pushes to `main` and pull requests.
- `.nvmrc` (Node 22) and `.editorconfig`; homepage, repository, issues and author fields in `package.json`.

## Presentation, brand and analysis (Build 0.1.22)

Added
- Brand assets: the README shows the Fusion for F1 Manager 24 lockup in the variant that matches the
  visitor's GitHub theme (`docs/assets/brand/`); the landing page opens on a graphite band with the
  BELACIK.COM Fusion lockup as its headline, and the site footer carries the BELACIK.COM mark
  (`public/brand/`).
- Analysis workspace: the readout's Range mode can show the mean (min to max), the standard deviation,
  the change over the range and the least-squares trend per round, after the summary statistics of ATLAS.
- Standings: a +/− column with the change of position since the previous round (overview and season pages,
  drivers and constructors).
- Driver page: median finish margin to the teammate, from three races both finished.
- `docs/research/atlas-and-btg-evaluation.md`: ATLAS interaction patterns and the BTG indicator evaluation
  with the decision for each idea.
- `docs/README.md` (documentation index) and `docs/DEVELOPMENT.md` (running, configuration, checks,
  deployment, troubleshooting, moved out of the README).

Changed
- README rewritten as a product page: theme-aware lockup, one hero screenshot, capabilities by area, a
  data-flow diagram, short usage and development sections; developer detail moved to `docs/`.
- `MATURITNA_PRACA.md` revised as an academic text: abstract (Slovak and English), table of contents,
  numbered tables and figures (Mermaid diagrams of the architecture, the extraction steps and the data
  model), formulas of every key metric, evaluation of the goals, project limitations and future
  development, three new sources (ATLAS documentation, BTG_Site, NIST/SEMATECH e-Handbook).
- README screenshots retaken at 2× from the current build (demo career).

Removed
- Superseded design-process files: the three intermediate critic rounds (`docs/design/critic/`, summarised in
  `docs/design/CRITIC_REVIEW.md`), `docs/design/SKILLS.md`, and six screenshots no longer referenced.

## Thesis outline and documentation (Build 0.1.21)

Changed
- `MATURITNA_PRACA.md` follows the approved thesis outline: new theory chapter 1.6 (AI and machine
  learning: concepts, model evaluation, limits of simulator data), practical chapters renumbered 2.1–2.8,
  and chapters 2.6 (AI/ML module) and 2.7 (predictions and what-if scenarios) written as designs, clearly
  marked as not implemented. Five sources added (Russell and Norvig, Mitchell, Hastie et al., Bradley and
  Terry, Brier).
- README: shorter introduction with links, roadmap, corrected navigation labels and font credits.
- Project overview, development progress and known limitations aligned with the outline.

## Design revision (Build 0.1.20)

Process
- Visual audit of every page against the baseline (`docs/design/VISUAL_AUDIT.md`), five design-team reports
  (art direction, UI/UX, design system, frontend, data visualisation; `docs/design/team/`), the design skills
  that were evaluated and used (`docs/design/SKILLS.md`), and an independent critic who scored each round on
  a weighted scorecard (`docs/design/CRITIC_REVIEW.md`).

Changed
- The application is a dark graphite engineering workspace with a left rail (every page under its group,
  operations muted when no career holds operations data), a breadcrumb top bar that ends in the entity on
  detail pages, compact page headers and no footer. The public site stays light paper.
- Type: Archivo (condensed for titles and figures, tabular numbers) and JetBrains Mono for identifiers;
  Geist removed.
- One colour language: teal for interaction, purple only for the best value of a comparable set (ties judged
  at the shown precision), gold/silver/bronze for P1–P3 everywhere, brand red only for the wordmark dot and
  the active rail marker.
- Charts: validated categorical palette; team colours checked for contrast including colour-vision
  deficiency, with compared teammates drawn in different colours; end labels instead of legends, never
  clipped; thin labelled points bars; distinct event shapes in the analysis lane.
- Overview: one lead figure with the lead-over-rounds sparkline, standings with the last five races in one
  table, constructors beside it; no retirements figure, no separate form panel.
- Driver, team, race, season and comparison pages: content-sized panels, sticky chart beside long tables,
  analysis parameter list sticky beside the console.
- Page titles match the navigation; fixture labelling is a banner, a header badge, and row badges only in
  lists that mix demo and real data.
- Landing page rebuilt: name as the headline, one annotated capture of the analysis workspace, a sheet of what
  a save contains (including what it does not), current captures of the results grid, classification and
  comparison, GitHub and Instagram links.

## Product design overhaul (Build 0.1.19)

Research
- Five research and audit reports (UI/UX and landing-page references including Oracle SCM, information
  architecture, data visualisation, motorsport tools including the ATLAS Workbooks repository and Race
  Engineering Center, and a full data inventory). Findings are in
  `docs/research/motorsport-software-analysis.md` (new references section), `docs/DATA_INVENTORY.md` and
  `docs/UI_DESIGN_SYSTEM.md`.

Changed
- Logo removed everywhere. The brand is the product name set in type; the favicon is a plain letter.
- Public site separated from the application (route groups, all URLs kept): new landing page at `/`,
  documentation at `/docs` (getting started, privacy and workspaces, methodology, data reference) and a
  project page at `/about`. Methodology moved from `/about` to `/docs/methodology`.
- Navigation regrouped: Championship (overview, seasons, calendar and results), Drivers, Constructors,
  Analysis (workspace, compare drivers, compare constructors), Operations (contracts and market,
  finances, car development, facilities, pit crews); Data and Docs moved to the right as utilities.
  Group items open a menu with descriptions; one active-state style; tabs on every group.
- Visual language made quieter: flat surfaces, borders instead of shadows, no gradients, glass, glows,
  watermarks, decorative pattern or entry animations, one accent colour instead of ten section colours,
  lighter headings. Overview, driver and team headers are light; seasons and season insights are tables.

Added
- Season page: standings table linked to the points chart (tick rows to draw drivers, hover to pick out
  a line).
- Analysis parameters: qualifying to finish, race distance completed (13 parameters in total).
- Pit crews: spread (IQR) of clean stops and incident rate per team.
- Data inventory of every table, field, relationship, calculation and unused field
  (`docs/DATA_INVENTORY.md`).

Fixed
- "Designs created" no longer claims to count only the current career.

## Motorsport intelligence (Build 0.1.18)

Research
- Study of professional motorsport and analytics software (ATLAS, Catapult RaceWatch, Wintax, F1
  Insights powered by AWS, the AWS analytics services, Grafana, SciChart, Splunk, Azure Data Explorer,
  KX, Oracle) with verified capabilities, vendor claims and a prioritised feature matrix:
  `docs/research/motorsport-software-analysis.md`.

Added
- Analysis workspace (`/analysis`, `g a`): up to six drivers and four parameters of a season in
  stacked panels that share one cursor, one tooltip readout and one zoom range; event lane (wins,
  podiums, poles, fastest laps, sprint wins, retirements, disqualifications, non-starts); arrow keys,
  Home and End move the cursor; presets (top 3, top 6, teammates); readout at the cursor or a summary
  (mean, lowest, highest) over the zoomed range; finishing-position box plot with every finish shown;
  parameter definitions; data coverage; copy link and CSV export. The view lives in the URL.
- Eleven round-by-round parameters, each marked measured or calculated with its formula: points in
  round, cumulative points, championship position, gap to leader, qualifying position, gap to pole,
  gap to teammate, grid position, finishing position, positions gained, 3-round average finish.
- Season insights on the overview (fastest over one lap, biggest race-day gainer, most consistent
  finisher, in form, closest teammate battle, most retirements), each shown only above a minimum
  sample, naming its sample and opening the workspace on the drivers and parameters behind it.
- Data coverage on the overview and in the workspace: completed rounds holding results, grid
  positions, qualifying lap times, pit stops and practice.
- Recently viewed drivers, constructors, races and seasons in search (kept in this browser only).
- Methodology page sections for the parameters and the insights; tests for every new calculation.

## Visual elevation (Build 0.1.17)

Added
- Visual identity: new logo mark (red square with a slanted F), a colour per section (overview,
  seasons, races, drivers, teams, paddock, compare, data) used in title bands, icons, tabs and meters,
  section icons in every page header, and the racing-line pattern drawn in the section colour.
- Overview rebuilt around a dark hero: championship leader and lead, title fight (points still
  available and how many drivers can still win), season progress ring, next race; KPI cards
  (constructors' leader, race winners, won from pole, retirements); podium with pole, fastest lap and
  most places gained; form guide of the top eight.
- Seasons as cards: champion or leader, runner-up, constructors' leader, winners and progress.
- Race page summary: podium, race facts and headline numbers (classified, retirements, laps, winner's
  grid slot, places changed). Season timeline on the calendar, coloured by each round's winner.
- Driver and team identity heroes in the team colour, with the racing number or initials as a
  watermark, the last five results (drivers) or the current line-up (teams).
- Suggested pairs on the empty driver comparison; new 404 and error pages with links back into the app.
- New metrics, documented on Methodology and in docs/ANALYTICS_METHODOLOGY.md: title fight, won from
  pole, form guide, places changed.

Changed
- Motion with Redwood durations and easings: panels rise in, menus and dialogs pop, bars grow, the
  navigation underline slides, a loading bar shows under a link while its page loads, cards lift on
  hover. All of it is off with reduced motion.
- Depth: soft layered shadows, panel headers with a section tick, a warmer canvas, a gradient primary
  button with a press state; charts with smoother animation, rounded tooltips and end labels.
- One style for inputs and selects (custom chevron, focus ring), a livelier upload area, and a loading
  skeleton shaped like the page.

## Professional release (Build 0.1.16)

Added
- Global search (Ctrl+K, ⌘K or `/`) across pages, seasons, races, drivers and constructors of the
  workspace, with keyboard navigation; keyboard shortcuts (`?` for the list, `g` then a letter to
  jump to a section).
- Data grid for the drivers, constructors and driver market lists: search, filters, toggles,
  column chooser, compact rows, sticky header inside the panel and CSV export of the rows on
  screen. Column and density choices are remembered in the browser.
- Season results grid (drivers × rounds) on every season page: finishing position coloured by
  outcome, pole in bold, fastest lap in italics, sprint finishes in the points as small numbers.
- Pole sitter and winner columns in the race calendar, and a "Next" marker on the next round.
- Repository documents: README with screenshots, CHANGELOG, SECURITY, LICENSE (all rights
  reserved), issue and pull request templates.

Changed
- The drivers list hides drivers without a start by default (the save also lists drivers who have
  not raced in the imported seasons); the footnote that said otherwise was wrong and is corrected.
- Import page explains which data is sent to the server, now including the extended data.
- Middle-dot strings replaced with plain punctuation in the remaining places.

Removed
- Unused data-access helpers and formatters left over from earlier builds.

## Import fix (Build 0.1.15)

- A driver who changed teams during a season has one game record per team; imports of such saves
  failed with "Duplicate career record". The unique key now includes the team.
- Driver practice table shows the season.

## Extended data and Redwood redesign (Builds 0.1.12 – 0.1.14)

- 16 new tables from the save: ratings, contracts, staff, career records, practice, pit stops and
  their stages, pit-stop awards, finances, facilities and car part designs.
- Paddock section: driver market, finances, car development, facilities and pit stops; extended
  sections on driver, team and race pages.
- Light theme in the style of Oracle Redwood (palette from Oracle JET 21.1.1), WCAG AA contrast.
- Maturitná práca text expanded to paper-ready chapters.

## Rebrand (Builds 0.1.10 – 0.1.11)

- Renamed to BELACIK.COM Fusion, new interface, build numbers in the footer.

## Public multi-user release (Builds 0.1.6 – 0.1.9)

- Mapping verified on a real F1 Manager 24 save (build 1.11.0); points are cross-checked against
  the game's standings on every import.
- Saves are read in the browser; only extracted data is sent to the server.
- Private workspaces opened by a secret link, without accounts.

## Foundation (Builds 0.1.1 – 0.1.5)

- Database schema, import pipeline, analytics engine, pages, documentation and Vercel deployment.
