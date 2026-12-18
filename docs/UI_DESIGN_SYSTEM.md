# UI design system

Direction since Build 0.1.20: **timing screen and classification sheet**. The two artefacts every race
weekend produces give the product its two surfaces. The application is the pit-wall timing screen: a dark
graphite workspace, dense, where team colours carry the data and purple marks the best value. The public
site (landing, documentation, project page) is the printed classification sheet: white paper, black type,
tables, nothing decorative, opening with a graphite band (brand lockup, then the product itself). The reasoning, the
audit of the previous build and the five specialist reports are in `docs/design/` (`VISUAL_AUDIT.md`,
`team/`), the independent reviews in `docs/design/CRITIC_REVIEW.md`.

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
| Application | `app/(app)/layout.tsx` sets `data-theme="dark"` | Canvas #171B21, panes #1C2128, table headers and controls #232932, rail and top bar #12161B |
| Public site | `app/(site)` (default tokens) | Canvas #F2F4F6, paper #FFFFFF, ink #14181D |
| Landing hero and showcase band, site footer | `data-theme="dark"` on a section | The application tokens inside the light page |
| Analysis console | `.console` | One step deeper than the panes (#13171C) |

The dark tokens are re-declared under `[data-theme="dark"]` inside `@media screen`, so printouts use the
light values. Variables that are built from other variables (`--section`, `--row-hover`,
`--matrix-base`, `--chevron`) are re-declared there too, because a `var()` resolves where it is declared.

## Information architecture

Route groups keep every URL: `src/app/(site)` is the public site (landing `/`, documentation `/docs`,
`/docs/methodology`, `/docs/data`, project page `/about`) with its own header and footer;
`src/app/(app)` is the application. Navigation is defined once in `layout/nav.ts` (`APP_NAV`, `DATA_NAV`,
`SITE_NAV`) and drives the left rail, the mobile sheet, the breadcrumbs and the command menu.

The application uses a **left rail** (232 px, `layout/app-shell.tsx`) that lists every page, one level
under its group, like Grafana or DataGrip, instead of header dropdowns plus a tab strip that repeated
them. Below 1024 px the rail becomes a sheet opened from the top bar. The **top bar** (44 px) holds the
breadcrumbs (group, then page, then the entity on detail pages, set by `layout/entity-crumb`) and search.
Page titles use the same words as the rail. When no career in the workspace holds operations data, the
Operations group is muted with "Needs a real save" (the pages still open and explain why). Build number,
documentation and the shortcuts list sit at the bottom of the rail; there is no footer inside the tool.

| Group | Pages |
|---|---|
| Championship | Overview `/dashboard`, Seasons `/seasons`, Calendar and results `/races` |
| Drivers | `/drivers` |
| Constructors | `/teams` |
| Analysis | Analysis workspace `/analysis`, Compare drivers, Compare constructors |
| Operations | Contracts and market, Finances, Car development, Facilities, Pit crews (`/paddock/*`) |
| Data | Import a save, Import history, Workspace and sources |

Active item: elevated fill, full-strength text and a 2 px brand-red marker on the left. Icons:
lucide-react, 16 px, stroke 1.75, one distinct icon per page (they identify pages in the rail), never
decorative.

## Tokens (`src/app/globals.css`, Tailwind 4 `@theme static`)

| Token | Application (dark) | Site (light) | Use |
|---|---|---|---|
| `bg` / `bg-2` | #171B21 / #13171C | #F2F4F6 / #FFFFFF | Canvas / sunken (console) |
| `panel` / `elevated` / `selected` | #1C2128 / #232932 / #22333C | #FFFFFF / #EEF0F3 / #E3F0F5 | Panes / headers, controls, hover / selected rows |
| `line` / `line-strong` / `control` | #2B323C / #3C4552 / #606A7A | #DDE1E6 / #C5CBD3 / #7F8894 | Hairlines / pane outlines / input borders (3:1 rule) |
| `fg` / `fg-2` / `fg-3` / `fg-disabled` | #E6E9ED / #B4BCC7 / #97A1AE / #6B7584 | #14181D / #4A5360 / #5F6875 / #A2A9B2 | Text levels |
| `accent` | #4FB6D2 | #0F7A93 | Interaction only: links, focus, active controls |
| `accent-fill` / `-hover` | #1A7A96 / #17738E | #0F7A93 / #0C667B | Primary button (white text 4.9:1 / 5.4:1) |
| `best` | #B9A3FF | #6A3FC8 | The single best value in a comparable set (`.best`) |
| `brand` | #E25A45 | #C74634 | Wordmark dot, active navigation marker; never text |
| `pos` / `warn` / `neg` | #7CC47F / #E2A54A / #F2836F | #2F7A3A / #8F5A00 / #C2341F | Status only |
| `gold` / `silver` / `bronze` | #E3B341 / #C8D4E4 / #D6925F | darker equivalents | P1–P3 as filled medal chips with dark text (`podiumChip()` in `ui/misc`); other positions recede to `fg-3` |

Contrast was computed with the WCAG 2.x formula for every text token on every dark surface (canvas,
panel, elevated, selected): the lowest is muted text on a selected row, 4.99:1; full tables in
`docs/design/team/03-design-system.md`. Radius: 4 px for panes and controls, 6 px for floating layers,
2 px for tags; pills are not used. No gradients; only menus and dialogs cast a shadow.

## Typography

**Archivo** (Google Fonts, variable, width axis 62–125, self-hosted by `next/font`) is the only text
family; width is the hierarchy. Condensed (`.display`, `font-stretch: 78%`) for page titles, figures and
headline numbers; normal width for UI and body. **JetBrains Mono** only for identifiers and timing
values in dense analysis views: driver codes in the analysis workspace, file names, import ids. Tables show full
names without codes; lap times and gaps use Archivo with tabular figures (`.num`). Sizes: 11 px
(captions, column headers) · 12 · 13 (UI and table body) · 15 · 24–32 (titles, figures) · 52–96
(landing headline). Labels and headers are sentence case; nothing is set in uppercase except data such
as driver codes. Geist was dropped (and its npm package removed).

## Data presentation rules

- **Best value in purple** (timing-screen convention): `src/lib/analytics/best.ts` defines it once. In a
  comparable set the best present value by the metric's direction is `.best`; ties are all best; missing
  values are never best; nothing is highlighted when fewer than two values exist or all are equal. Used in
  comparison matrices (ties judged at the shown precision), head-to-head counts, the qualifying best lap and
  the fastest-lap marker. Finishing positions use the podium tones instead (P1 gold, P2 silver, P3 bronze),
  the same rule in tables, podium lists and form rows.
- **Team colours, checked**: `resolveSeriesColors()` (`src/lib/color.ts`) uses team colours when every pair of
  teams in a chart is at least ΔE 15 apart (OKLab) and 8 apart under simulated protanopia and
  deuteranopia; otherwise the whole chart switches to the categorical palette and says so under the
  chart. Teammates also switch the chart to the palette when it has a colour for every series (a lighter
  tint of one hue is too weak to compare two drivers); only crowded charts (more series than palette
  colours) keep the team hue with the second driver lighter. Comparison pages resolve the colours once on
  the server, so the picker chips, the metric matrix key and every chart agree. No dashed lines (a dash
  reads as a forecast).
- **Categorical palette** (`charts/palette.ts`): `#338ced #e76624 #00a888 #d28e05 #e24d8b #0aac23
  #9887ef #eb6263`, validated on the pane colour with the data-visualisation palette checker (all ≥ 3:1,
  worst adjacent ΔE 21.1 normal, 10.1 deutan).
- **Charts** (`charts/echart.tsx`): solid 1 px gridlines, no markers at rest (a value with gaps on both
  sides keeps a dot so it cannot disappear), lines labelled at their end instead of a legend, axis names
  that state the unit, animation off under reduced motion; the right margin is sized to the longest end
  label and labels are spread to a 13 px gap inside the plot. Points-per-round bars are thin, carry their
  value and distinguish a zero-point finish (stub) from a round without a result (hollow circle). Events
  in the analysis lane differ by shape and slot (win gold dot, podium ring, pole diamond, fastest lap purple
  triangle, sprint win ring diamond), so several events in one round sit side by side.
- **Missing is never zero**: missing values render "—" in tables and gaps in charts.
- **Provenance**: measured vs calculated is shown by wording and by fill (filled vs outlined tag), so it
  does not depend on colour.
- **Fixture labelling**: a persistent banner on every application page while demo data exists, a badge in
  each page header, and per-row badges only in lists that mix fixture and real careers.

## Motion

Only as feedback: menus and dialogs fade in over 100 ms, a pending line under a rail item while its page
loads, colour transitions on hover (100 ms). No growing bars, no scaling menus, no looping skeleton
shimmer, nothing moves in on navigation. Charts animate for 300 ms unless reduced motion is requested;
`prefers-reduced-motion: reduce` turns everything off.

## Earlier directions

Build 0.1.16–0.1.19 used a light theme with values from Oracle JET 21.1.1 Redwood (warm greys, teal,
Geist). Build 0.1.20 replaced it after the audit in `docs/design/VISUAL_AUDIT.md`; the brand red is the
one value kept.

## Versioning

`Build 0.1.N`, where N is the commit count of the built commit (`scripts/build-number.mjs`, exposed by
`next.config.ts` as `NEXT_PUBLIC_BUILD_VERSION`/`NEXT_PUBLIC_BUILD_SHA`). On Vercel's shallow clone the
script unshallows from the public repository, then falls back to the GitHub API, then to `0.1.dev`.
Shown at the bottom of the application rail and in the site footer.

## Components (`src/components`)

| Component | Notes |
|---|---|
| `layout/app-shell` | Left rail (all pages, Data group, documentation, build number, shortcuts), top bar with breadcrumbs and search, mobile sheet. Only real routes (`layout/nav.ts`) |
| `site/SiteTopBar`, `site/SitePublicFooter`, `site/DocsNav`, `site/prose` | Public site: paper header with "Open the app", dark three-column footer (product, documentation, project incl. GitHub and Instagram), documentation sidebar and text blocks |
| `layout/PageHeader` | One compact block: context line, condensed title, optional one-line description, facts inline on the right, actions |
| `layout/ProfileHero`, `FormChips` | Entity header for drivers and teams: team-colour rule, condensed name, facts row; form as a row of positions (win in purple, retirement in red, no fills) |
| `analysis/LinkedStandings` | Season page: drivers' standings table linked to the points chart (tick a row to draw it, hover a row to emphasise its line) |
| `race/race-summary` | Top three as a short classification list (no podium steps), race facts (pole, fastest lap, most places gained) and headline numbers, shared by the overview and the race page |
| `layout/FixtureBanner` | Shown whenever fictional fixture data exists |
| `ui/Panel`, `ui/Stat`, `ui/StatStrip` | Panes; figures in condensed type in a ruled row (no boxes), the first one larger (`lead`) |
| `ui/Badge`, `FixtureBadge`, `StatusBadge` | Status semantics |
| `ui/misc` | TeamSwatch, PositionCell, EmptyState, ButtonLink, Skeleton/PageSkeleton (shaped like a page: header, KPI row, table rows), Explain |
| `.field`, `.field-sm` | One style for inputs and selects: elevated fill, `control` border, chevron per surface, 1 px accent focus ring; 32 px and 28 px |
| `ui/SeasonSelect`, `ui/EntityPicker`, `ScopeSelect`, `SourceSelect` | URL-state controls (shareable views) |
| `tables/standings`, `tables/metric-matrix`, `tables/sortable` | Data tables with sticky headers, sortable columns (`aria-sort`) |
| `tables/DataGrid` | Long browsable lists (drivers, constructors, driver market): toolbar with search, select filters, toggles, result count, column chooser, compact/comfortable rows and CSV export of the rows and columns on screen; the body scrolls inside the panel so the header stays visible; column and density choices persist in localStorage per grid |
| `tables/ResultsMatrix` | Season results grid, drivers × rounds: outcome tints (winner, second, third, points, classified, retired), bold = pole, italic = fastest lap, superscript = sprint finish in the points; sticky driver column; every cell has a text description for screen readers |
| `layout/CommandMenu` | Global search (Ctrl/⌘+K or `/`) over pages, seasons, races, drivers and constructors of the workspace (`/api/search`), ARIA combobox with arrow-key navigation; keyboard shortcuts dialog (`?`, `g` + letter) |
| `charts/*` | ECharts wrappers with a shared dark theme: progression lines (end labels, checked team colours), grouped bars, per-round bars, balance step lines, horizontal ranking bars, ratings radar |
| `ui/meter` | Meter (rating bar), LevelPips (facility level), FactList (labelled values) |
| `app/analysis/workspace` | Analysis workspace: parameter browser (search, groups, provenance badge, definition on demand, max 4), driver bar (chips, add, presets: top 3, top 6, teammates; max 6), the dark console with one ECharts instance holding a grid per parameter plus an event lane (linked axis pointer, one tooltip readout for every driver and parameter, inside + slider zoom on all panels, ←/→/Home/End move the cursor), readout table (at cursor / range summary), finishing-position box plot of the zoomed range, parameter definitions. Selection lives in the URL (`?d=`, `?p=`) |
| `analysis/SeasonInsights`, `analysis/CoveragePanel` | Overview findings as a table with their sample, each opening the workspace on its drivers and parameters; data-coverage bars (rounds holding each kind of data) |
| `layout/RecordVisit` | Remembers record pages in localStorage for "Recently viewed" in search; only entries that exist in the current workspace's search index are shown |
| `extended/*` | Driver, team and race sections for the extended save data; render nothing for careers without it |

## Interaction patterns and where they come from

The analysis workspace (research in `docs/research/motorsport-software-analysis.md`) takes principles,
not looks, from engineering tools: ATLAS (parameter browser, calculated parameters, synchronised
cursor across displays, summary over a range, event markers), Grafana (shared crosshair and zoom,
dashboard state in the URL, panel → detail links) and RaceWatch (one environment where standings,
qualifying, race results and events sit on one time axis). Since Build 0.1.20 the whole application is dark; the console sits one step deeper than the panes
around it, and team colours pass through `teamColor()` (`onDark()`).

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
`not-found.tsx`, plain pages with links back into the app). Import shows pending, success (per-entity counts and
warnings), duplicate and failure (with details) states.

## Accessibility

Skip link, visible focus ring, `aria-current` on navigation, labelled controls, `aria-live` result
counts, `role="img"` + labels on charts, reduced-motion support. Dialogs use the native `<dialog>`
element (focus trapping and Escape handled by the browser). Matrix tints on the dark panes were computed with the WCAG
formula: body text 7.1:1 or more, the small sprint numbers 4.5:1 or more.
