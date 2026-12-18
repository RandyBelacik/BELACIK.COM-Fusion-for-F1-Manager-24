# Motorsport and analytics software: research and feature decisions

_Research date: 18 December 2026. Author of the application: Randy Belacik._

This document records what professional motorsport, telemetry and analytics products do, what of it
applies to BELACIK.COM Fusion, and which features were built as a result. It separates three kinds of
statement:

- **Verified**: stated on the official page or documentation cited next to it (read on the research
  date; some pages were served from a stored copy, noted where relevant).
- **Vendor claim**: a figure or outcome the vendor states but that we could not check (performance
  numbers, "used by all teams").
- **Interpretation**: our own reading of why something works and what it means for Fusion.

None of the proprietary products was installed or run. ATLAS has public documentation, which was read;
RaceWatch, Wintax, AWS F1 Insights and the Udemy course were studied from public pages only. Where a
page did not describe something, this document says so rather than guessing.

## 1. What our data is (and is not)

Before looking outward, the starting point: an F1 Manager 24 save, as Fusion extracts it
(`docs/DATA_EXTRACTION.md`, `src/db/schema.ts`), holds **session results, not telemetry**.

| Kind | Available | Granularity |
|---|---|---|
| Race and sprint results: grid, finish, status, points, laps, fastest lap | Yes | One row per driver and session |
| Qualifying: position and best lap time | Yes (lap time when the save records it) | One row per driver and weekend |
| Practice: best lap, laps, time on track | Yes, for sessions the save keeps | One row per driver and session |
| Pit stops: stationary time, stage durations, incident delay, lap | Yes | One row per stop and stage |
| Finances: balance and dated transactions by category | Yes | Daily ledger |
| Contracts, staff, driver attributes, facilities, car part designs | Yes | Snapshot at the save date |
| Lap-by-lap times, sector times, tyre compounds per stint, tyre wear, fuel | **No** | — |
| Car telemetry (speed, throttle, brake, g-forces), GPS position on track | **No** | — |
| Video, radio, race control messages, weather by lap | **No** | — |

This decides almost everything below. Fusion's "time axis" is the **championship round** (and the
calendar date for finances), not seconds or metres of a lap.

## 2. Products

Each entry: overview, purpose, interesting features (verified), UI/UX and presentation, analytics,
interactions, what is useful for Fusion (interpretation), implementation difficulty, relevance.

### 2.1 Catapult motorsport and RaceWatch

Sources: [RaceWatch](https://www.catapult.com/solutions/racewatch),
[Catapult Motorsports](https://www.catapult.com/sports/motorsports),
[Autosport, "Inside the strategy system that's won 20 F1 world championships" (4 Mar 2026)](https://www.autosport.com/f1/news/inside-the-strategy-system-thats-won-20-f1-world-championships/10801964/),
[FIA, "15 years of FIA and Catapult" (30 Apr 2025)](https://www.fia.com/news/15-years-fia-and-catapult-how-racewatch-powering-future-motor-sport).

- **Overview and purpose (verified).** Race strategy and race operations software. Two products:
  RaceWatch for Teams (strategy, planning, live video and radio, clip sharing) and RaceWatch Circuit
  Manager (race control). Used for pre-race planning, live visualisation and post-session review in
  F1, Formula E and WEC (vendor page).
- **Data integration (verified).** RaceWatch "combines and synchronizes" timing feeds, GPS
  positioning, telemetry, race control messages, weather data, team radio and live video from onboard,
  track, pit and broadcast cameras. Teams' own car and tyre models are plugged in (Autosport).
- **Strategy (verified, Autosport interview).** A Monte Carlo simulation of the race whose inputs
  include base lap time, tyre degradation, pit-stop time loss, per-corner overtaking probability,
  driver-specific models, mistake probability, lap-time distribution, Safety Car impact and fuel.
  Practice sessions set the inputs; the model is updated in the race. Used to find pit windows and
  test scenarios.
- **UI (verified).** "Fully customisable layouts" so each engineer builds dashboards of analysis and
  video displays; displays can be shared for pit wall, garage and factory. Autosport: about 300
  distinct visualisations configured into role-specific dashboards. "Follow Me TV" generates a feed for
  a chosen car.
- **Alerts (verified/vendor claim).** "Instant alerts for key incidents and racing events" (no
  configuration described). The FIA page describes track-limits computer vision; its figures (flags in
  1 s, 95 % less manual review) are vendor/FIA claims.
- **What makes it work (interpretation).** One time base for every source: a lap, a radio call and a
  video frame line up, so a question asked in one view is answered in the others.
- **Useful for Fusion.** The integration principle: show standings, qualifying, race results and
  events of a season on one shared axis, so a change in one is explained by the others. Strategy
  simulation is not possible (no lap or tyre data).
- **Difficulty:** integration principle low–medium; strategy simulation impossible with our data.
- **Relevance:** high (as a design principle).

### 2.2 ATLAS (McLaren Applied / Motion Applied)

Sources: [ATLAS product page](https://mclarenapplied.com/products/atlas/),
[ATLAS docs: displays](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/displays/),
[displays essentials](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/displays/essentials/),
[using parameters](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/handling-data/parameters/using-parameters/),
[functions](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/functions/),
[Virtual Parameter Service](https://docs.atlas.mclarenapplied.com/key-functionality/enrich/vps/),
[quick start](https://docs.atlas.mclarenapplied.com/getting-started/quick-start).

- **Overview and purpose (verified).** "Visualise, compute and understand high-frequency telemetry,
  live or post-run." ATLAS Viewer opens sessions, builds workbooks and compares runs.
- **Workspace model (verified).** Workbooks contain pages; pages contain displays, which can be
  docked or floated; layouts, parameter selections and display properties are saved in the workbook.
  About 20 display types, including Waveform (multi-parameter traces with a reference cursor and event
  markers), Scatterplot, Histogram, Summary (lap-based min/max/mean), Numeric readouts with colour
  thresholds, Circuit map, Event display, Notepad and synchronised Video.
- **Parameter browser (verified).** Opened with `P`; parameters grouped by application group, searched
  by name, description or group (wildcards), with toggles for virtual parameters and functions;
  parameters have colour, units, scale, thresholds and post-processing.
- **Synchronised cursors (verified).** Moving the cursor in one display moves all displays (except
  displays of different sessions). Keyboard moves the cursor by sample, to the next signal change or
  to the next event.
- **Compare sets (verified).** Up to 8 sessions loaded together; a display or a page switches between
  sets, for example laps.
- **Calculated and virtual parameters (verified).** Functions are "user-defined calculations that
  operate on Session data", written in a Function Definition Language, stored for reuse and used in
  displays like parameters. The Virtual Parameter Service computes virtual parameters in real time
  from the data stream and writes them back as an associated virtual session.
- **Large data without chaos (interpretation).** The user sees only the parameters they select;
  everything else lives in a searchable, grouped browser. Displays share one cursor, so many small
  panels read as one instrument rather than many charts.
- **Useful for Fusion.** (1) A parameter browser with units, provenance and definitions. (2) Calculated
  parameters with documented formulas, derived from stored values (our "virtual parameters"). (3)
  Stacked panels with one cursor and one zoom. (4) A summary over the selected range. (5) Event markers.
- **Not applicable.** High-frequency waveforms, FFT, track maps, live streaming, user-written formula
  language (risky and unnecessary for a fixed, small parameter set).
- **Difficulty:** medium (built). **Relevance:** highest.

### 2.3 Wintax (Marelli Motorsport)

Sources: [Wintax 4 installation manual (2025A, PDF)](https://raceandrally.com/cdn/shop/files/Wintax_manual_2025A.pdf),
[Athena: Wintax Junior product page](https://www.athena.eu/en-pt/software-wintax-junior-for-get-by-magneti-marelli-P13697.htm).

- **Overview (verified).** "WINTAX 4 is a data processing and analysis software developed by Marelli
  Motorsport", used to analyse parameters "such as engine operation, chassis behavior or driving".
  The Athena page describes "graphic display, reports, histograms, overlay on videos and Google Earth".
- **What could not be verified.** The public manual is an installation guide (licences, data download,
  opening data, display tabs and channel names); no public document describing lap overlays, track
  maps, sector analysis or math channels was found. The Marelli educational page redirected to the
  corporate home page. These features are typical of the product category but **are not claimed here
  as verified Wintax features**.
- **Useful for Fusion.** Histograms and reports over a selection (we use a distribution of finishing
  positions and a range summary).
- **Difficulty:** low for the parts that apply. **Relevance:** low–medium (little public material).

### 2.4 F1 Insights powered by AWS

Sources: [AWS for F1](https://aws.amazon.com/sports/f1/) (current list of insights),
[About Amazon, AI insights (Oct 2023)](https://www.aboutamazon.com/news/aws/f1-ai-insights-grand-prix),
[AWS Media blog (Mar 2025)](https://aws.amazon.com/blogs/media/formula-1-unlocks-the-most-competitive-season-yet-with-aws),
[About Amazon EU (Oct 2019)](https://www.aboutamazon.eu/news/aws/insights-powered-by-aws-help-to-improve-formula-1-viewing-experience).

Data scale (vendor claims): 300 sensors per car, 1.1 million telemetry data points per second; over
70 years of historical race data on Amazon S3. Models are built with Amazon SageMaker (stated for
predicted pit strategy, battle forecast and fastest driver).

For each insight: inputs and method as stated; whether Fusion's data supports it.

| Insight | What it shows | Inputs / method (as stated) | Fusion |
|---|---|---|---|
| Battle Forecast | Laps until a chaser is in "striking distance" | Track history and projected pace; 2019: live times, tyres, weather, pit stops, historical overtakes, ML | No lap times |
| Pit Window / Predicted Pit Strategy | Estimated stop windows, predicted strategies | Tyre compound, lap times, spread of cars; ML on history | No lap/tyre data |
| Undercut Threat, Pit Strategy Battle, Alternative Strategy | Strategy outcomes and what-ifs | Timing, pace, degradation, weather, simulation | No |
| Tyre Performance | Tyre "wear energy" per corner | Speed, accelerations, gyro; slip angles and balance models | No |
| Braking Performance, Corner Analysis, Exit Speed | Corner phases, braking | Car telemetry | No |
| Car Performance Scores | Cornering, straight-line, balance | Not stated | No |
| Driver Performance | Share of the car's potential used | Tyre forces vs car capability | No |
| Driver Season Performance | 0–10 scores on seven aspects incl. qualifying pace, race starts, race pace, overtaking | Car, tyres, traffic, fuel, more | **Partly**: qualifying pace (gap to pole) and positions gained are computable; race pace is not |
| Fastest Driver | All-time ranking without the car | ML, removing the "car differential" | Teammate qualifying gap is the honest, car-neutral version we can compute |
| Car Analysis / Car Development | How cars develop through a season | Not stated | **Partly**: part design history is in the save (Paddock → Car development) |
| Pit Lane Performance | Time lost/found in the pit lane | Not stated | Partly: stationary time and stages are in the save (Paddock → Pit stops) |

- **Logic behind the graphics (interpretation).** Each insight answers one fan question ("can he pass
  him?", "who is quickest without the car?") with one number and a small, clean visual, and names the
  comparison it is built on. Most rely on data we do not have; their **storytelling form** applies.
- **Useful for Fusion.** Short, rule-based findings with their basis (our season insights), and
  car-neutral comparisons through teammates. Predictive ML is not justified: with one save and a few
  hundred results, a model would mostly memorise noise and its output could not be checked.
- **Difficulty:** low for storytelling findings; prediction not justified. **Relevance:** high.

### 2.5 AWS data and analytics services

Sources: [Kinesis](https://aws.amazon.com/kinesis/), [Redshift](https://aws.amazon.com/redshift/),
[Athena](https://aws.amazon.com/athena/), [SageMaker](https://aws.amazon.com/sagemaker/),
[S3](https://aws.amazon.com/s3/), [Lambda](https://aws.amazon.com/lambda/).

| Service | Purpose (verified) | Fusion equivalent |
|---|---|---|
| Kinesis | Collect, process and analyse real-time data streams | None needed: data arrives as one save upload |
| S3 | Object storage | Not needed: the save file is not stored (only its hash) |
| Lambda | Serverless compute | Vercel functions already play this role |
| Redshift | Cloud data warehouse | PostgreSQL (Neon) with relational schema |
| Athena | Serverless SQL over files in S3 | Not needed |
| SageMaker | ML development and hosting | Not justified (see 2.4) |

- **Pipeline lesson (interpretation).** Their architecture separates ingestion, a raw store, a
  transformation step and derived, queryable outputs. Fusion already follows the same shape at small
  scale: browser parsing (ingestion) → canonical dataset validated with Zod (transformation) →
  relational tables (store) → pure analytics functions (derived values). The new parameter engine adds
  a "derived layer" computed on read, which keeps derived values consistent with stored data without a
  second copy. No cloud service was added.

### 2.6 Udemy: "F1 Data Analysis: Insights into Race Simulation & Telemetry"

Source: [course page](https://www.udemy.com/course/f1-data-analysis-insights-into-race-simulation-telemetry/).

- **Verified.** 8 sections, 26 lectures, 7 h; primarily taught by Ian Wright (former Head of
  Engineering, Mercedes F1, per the page). Sections: why data matters, sensors, reading telemetry
  traces, lap time simulation, ChassisSim, race strategy ("Plan A, B, C…"), "How am I being beaten on
  track?". Tools named: ATLAS, RaceWatch, MoTeC, ChassisSim. Python is mentioned only in a bonus
  lecture; FastF1 is not mentioned.
- **Not accessed.** The course itself was not taken; nothing here depends on its paid content.
- **Useful for Fusion (interpretation).** The framing "how am I being beaten?" is a comparison against
  a reference (teammate, leader). It supports the reference-driver links from insights into the
  workspace and the teammate gap parameter.
- **Relevance:** medium (educational reference).

### 2.7 Oracle Applications and the Redwood design system

Sources: [Oracle Fusion Cloud Applications](https://www.oracle.com/applications/); Redwood palette
values from the npm package `@oracle/oraclejet` 21.1.1 (see `docs/UI_DESIGN_SYSTEM.md`).

- **Verified.** Oracle Fusion covers ERP, HCM and CX, updated every ninety days; the current page
  focuses on AI agents in "outcome-driven workspaces". The page does not describe dashboards or grids.
  The public Redwood site requires JavaScript and returned no readable content.
- **What Fusion already took (earlier releases).** The Redwood palette and the Oracle APEX / Redwood
  table patterns (toolbar above the grid, column chooser, row count, download).
- **Useful now (interpretation).** Consistency over novelty: the new workspace uses the existing
  tokens, panel header, `.field` controls, sentence-case labels and the same table style, so it reads
  as part of the product.
- **Relevance:** high for presentation; no new features.

### 2.8 KX kdb Insights

Sources: [kdb Insights](https://kx.com/products/kdb-insights),
[McLaren Applied and KX press release (Aug 2023)](https://www.prnewswire.co.uk/news-releases/mclaren-applieds-atlas-software-adds-powerful-new-analytics-capabilities-with-kx-partnership-301890359.html).

- **Verified.** Analytics platform for "real-time analysis of streaming and historical data":
  columnar, in-memory, built-in time-series functions, q plus Python and other languages; KX
  Dashboards with 40+ drag-and-drop widgets. ATLAS integrated kdb+ for analytics on race data
  (speed figures are vendor claims).
- **Useful for Fusion (interpretation).** The idea of analysing "before and after an event" and
  aggregating a window: our range summary over the zoomed rounds and the 3-round rolling average.
  A time-series database is unnecessary at our scale (hundreds of rows per season).
- **Relevance:** low–medium.

### 2.9 Grafana

Sources: [dashboards](https://grafana.com/docs/grafana/latest/dashboards/),
[variables](https://grafana.com/docs/grafana/latest/dashboards/variables/),
[thresholds](https://grafana.com/docs/grafana/latest/panels-visualizations/configure-thresholds/),
[dashboard settings](https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/modify-dashboard-settings/),
[time series](https://grafana.com/docs/grafana/latest/panels-visualizations/visualizations/time-series/),
[data links](https://grafana.com/docs/grafana/latest/panels-visualizations/configure-data-links/).

- **Verified.** A dashboard is "a set of one or more panels, organized and arranged into one or more
  rows or tabs". Variables appear as drop-downs at the top and sync to the URL (`var-name=value`).
  Thresholds colour values (lines or regions). Shared crosshair / shared tooltip show the cursor on all
  graph panels. On time series, click-and-drag zooms and changes the dashboard time range. Data links
  carry the series and value under the cursor into another view ("panel-to-panel filtering").
- **Useful for Fusion.** Dashboard state in the URL (shareable views), shared crosshair and zoom, and
  links from a summary panel to a detailed view with filters applied.
- **Not adopted.** A drag-and-drop dashboard builder: for a fixed, small data model it would add
  persistence and layout code without answering any new question. Configuration is instead the choice
  of drivers and parameters, which is where the analytical freedom actually is.
- **Difficulty:** low–medium. **Relevance:** high.

### 2.10 SciChart

Sources: [SciChart](https://www.scichart.com/), [SciChart.js features](https://www.scichart.com/javascript-chart-features/).

- **Verified.** GPU-accelerated charting libraries (JS, WPF, iOS, Android); "Used by all F1 teams"
  (vendor claim). Zoom, pan, rubber-band zoom, crosshair and rollover cursors, "multi chart linking"
  to synchronise zooming, panning or cursors across charts, annotations, unlimited axes.
- **Useful for Fusion.** The interaction set (linked cursors and zoom, rollover readout, annotations).
  Our largest chart has about 6 drivers × 4 parameters × 24 rounds, so the existing ECharts (SVG
  renderer) is more than fast enough; a commercial GPU library would add cost and a dependency for no
  measurable benefit.
- **Relevance:** medium (interaction reference only).

### 2.11 Splunk

Sources: [Splunk](https://www.splunk.com/),
[Search Tutorial: search views](https://help.splunk.com/en/splunk-cloud-platform/get-started/search-tutorial/10.0.2503/part-3-using-the-splunk-search-app/exploring-the-search-views),
[basic searches](https://help.splunk.com/en/splunk-cloud-platform/get-started/search-tutorial/10.0.2503/part-4-searching-the-tutorial-data/basic-searches-and-search-results).

- **Verified.** Search bar with an assistant that suggests matching terms as you type, a time range
  picker, an event timeline (bar per time bucket, zoomable) and a fields sidebar (selected and
  interesting fields).
- **Useful for Fusion.** Fusion already has global search (Ctrl+K). The new "Recently viewed" group
  and the event lane (wins, poles, retirements on the round axis) bring the "find, then see it on the
  timeline" idea. A query language is not needed.
- **Relevance:** medium.

### 2.12 Azure Data Explorer

Sources: [product page](https://azure.microsoft.com/products/data-explorer/),
[overview](https://learn.microsoft.com/en-us/azure/data-explorer/data-explorer-overview).

- **Verified.** Managed big-data analytics platform with the Kusto Query Language; time-series
  functions (filtering, regression, seasonality, anomaly detection, forecasting); dashboards and
  connectors to Power BI and Grafana.
- **Useful for Fusion (interpretation).** The query-explore-visualise loop: choose the series, filter
  the range, read summary statistics. Anomaly detection and forecasting need far longer series than a
  season of 24 rounds; with our data they would flag noise.
- **Relevance:** low–medium.

## 3. Feature opportunity matrix

Columns: inspiration · what it does · our data supports it? · extra data needed · complexity · user
benefit · UI impact.

### Priority 1: high value with existing data (implemented in this release)

| Feature | Inspiration | What it does | Data | Complexity | Benefit |
|---|---|---|---|---|---|
| Calculated parameters with provenance | ATLAS functions/virtual parameters | 11 per-round parameters (points, cumulative, championship position, gap to leader, qualifying, gap to pole, gap to teammate, grid, finish, positions gained, 3-round average), each labelled measured or calculated, with formula | Yes (results, qualifying, lap times) | Medium | High: values that did not exist before (gap to pole, teammate gap, rolling form) |
| Analysis workspace with synchronised panels | ATLAS waveform + cursor, Grafana shared crosshair, SciChart linked charts | Stacked panels, one cursor, one zoom, one tooltip readout for every driver and parameter; keyboard cursor | Yes | Medium | High: relationships across parameters become visible (e.g. qualifying drop → finish drop) |
| Event lane | ATLAS event markers, Splunk timeline | Wins, podiums, poles, fastest laps, sprint wins, retirements, DSQ, DNS on the round axis | Yes | Low | High: explains gaps in lines |
| Readout and range summary | ATLAS Numeric and Summary displays | Values at the cursor; mean with min–max over the zoomed range | Yes | Low | High |
| Finishing-position distribution | Wintax/ATLAS histograms | Box plot (quartiles) with every finish as a dot, plus median and spread | Yes | Low | Medium |
| URL state and share link, CSV export | Grafana variables in URL | Bookmarkable view; export plotted values in long format | Yes | Low | Medium |
| Season insights with drill-down | AWS F1 Insights storytelling, Grafana data links | Six rule-based findings with their sample, each opening the workspace on its drivers and parameters | Yes | Low–medium | High: overview → detail |
| Data coverage panel | Data-quality practice (enterprise BI) | How many completed rounds hold results, grid, lap times, pit stops, practice | Yes | Low | Medium: honesty about what analyses can rest on |
| Recently viewed in search | Splunk/Oracle recent items | Last 8 record pages, kept in the browser, filtered to the current workspace | Yes | Low | Medium |

### Priority 2: valuable extensions (need moderate work)

| Feature | Inspiration | Notes | Data |
|---|---|---|---|
| Season-vs-season comparison | ATLAS compare sets | Overlay a driver's seasons on the round axis | Yes, multi-season saves |
| Team parameters in the workspace | ATLAS | Constructors as entities (points, both-car finishes, pit crew median) | Yes |
| Pit stop distribution and stage timeline | AWS Pit Lane Performance | Per-team histogram of stationary time, stage breakdown per stop | Yes |
| Finance timeline with annotations | Grafana annotations | Mark race weekends and big transactions on the balance chart | Yes |
| Threshold colouring in readouts | Grafana thresholds, ATLAS numeric | e.g. colour gap to pole bands | Yes; thresholds must be justified, not arbitrary |
| Saved workspaces (named views) | ATLAS workbooks | Store views per workspace; today the URL serves this purpose | Yes, needs a table |

### Priority 3: future possibilities (not justified now)

| Feature | Why not |
|---|---|
| Strategy simulation, pit windows, undercut/battle forecasts | Needs lap times, tyre and gap data the save does not contain |
| Tyre degradation, braking, corner analysis, track dominance, track map | Needs car telemetry and positions |
| Video synchronisation | No video source |
| ML predictions (race outcome, "fastest driver") | One save is far too small a sample; results could not be validated |
| Drag-and-drop dashboard builder | Adds persistence and layout complexity without new insight for a fixed data model |
| Real-time streaming (Kinesis/kdb-style) | Data arrives as a file upload |
| User-defined formulas (ATLAS FDL-style) | Security and validation cost; the fixed parameter set covers the meaningful calculations |

## 4. What was built, and how it maps back

- `src/lib/analytics/parameters.ts`: parameter definitions (label, unit, group, provenance, formula)
  and `buildChannels()` that derives every parameter for every driver of a season; events; summary
  helpers. Tested in `tests/parameters.test.ts`.
- `src/lib/analytics/insights.ts`: season insights with minimum samples.
- `/analysis`: the workspace (parameter browser, driver bar with presets, dark console with
  synchronised panels and event lane, readout and range summary, distribution, definitions, coverage).
- Overview: season insights linking into the workspace; data coverage.
- Search: recently viewed records.
- Methodology page and `docs/ANALYTICS_METHODOLOGY.md`: every new formula.

## 5. Honesty rules applied

1. Every plotted value is measured (stored) or calculated with a published formula; nothing is
   estimated or predicted.
2. Missing inputs produce gaps, never zeros; averages skip missing values and say so.
3. Parameters without data in the current save are disabled in the browser and marked "no data".
4. Findings appear only above a minimum sample and always state that sample.
5. The workspace states which data an F1 Manager 24 save does not contain.

## 6. Extended references (Build 0.1.19)

Read in December 2026 as text (WebFetch); rendered pixels were not visible, so layout observations come
from page structure. Some pages were served as stored copies.

| Reference | What it shows (observed) | What Fusion takes | Not possible with save data |
|---|---|---|---|
| ATLAS Workbooks (github.com/thogue95/Atlas-Workbooks, HEAD cebad3b, 2022) | Three files: an ATLAS 9 workbook for iRacing oval data (binary), README, and a saved function `%Rake` = mean rear ride height − mean front ride height, with unit and display format. One page: 3 waveform charts, 7 bar graphs (tyres, ride heights, shocks), track map, info boxes, session details | Calculated parameters with unit and fixed format (already in `parameters.ts`); a session info box | Ride height, rake, tyre temperatures, shock data, track map |
| Race Engineering Center (rec-telemetry.org, manual at race-engineering-center.github.io/rec-user-manual) | Lap list grouped session → driver → stint → lap with deltas; reference lap; one colour per lap in every widget; solo/pin; lap library tree; workbooks of tabs; stacked graphs with one cursor and zoom synced across tabs; selection statistics (avg, min, max, max−min, start, end, end−start) | Range statistics, a reference entrant, fixed colours per entrant, saved views (next steps) | Lap overlays, delta-time, stint analysis |
| SciChart motorsport page and docs | Lap comparison, delta-t, linked charts, cursor with one tooltip for all series, draggable vertical slices, annotations in data coordinates | Linked cursor (done), pinned slices with a delta readout (next step) | Distance-based speed traces |
| DataSparc Oracle client (datasparc.com/oracle-client) | Marketing page only; no UI detail published. DB-tool conventions taken from JetBrains DataGrip's UI tour: object tree, tabs, result grid, status bar | Breadcrumbs and a status line are candidates | — |
| Oracle Red Bull race intelligence (blogs.oracle.com, "Max vs 100") | Live race-control dashboard from GPS and timing: maps, leaderboards, gap views, chase boards, lap charts; predictions framed as explainable | Leaderboard and position-over-rounds views (have them) | Live gaps, lap charts, predictions (project rule) |
| Oracle Red Bull Racing simulator experience (community.oracle.com) | Promotional; mentions lap data, braking points, throttle; no concrete analyses | — | All of it (needs telemetry) |
| Ansys + Red Bull Racing | Campaign page: four engineering headings (aero, cooling, materials, impact) each with one simulation image | Layout idea only: a named heading paired with one real image | CFD, thermal, structural simulation |
| Oracle SCM (oracle.com/il/scm/) | Header with global and product navigation; hero = product name, one sentence, one main action plus a text link, a video still; category row that jumps down the page; full-width module blocks with links; plain link footer | The landing page structure: name as headline, one factual sentence, two actions, a real product image, ruled capability rows with links, plain footer | — |
| fusiontipster.com/2020/04/ | WordPress archive of Oracle Cloud HCM posts, dated and tagged | Dated, tagged entries as a model for the changelog | Nothing for visual identity |

Product-site conventions compared (Linear, Grafana, Vercel, MoTeC i2, Motion Applied ATLAS): an explicit
"Open app" or "Dashboard" link in the header, documentation at `/docs`, feature blocks paired with real
screenshots, engineering pages written like a specification. Fusion follows these on its landing page.
