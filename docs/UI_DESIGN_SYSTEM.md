# UI design system

Direction: a light enterprise analytics product in the style of Oracle's Redwood design language
(warm greys, white surfaces, a dark warm header band, teal for interaction, one brand red used
sparingly), so the data reads like a business report rather than a template dashboard. Team colours
are the only saturated colours in the data; status colours only signal status.

Brand: **BELACIK.COM Fusion**, subtitle "for F1 Manager 24". There is **no logo symbol**: the brand is
the product name set in type (`layout/Wordmark`): "BELACIK.COM" in Geist 600 with +0.02 em tracking,
"Fusion" in 400, and the dot in brand red as the only accent. The favicon (`src/app/icon.svg`) is a
plain white "F" on the header charcoal, a typographic placeholder rather than a mark.

## Product design overhaul (Build 0.1.19)

The design was reviewed against the brief "professional software, not AI-generated" with five research
and audit reports (UI/UX references incl. Oracle SCM, information architecture, data visualisation,
motorsport tools, data inventory). Removed: radial background tints, gradient header and rainbow strip,
gradient title bands with a racing-line pattern, dark heroes with glows, glass cards with blur,
outlined watermark numbers, icon chips, a progress ring, hover lift and animated entry of every panel,
gradient buttons, panel headers and table headers, ten per-section colours. What replaced them:

| Surface | Class / component | Use |
|---|---|---|
| Canvas | `body` | Flat warm grey #F5F4F2 |
| Page header | `layout/PageHeader` | On the canvas, 22–24 px semibold title, muted eyebrow, facts row, 1 px bottom rule |
| Profile header | `layout/ProfileHero` | Light, 4 px team-colour rule on the left, name, facts row, form chips |
| Panel | `.panel` | White, 1 px border, no shadow; `.panel-link` only darkens the border on hover |
| Floating layers | menus, dialogs | The only surfaces with a shadow (`--shadow-raised`) |
| Console | `.console` | The analysis workspace's dark working surface, flat #211F1D |

One interaction accent (teal #0E7297, exposed as `--section` for the components that use it); colour
otherwise carries data only (team colours, chart series, status, podium). Brand red appears only in the
wordmark dot and as the 2 px active marker in the navigation.

## Information architecture

Route groups keep every URL: `src/app/(site)` is the public site (landing `/`, documentation `/docs`,
`/docs/methodology`, `/docs/data`, project page `/about`) with its own header and footer;
`src/app/(app)` is the application with the product header. Navigation is defined once in
`layout/nav.ts` (`APP_NAV`, `DATA_NAV`, `SITE_NAV`) and drives the header menus, the mobile sheet, the
section tabs (`layout/SubNav`) and the command menu:

| Group | Pages |
|---|---|
| Championship (menu + tabs) | Overview `/dashboard`, Seasons `/seasons`, Calendar and results `/races` |
| Drivers | `/drivers` |
| Constructors | `/teams` |
| Analysis (menu + tabs) | Analysis workspace `/analysis`, Compare drivers, Compare constructors |
| Operations (menu + tabs) | Contracts and market, Finances, Car development, Facilities, Pit crews (`/paddock/*`) |
| Data (utility menu, right) | Import a save, Import history, Workspace and sources |
| Docs (utility link, right) | `/docs` |

Group items open a click menu (icon, label, one-line description; Escape and outside click close it)
instead of jumping to an arbitrary first child. One active style: 2 px brand bar under the top item,
2 px left bar in menus and the mobile sheet, a neutral underline on tabs. Two levels at most.

Icons: lucide-react only, 16 px (14 px inline), stroke 1.75, `currentColor`, used in menus and buttons,
never as decoration on cards.

## Motion

Durations and easings come from the Redwood theme (`oj-redwood.css` in `@oracle/oraclejet` 21.1.1):
100–500 ms, ease-out `cubic-bezier(0, 0, 0.2, 1)` and ease-in-out `cubic-bezier(0.4, 0, 0.2, 1)`, as
`--ease-out` / `--ease-in-out`. Used only where motion explains something: menus and dialogs opening
(150 ms), bars growing from zero, a pending bar under a navigation link while its page loads
(`useLinkStatus`) and colour transitions on hover. Content does not move in on navigation and nothing
lifts on hover. Charts animate in 700 ms with a cubic ease-out. `prefers-reduced-motion: reduce` turns
all of it off.

## Palette source

Values were taken from the Redwood theme of Oracle JET, the CSS variables file
`oj.redwood.cssvars.settings.css` in the npm package `@oracle/oraclejet` 21.1.1 (neutral ramp
`--oj-palette-neutral-rgb-*`, brand teal ramp, danger/warning/success, and the twelve data-visualisation
colours `--oj-palette-dvt-rgb-1..12`). Oracle's own font (Oracle Sans) is proprietary and is not used;
Geist stays. The brand red #C74634 is Oracle's red, used only for the wordmark dot and the active
navigation marker.

## Tokens (`src/app/globals.css`, Tailwind 4 `@theme`)

| Token | Value | Use |
|---|---|---|
| `bg` / `panel` / `elevated` | #F5F4F2 / #FFFFFF / #F1EFED | Canvas / panels / table headers, hover, controls |
| `line` / `line-strong` | #E4E1DD / #CFCAC4 | Hairlines / control borders |
| `fg` / `fg-2` / `fg-3` | #161513 / #514C47 / #6F6964 | Primary / secondary / muted text |
| `band` / `band-2` | #312D2A / #3A3632 | Header band / its hover |
| `accent` | #0E7297 | Links, interaction, primary button, rating bars, best value in a column |
| `brand` | #C74634 | Wordmark dot, active navigation marker |
| `pos` / `warn` / `neg` | #3F6E1B / #965509 / #C2341F | Status only (income, caution, expense/DNF) |
| `cyan` | #245D63 | Fastest lap and sprint markers (dark teal; was purple, which clashed with team colours) |
| `gold` / `silver` / `bronze` | #9A7400 / #66707B / #94562A | P1–P3 position tints |

Contrast (WCAG 2.2 relative luminance, computed): muted text #6F6964 is 5.41:1 on white and 4.92:1 on
the canvas; accent 5.42:1; warn 5.83:1; neg 5.52:1; pos 6.07:1; white on the header band 13.64:1. All
meet the 4.5:1 AA minimum for normal text. Light team colours (e.g. Haas white) are darkened towards
warm grey by `onLight()` in `src/lib/color.ts` so they stay visible on white.

Radius 2/4/6 px, 1 px borders; no shadow on panels (`--shadow-panel: none`), `--shadow-raised` only
for menus and dialogs. No gradients. Headings use weight 600, numbers in KPI rows 22 px semibold. Charts (`components/charts/echart.tsx`) use the same greys and the Redwood DVT palette
(`components/charts/palette.ts`) when an entrant has no team colour.

## Typography

Geist Sans everywhere, with tabular figures (`.num`) for numbers so columns align. Geist Mono only for
identifiers: driver codes, file names, hashes, slugs. Labels and table headers are sentence case (no
uppercase letter-spaced labels).

## Versioning

`Build 0.1.N`, where N is the commit count of the built commit (`scripts/build-number.mjs`, exposed by
`next.config.ts` as `NEXT_PUBLIC_BUILD_VERSION`/`NEXT_PUBLIC_BUILD_SHA`). On Vercel's shallow clone the
script unshallows from the public repository, then falls back to the GitHub API, then to `0.1.dev`.
Shown in the site footer.

## Components (`src/components`)

| Component | Notes |
|---|---|
| `layout/SiteHeader`, `layout/SubNav`, `layout/SiteFooter` | App header band with grouped menus (see Information architecture), Data menu, Docs link and search; tabs per group; compact footer with build number and documentation links. Only real routes (`layout/nav.ts`) |
| `site/SiteTopBar`, `site/SitePublicFooter`, `site/DocsNav`, `site/prose` | Public site: header with "Open the app", three-column footer (product, documentation, project incl. GitHub and Instagram), documentation sidebar and text blocks |
| `layout/PageHeader` | Page title on the canvas: eyebrow, title, description, a labelled facts row (`meta`), actions |
| `layout/ProfileHero`, `FormChips` | Light header for drivers and teams: team-colour left rule, facts row, form chips or line-up card |
| `analysis/LinkedStandings` | Season page: drivers' standings table linked to the points chart (tick a row to draw it, hover a row to emphasise its line) |
| `race/race-summary` | Podium steps, race facts (pole, fastest lap, most places gained) and headline numbers, shared by the overview and the race page |
| `layout/FixtureBanner` | Shown whenever fictional fixture data exists |
| `ui/Panel`, `ui/Stat`, `ui/StatStrip` | Surfaces and KPI rows |
| `ui/Badge`, `FixtureBadge`, `StatusBadge` | Status semantics |
| `ui/misc` | TeamSwatch, PositionCell, EmptyState, ButtonLink, Skeleton/PageSkeleton (shaped like a page: header, KPI row, table rows), Explain |
| `.field`, `.field-dark` | One style for inputs and selects: custom chevron, teal focus ring, dark variant for the analysis console |
| `ui/SeasonSelect`, `ui/EntityPicker`, `ScopeSelect`, `SourceSelect` | URL-state controls (shareable views) |
| `tables/standings`, `tables/metric-matrix`, `tables/sortable` | Data tables with sticky headers, sortable columns (`aria-sort`) |
| `tables/DataGrid` | Long browsable lists (drivers, constructors, driver market): toolbar with search, select filters, toggles, result count, column chooser, compact/comfortable rows and CSV export of the rows and columns on screen; the body scrolls inside the panel so the header stays visible; column and density choices persist in localStorage per grid |
| `tables/ResultsMatrix` | Season results grid, drivers × rounds: outcome tints (winner, second, third, points, classified, retired), bold = pole, italic = fastest lap, superscript = sprint finish in the points; sticky driver column; every cell has a text description for screen readers |
| `layout/CommandMenu` | Global search (Ctrl/⌘+K or `/`) over pages, seasons, races, drivers and constructors of the workspace (`/api/search`), ARIA combobox with arrow-key navigation; keyboard shortcuts dialog (`?`, `g` + letter) |
| `charts/*` | ECharts wrappers with a shared theme: progression lines (teammates dashed), grouped bars, per-round bars, balance step lines, horizontal ranking bars, ratings radar |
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
qualifying, race results and events sit on one time axis). The console is the only dark working surface: dense multi-series charts read better on it, and it reuses the warm charcoal of the
header band (`.console`) with team colours passed through `onDark()`; tables and definitions around it
stay light.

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
element (focus trapping and Escape handled by the browser). Matrix tints were computed with the WCAG
formula against the text colours: body text 12.5:1 or more, the small sprint numbers 5.8:1 or more.
