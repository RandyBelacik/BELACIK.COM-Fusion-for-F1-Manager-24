# UI design system

Direction since Build 0.1.131: **engineering workstation**. The application is the screen on the pit wall: petrol
black, dense, where team colours carry the data, a white plate marks what is chosen and purple the best value. Its
signature is the car: a technical drawing whose parts are controls, on the car page, the overview, the constructors page, the
import and the opening of the public site. The documentation stays the printed classification sheet: paper, black type,
tables. Titles and the slanted slab of a team take their angle and weight from the supplied wordmark.

Earlier directions and their reviews are in `docs/archive/design/`; the technical choices with sizes and measurements in
[FRONTEND_TECHNOLOGY.md](FRONTEND_TECHNOLOGY.md).

Brand: **BELACIK.COM Fusion**, subtitle "for F1 Manager 24". Fusion is the product; BELACIK.COM is the parent
brand. Since Build 0.1.22 the supplied lockups are used where they read well:

| Asset | Where | Rule |
|---|---|---|
| `public/brand/belacik-com-fusion-light.png` (1466 × 326, white BELACIK.COM, gradient FUSION) | Landing hero headline, max 560 px wide, `alt="BELACIK.COM Fusion"` | Dark surfaces only; served unoptimised to keep its edges |
| `public/brand/belacik-com-light.png` (1466 × 147, white) | Site footer, 176 px wide, "a BELACIK.COM project" | Dark surfaces only |
| `docs/assets/brand/fusion-for-f1-manager-24-{dark,light}.png` (1875 × 625) | README, switched by the GitHub theme through the `#gh-light-mode-only` / `#gh-dark-mode-only` fragments | Not used on the site |

Inside the application the brand stays the name set in type (`layout/Wordmark`): at the rail's 44 px height
the two-line lockup would be unreadable. The lockups are never recoloured, cropped, stretched or placed on
paper. The favicon (`src/app/icon.svg`) is a plain "F", a typographic placeholder rather than a mark.

## Surfaces

| Surface | Where | Look |
|---|---|---|
| Application, dark (default) | `[data-shell="app"]` | Canvas #0B1114, panes #111A1F, headers and controls #1A262C, sunken #070B0D |
| Application, light | `html[data-look="light"]` | The paper of the public site: canvas #F2F4F6, panes white. Not an inversion; every colour has its own light value |
| Documentation, about | `app/(site)` | Light tokens |
| Site header, landing hero and tour, footer | `data-theme="dark"` on a section | The dark tokens inside the light page |

`lib/appearance.ts` holds look (dark, light, system), accent (five), density of tables and motion. A short script in the
document head applies them before the first paint, so nothing flashes. The dark tokens sit inside `@media screen`, so
printouts use the light values. Variables that are built from other variables (`--section`, `--row-hover`,
`--matrix-base`, `--chevron`) are re-declared per surface, because a `var()` resolves where it is declared.

## Information architecture

Route groups keep every URL: `src/app/(site)` is the public site (landing `/`, documentation `/docs/*`, project page
`/about`) with its own header and footer, `src/app/(app)` is the application, and `src/app/(report)` holds the
printable season report on white paper. Navigation is defined once in `layout/nav.ts` (`APP_NAV`, `DATA_NAV`,
`SITE_NAV`) and drives the left rail, the mobile sheet, the breadcrumbs and the command menu.

The application uses a **left rail** (`layout/app-shell.tsx`) that lists every page, one level under its group, like
Grafana or DataGrip. Below 1024 px it becomes a sheet opened from the top bar. The **top bar** holds the breadcrumbs
(group, page, then the driver, constructor or race), the career and season in view, and search. The chosen season is
carried from page to page in the address (`lib/context.ts`), so a drill-down from a season stays in it.

| Group | Pages |
|---|---|
| Championship | Overview `/dashboard`, Seasons `/seasons`, Calendar and results `/races`, Drivers `/drivers`, Constructors `/teams` |
| Analysis | Analysis workspace `/analysis`, Qualifying `/qualifying`, Reliability `/reliability`, Compare drivers and constructors `/compare/*`, Career states `/career` |
| Operations | Car engineering `/car`, Contracts and market, Finances, Car development, Facilities, Pit crews (`/paddock/*`) |
| Data | Import a save, Data explorer, Field coverage, Import history, Workspace and careers (`/data/*`), Appearance and charts `/settings` |

Detail pages (season, race, driver, constructor) open on a summary and keep the rest in tabs whose names are the
question they answer. The tab is part of the address.

Active item: elevated fill, full-strength text and a 2 px marker in the brand magenta on the left. Icons:
lucide-react, 16 px, stroke 1.75, one distinct icon per page (they identify pages in the rail), never
decorative.

## Tokens (`src/app/globals.css`, Tailwind 4 `@theme static`)

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg` / `bg-2` | #0B1114 / #070B0D | #F2F4F6 / #FFFFFF | Canvas / sunken |
| `panel` / `elevated` / `selected` | #111A1F / #1A262C / #17343D | #FFFFFF / #EEF0F3 / #E3F0F5 | Panes / headers, controls, hover / selected rows |
| `line` / `line-strong` / `control` | #24333B / #425660 / #708691 | #DDE1E6 / #C5CBD3 / #7F8894 | Hairlines / outlines / borders of inputs (3:1) |
| `fg` / `fg-2` / `fg-3` | #EDF2F3 / #B7C4C9 / #93A4AC | #14181D / #4A5360 / #5F6875 | Text levels |
| `plate` / `plate-ink` | #EDF2F3 / #0B1114 | #14181D / #FFFFFF | What is chosen: tab, segment, part, primary button. One per group |
| `accent` | #58C7E0 (Ice) | #0D6F86 | Interaction only: links, focus, sliders. The visitor may choose Blue, Green, Amber or Coral |
| `best` | #B9A3FF | #6A3FC8 | The single best value in a comparable set (`.best`) |
| `brand` | #F04CC0 | #B5179E | "Fusion" in the wordmark and the active navigation marker, nothing else |
| `pos` / `warn` / `neg` | #7CC47F / #E2A54A / #F2836F | #2F7A3A / #8F5A00 / #C2341F | Status only |
| `heat-1` … `heat-5`, `div-*` | #18242A … #476672 | #E3F0F5 … #4B9DB6 | Shade of a value within its column; stronger = higher |
| `gold` / `silver` / `bronze` | #E3B341 / #C8D4E4 / #D6925F | darker equivalents | Medals as text and marks. Chips use `medal-1` to `medal-3`, the same metals in both looks under dark figures |

Contrast is checked with axe-core on 37 addresses in both looks (see [TESTING.md](TESTING.md)). Radius: 2 px for controls,
3 px for panes, 4 px for floating layers. Only menus and dialogs cast a shadow. The only gradients are the shading of the car.

## Typography

**Archivo** (Google Fonts, variable, width axis 62–125, self-hosted by `next/font`) is the only text
family; width is the hierarchy. Condensed (`.display`, `font-stretch: 78%`) for page titles, figures and
headline numbers; normal width for UI and body. Page and panel titles (`h1`, `h2` with `.display`) use the heavy
italic (weight 800), the cut of "BELACIK" in the brand lockup, so the application is recognisable without the image;
figures stay upright. **JetBrains Mono** only for identifiers and timing
values in dense analysis views: driver codes in the analysis workspace, file names, import ids. Tables show full
names without codes; lap times and gaps use Archivo with tabular figures (`.num`). Sizes: 11 px
(captions, column headers) · 12 · 13 (UI and table body) · 15 · 24–32 (titles, figures) · 52–96
(landing headline). Labels and headers are sentence case; nothing is set in uppercase except data such
as driver codes. Geist was dropped (and its npm package removed).

## Data presentation rules

- **Best value in purple** (timing-screen convention): `src/lib/analytics/best.ts` defines it once. In a
  comparable set the best present value by the metric's direction is `.best`; ties are all best; missing
  values are never best; nothing is highlighted when fewer than two values exist, when all are equal, or when more
  than three entrants making up a third of the set share the value. Used in
  comparison matrices (ties judged at the shown precision), head-to-head counts, the qualifying best lap and
  the fastest-lap marker. Finishing positions use the podium tones instead (P1 gold, P2 silver, P3 bronze),
  the same rule in tables, podium lists and form rows.
- **Team colours, checked**: `resolveSeriesColors()` (`src/lib/color.ts`) keeps a team colour as long as it is ΔE 15 (OKLab) from
  every line chosen before it, and 8 under simulated protanopia and deuteranopia. A teammate, or a team that looks like an
  earlier one, takes the palette colour farthest from all lines of the chart, so adding a line never recolours the
  others. `teamColor()` returns a value for each look: at least 3:1 on white and on the dark panes. Comparison pages resolve the colours once on
  the server, so the picker chips, the metric matrix key and every chart agree. No dashed lines (a dash
  reads as a forecast).
- **Categorical palette** (`charts/palette.ts`): `#338ced #e76624 #00a888 #e8d36a #7dcff2 #806870
  #f8a8b8 #70c828`. Every pair, not only neighbours, is at least ΔE 16.2 apart and 7.7 under simulated
  protanopia and deuteranopia (the first five, the most an analysis shows: 19.3 and 12.7); all reach 3:1 on the
  pane colour and none is close to the brand magenta. `tests/color.test.ts` checks this.
- **Charts, as they come** (`charts/style.ts`): solid 1 px gridlines, no markers at rest (a value with gaps on both
  sides keeps a dot so it cannot disappear), lines labelled at their end instead of a legend, axis names
  that state the unit, animation off under reduced motion; the right margin is sized to the longest end
  label and labels are spread to a 13 px gap inside the plot. Points-per-round bars are thin, carry their
  value and distinguish a zero-point finish (stub) from a round without a result (hollow circle). Events
  in the analysis lane differ by shape and slot (win gold dot, podium ring, pole diamond, fastest lap purple
  triangle, sprint win ring diamond), so several events in one round sit side by side.
- **Missing is never zero**: missing values render "—" in tables and gaps in charts.
- **Provenance**: measured vs calculated is shown by wording and by fill (filled vs outlined tag), so it
  does not depend on colour.
- **Demo labelling**: a persistent notice at the lower edge of every application page while the fictional demo career is in view, and a
  "Demo" badge in lists that mix it with real careers.
- **Sample and source on the panel**: a panel names how many races its figure rests on and whether it is stored by the
  game or calculated. Below the smallest sample the panel says why it is empty.

## Charts belong to the reader

Every chart that the interface draws can be changed and taken away. The tools are icons in the head of the chart: values as a table,
look, export, full screen, and *whole range* once zoomed. The settings of a drawn chart stand in the top layer at the right edge (on a
phone over the lower half, with the chart scrolled above them), so opening them moves nothing on the page. The pointer moves a
cursor and does not light up lines that were not chosen.

| | Drawn charts (`ChartFrame`, ECharts) | Charts made of rows (`Panel chart="…"`, HTML) |
|---|---|---|
| Colours | Per driver and constructor, for every chart at once: picker, HEX, presets, back to the original | One colour of the marks, where they share one |
| Marks | Line width and style, line, step or bars, points and their size, area, opacity | Size of the marks |
| Frame | Background, grid and its colour and style, both axes, axis labels, legend place, value labels, tooltip, text size, height | Row height, text size |
| Kept | Own settings per chart on top of the settings for all charts; saved looks by name | Per chart |
| PNG | 1, 2 or 4 times the size; dark, light, transparent for dark or light pages; title and legend optional | The same |

A setting that would do nothing for a chart is not offered (no bars for positions, no area for gaps). A colour with too little
contrast is used but the panel says so. Settings are read strictly: unknown keys, sizes outside their limits and anything
that is not a HEX colour are dropped. The picture is not a screenshot: the chart is drawn again as SVG with the fonts inside,
so it is sharp at every size and nothing is cut off. Its subtitle and file name add the driver, constructor and season of the page when
the title lacks them, and its legend explains the shapes of events.

## The car

`components/car/car-drawing.tsx` holds one plan and one side elevation on the same axis, drawn for Fusion after the main dimensions
of the 2022 to 2025 rules. No model, texture or livery of the game or of a team is used, and the page says that the shape is the
same for everyone. Nine areas are parts of the game; tyres and cockpit can be selected and say that nothing is stored.

Every statement carries its origin in a tag: *Game value*, *Calculated value*, *Real-world explanation*, *Not directly
measurable*, *Conversion unavailable*. There is no *Estimated value*, because nothing is estimated.

## Motion

Motion confirms a change and is never needed to understand it: the plate slides to the chosen tab, parts leave along the axis they
are mounted on (320 ms), a part of the outline is painted when its import stage has finished (240 ms), menus fade in
(100 ms). Nothing loops except the mark of a running stage; nothing counts up. `prefers-reduced-motion` or *Motion: Off* removes it.

## Earlier directions

Build 0.1.16–0.1.19 used a light theme with values from Oracle JET 21.1.1 Redwood (warm greys, teal,
Geist). Build 0.1.20 replaced it after the audit in `docs/archive/design/VISUAL_AUDIT.md`; the brand red
was kept until Build 0.1.28 and then gave way to the magenta of the supplied lockup. Builds 0.1.20 to 0.1.99 used
graphite panes with outlined controls.

## Versioning

`Build 0.1.N`, where N is the number of changes listed in `CHANGELOG.md` (`scripts/build-number.mjs`, exposed by
`next.config.ts` as `NEXT_PUBLIC_BUILD_VERSION`/`NEXT_PUBLIC_BUILD_SHA`). Without a changelog it is `0.1.dev`.
Shown at the bottom of the application rail and in the site footer.

## Components (`src/components`)

| Component | Notes |
|---|---|
| `layout/app-shell` | Left rail (all pages, Data group, documentation, build number, shortcuts), top bar with breadcrumbs and search, mobile sheet. Only real routes (`layout/nav.ts`) |
| `site/SiteTopBar`, `site/SitePublicFooter`, `site/DocsNav`, `site/prose` | Public site: paper header with "Open the app", dark three-column footer (product, documentation, project incl. GitHub and Instagram), documentation sidebar and text blocks |
| `layout/PageHeader` | Title band: title, one line of scope, figures on the right, actions; tabs stand on its lower edge |
| `layout/ProfileHero`, `FormChips` | Entity header for drivers and teams: slanted slab in the team colour, name, facts row; form as a row of positions (win in purple, retirement in red, no fills) |
| `analysis/LinkedStandings` | Season page: drivers' standings table linked to the points chart (tick a row to draw it, hover a row to emphasise its line) |
| `race/race-summary` | Top three as a short classification list (no podium steps), race facts (pole, fastest lap, most places gained) and headline numbers, shared by the overview and the race page |
| `layout/FixtureBanner` | "Demo career" notice, shown whenever the fictional career is in view |
| `ui/Panel` | Pane with four levels: primary (the answer of the page), secondary, bare, well. The footer names source and sample |
| `ui/Badge`, `FixtureBadge`, `StatusBadge` | Status semantics |
| `ui/misc` | TeamSwatch, PositionCell, EmptyState, ButtonLink, Skeleton and PageSkeleton (shaped like a page), Explain |
| `.field`, `.field-sm` | One style for inputs and selects: elevated fill, `control` border, chevron per surface, 1 px accent focus ring; 32 px and 28 px |
| `layout/context-bar`, `ui/EntityPicker`, `analysis/state-picker` | Career and season in view, drivers or constructors to compare, two dates to compare. All write to the address |
| `tables/stat-table`, `tables/metric-matrix`, `tables/sortable` | Data tables with sticky headers, sortable columns (`aria-sort`), notes under a column header |
| `tables/DataGrid` | Long browsable lists (drivers, constructors, driver market): toolbar with search, select filters, toggles, result count, column chooser, compact/comfortable rows and CSV export of the rows and columns on screen; the body scrolls inside the panel so the header stays visible; column and density choices persist in localStorage per grid |
| `tables/ResultsMatrix` | Season results grid, drivers × rounds: outcome tints (winner, second, third, points, classified, retired), bold = pole, italic = fastest lap, superscript = sprint finish in the points; sticky driver column; every cell has a text description for screen readers |
| `layout/CommandMenu` | Global search (Ctrl/⌘+K or `/`) over pages, seasons, races, drivers and constructors of the workspace (`/api/search`), ARIA combobox with arrow-key navigation; keyboard shortcuts dialog (`?`, `g` + letter) |
| `charts/ChartFrame`, `charts/round-chart` | Frame with the tools, keyboard cursor and zoom; lines and bars over rounds with end labels and gaps for missing rounds |
| `charts/panel-tools`, `charts/export-menu`, `charts/look-panel` | Look and export, loaded when opened |
| `car/CarStage`, `car/CarTop`, `car/CarSide`, `car/PartIcon` | The drawing with labels as buttons, the two views, icons of the parts |
| `dashboard/*` | Calendar strip, title fight, constructors' bars, own car |
| `race/SeasonRibbons`, `team/Garage` | Winners of a season as cells in team colours; constructors as cars |
| `ui/popover` | Small panel under a button, and `Segmented` for one choice out of a few |
| `app/analysis/workspace` | Analysis workspace: parameter browser (search, groups, provenance badge, definition on demand, max 4), driver bar (chips, add, presets: top 3, top 5, teammates; max 5), one ECharts instance holding a grid per parameter plus an event lane (linked axis pointer, one tooltip readout for every driver and parameter, inside + slider zoom on all panels, ←/→/Home/End move the cursor), readout table (at cursor / range summary), parameter definitions. Selection lives in the URL (`?d=`, `?p=`) |
| `analysis/SeasonInsights` | Findings of a season with their sample, each opening the page that proves it |
| `layout/RecordVisit` | Remembers record pages in localStorage for "Recently viewed" in search; only entries that exist in the current workspace's search index are shown |
| `ui/tabs` | Tabs as links: the panel is part of the address, works without script and with the back button |
| `charts/rows` | Row charts in HTML instead of a canvas: bars, dumbbells (two values), strips (distribution), grid to finish. Text stays selectable, and rows stack in narrow containers |
| `explorer/*` | Data explorer: table tree, records, inspector, changes, SQL |
| `data/import-report` | Report of an import: states found, checks, tables not known |
| `report/*` | Print button and layout of the season report; `.report-table` holds the print rules |
| `driver/*`, `team/*`, `race/*` | One view per tab of the detail pages |

## Interaction patterns and where they come from

The analysis workspace (research in `docs/archive/research/motorsport-software-analysis.md`) takes principles,
not looks, from engineering tools: ATLAS (parameter browser, calculated parameters, synchronised
cursor across displays, summary over a range, event markers), Grafana (shared crosshair and zoom,
dashboard state in the URL, panel → detail links) and RaceWatch (one environment where standings,
qualifying, race results and events sit on one time axis). The Data explorer adds the record inspector of
database tools (DBeaver, Datasette): a record opens beside the table, and its references are links.

The grid and search follow patterns of Oracle's data-heavy products rather than copying any of them:
the APEX Interactive Grid (search field, column chooser, row count and download in one toolbar above
the grid) and the Redwood table pattern (toolbar above the table, filters as controls rather than
hidden menus, sticky header). Features that need write access (inline editing, saved reports, bulk
actions) were evaluated and left out, because the app only reads a save: offering them would be
controls without a function. The season results grid follows the convention of encyclopaedia season
tables, which the F1 Manager community tool DatabaseEditor also uses for its season review (used as
inspiration only; no code taken).

Keyboard: Ctrl/⌘+K or `/` search, `?` shortcuts list, `g` then o/s/r/d/t/a/p/c/i/h jumps to a section (h = documentation).
Shortcuts are ignored while typing in a field and never use single letters without the `g` prefix, so
they do not collide with screen-reader quick keys in browse mode.

## States

Every data view has a skeleton (Suspense fallback), an empty state with a next action (the driver
comparison suggests starting pairs from the standings), and error handling (`app/error.tsx`,
`not-found.tsx`, plain pages with links back into the app). Import lists its stages with their real state and time, can be cancelled
until the data are sent, and ends as imported, duplicate, cancelled or failed at a named stage.

## Accessibility

Skip link, visible focus ring, `aria-current` on navigation, labelled controls, `aria-live` result
counts, `role="img"` + labels on charts, reduced-motion support. Dialogs use the native `<dialog>`
element (focus trapping and Escape handled by the browser). Matrix tints on the dark panes were computed with the WCAG
formula: body text 7.1:1 or more, the small sprint numbers 4.5:1 or more.
