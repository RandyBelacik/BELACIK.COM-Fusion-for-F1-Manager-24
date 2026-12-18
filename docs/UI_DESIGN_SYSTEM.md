# UI design system

Direction: a light enterprise analytics product in the style of Oracle's Redwood design language
(warm greys, white surfaces, a dark warm header band, teal for interaction, one brand red used
sparingly), so the data reads like a business report rather than a template dashboard. Team colours
are the only saturated colours in the data; status colours only signal status.

Brand: **BELACIK.COM Fusion**, subtitle "F1 Manager 24". Text wordmark (`layout/Wordmark`) with the
logo mark (`LogoMark`: a brand-red rounded square with a slanted white "F" and a darker lower corner);
app icon `src/app/icon.svg` uses the same mark. The signature decorative element is a contour pattern of
racing lines (`public/pattern-lines.svg`), used as a CSS mask so it takes the colour of the surface it
sits on (section colour on title bands, white on dark heroes).

## Identity and surfaces (visual elevation release)

Redwood's public material describes the language as "organic and human" and image-led; Oracle's
product pages pair large dark or photographic hero areas with calm white content and warm off-white
tiles (#FCFBFA). Only the marketing HTML of oracle.com could be studied (no CSS access), so the
surfaces below are our own interpretation, built on the Redwood tokens.

| Surface | Class | Use |
|---|---|---|
| Canvas | `body` | Warm grey with two very faint radial tints (section colour top right, teal bottom left) |
| Title band | `.title-band` | Standard page header: white to 5 % section tint, 3 px section-coloured top rule, racing-line pattern on the right |
| Dark hero | `.hero` | Signature surface for the overview, driver and team identity (`layout/ProfileHero`), 404 and error pages: warm dark gradient, glow in `--hero-glow` (brand red by default, the team colour on profiles), white pattern at 14 % |
| Glass card | `.glass` | Secondary cards on a dark hero (season progress, next race, form, line-up) |
| Panel | `.panel`, `.panel-link` | Content surfaces; `.panel-link` lifts 1 px with a stronger shadow on hover for clickable cards |
| Icon chip | `.icon-chip` | Section icon on a 10 % tint of the section colour |

Section colours: every top-level section has its own accent (`SECTION_COLORS` in `layout/nav.ts`),
exposed as the CSS variable `--section` by the header, so sections are recognisable without changing
the shared layout. All pass 4.5:1 on white (computed): Overview #C74634 (4.82), Seasons #245D63 (7.44),
Races #A35A10 (5.21), Drivers #0E7297 (5.42), Teams #317A45 (5.25), Paddock #6C3FB5 (6.96), Compare
#83401E (7.73), Data #4E4137 (9.84), About #514C47. The section colour appears in the title-band rule,
eyebrows, panel title ticks, icon chips, active tabs and meters; links and buttons stay teal.

## Motion

Durations and easings come from the Redwood theme (`oj-redwood.css` in `@oracle/oraclejet` 21.1.1):
100–500 ms, ease-out `cubic-bezier(0, 0, 0.2, 1)` and ease-in-out `cubic-bezier(0.4, 0, 0.2, 1)`, as
`--ease-out` / `--ease-in-out`. Used for: panels and heroes rising in (300 ms), menus and dialogs popping
in (150 ms), bars growing from zero, the navigation underline, a pending bar under a navigation link
while its page loads (`useLinkStatus`), card lift on hover and a 2 % press on buttons. Charts animate in
700 ms with a cubic ease-out. `prefers-reduced-motion: reduce` turns all of it off.

## Palette source

Values were taken from the Redwood theme of Oracle JET, the CSS variables file
`oj.redwood.cssvars.settings.css` in the npm package `@oracle/oraclejet` 21.1.1 (neutral ramp
`--oj-palette-neutral-rgb-*`, brand teal ramp, danger/warning/success, and the twelve data-visualisation
colours `--oj-palette-dvt-rgb-1..12`). Oracle's own font (Oracle Sans) is proprietary and is not used;
Geist stays. The brand red #C74634 is Oracle's red, used only for the logo mark, the active navigation
underline and title eyebrows.

## Tokens (`src/app/globals.css`, Tailwind 4 `@theme`)

| Token | Value | Use |
|---|---|---|
| `bg` / `panel` / `elevated` | #F5F4F2 / #FFFFFF / #F1EFED | Canvas / panels / table headers, hover, controls |
| `line` / `line-strong` | #E4E1DD / #CFCAC4 | Hairlines / control borders |
| `fg` / `fg-2` / `fg-3` | #161513 / #514C47 / #6F6964 | Primary / secondary / muted text |
| `band` / `band-2` | #312D2A / #3A3632 | Header band / its hover |
| `accent` | #0E7297 | Links, interaction, primary button, rating bars, best value in a column |
| `brand` | #C74634 | Logo mark, active navigation, eyebrow |
| `pos` / `warn` / `neg` | #3F6E1B / #965509 / #C2341F | Status only (income, caution, expense/DNF) |
| `cyan` | #6C3FB5 | Fastest lap (purple, as in timing screens) |
| `gold` / `silver` / `bronze` | #9A7400 / #66707B / #94562A | P1–P3 position tints |

Contrast (WCAG 2.2 relative luminance, computed): muted text #6F6964 is 5.41:1 on white and 4.92:1 on
the canvas; accent 5.42:1; warn 5.83:1; neg 5.52:1; pos 6.07:1; white on the header band 13.64:1. All
meet the 4.5:1 AA minimum for normal text. Light team colours (e.g. Haas white) are darkened towards
warm grey by `onLight()` in `src/lib/color.ts` so they stay visible on white.

Radius 2/4/6 px, a 1 px border plus a soft two-layer shadow on panels (`--shadow-panel`, `--shadow-raised`
for hover and menus). Gradients are limited to surfaces (heroes, title bands, panel headers, the
primary button) and never carry data. Headings use weight
800 like Redwood. Charts (`components/charts/echart.tsx`) use the same greys and the Redwood DVT palette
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
| `layout/SiteHeader`, `layout/SubNav`, `layout/SiteFooter` | Dark header band with top navigation (Overview, Seasons, Races, Drivers, Teams, Analysis, Paddock, Compare, Data); Paddock, Compare and Data have tabs; footer shows the build number. Only real routes (`layout/nav.ts`) |
| `layout/PageHeader` | Title band: section icon chip, eyebrow, title, a labelled facts row (`meta`) instead of "A · B · C" strings, actions |
| `layout/ProfileHero`, `FormChips` | Dark identity band for drivers and teams: team-colour glow and edge, outlined racing number or initials as a watermark, facts row, form chips or line-up card |
| `race/race-summary` | Podium steps, race facts (pole, fastest lap, most places gained) and headline numbers, shared by the overview and the race page |
| `layout/FixtureBanner` | Shown whenever fictional fixture data exists |
| `ui/Panel`, `ui/Stat`, `ui/StatStrip` | Surfaces and KPI rows |
| `ui/Badge`, `FixtureBadge`, `StatusBadge` | Status semantics |
| `ui/misc` | TeamSwatch, PositionCell, EmptyState, ButtonLink, Skeleton/PageSkeleton (shaped like a page: title band, KPI row, table rows), Explain |
| `.field`, `.field-dark` | One style for inputs and selects: custom chevron, teal focus ring, dark variant for heroes |
| `ui/SeasonSelect`, `ui/EntityPicker`, `ScopeSelect`, `SourceSelect` | URL-state controls (shareable views) |
| `tables/standings`, `tables/metric-matrix`, `tables/sortable` | Data tables with sticky headers, sortable columns (`aria-sort`) |
| `tables/DataGrid` | Long browsable lists (drivers, constructors, driver market): toolbar with search, select filters, toggles, result count, column chooser, compact/comfortable rows and CSV export of the rows and columns on screen; the body scrolls inside the panel so the header stays visible; column and density choices persist in localStorage per grid |
| `tables/ResultsMatrix` | Season results grid, drivers × rounds: outcome tints (winner, second, third, points, classified, retired), bold = pole, italic = fastest lap, superscript = sprint finish in the points; sticky driver column; every cell has a text description for screen readers |
| `layout/CommandMenu` | Global search (Ctrl/⌘+K or `/`) over pages, seasons, races, drivers and constructors of the workspace (`/api/search`), ARIA combobox with arrow-key navigation; keyboard shortcuts dialog (`?`, `g` + letter) |
| `charts/*` | ECharts wrappers with a shared theme: progression lines (teammates dashed), grouped bars, per-round bars, balance step lines, horizontal ranking bars, ratings radar |
| `ui/meter` | Meter (rating bar), LevelPips (facility level), FactList (labelled values) |
| `app/analysis/workspace` | Analysis workspace: parameter browser (search, groups, provenance badge, definition on demand, max 4), driver bar (chips, add, presets: top 3, top 6, teammates; max 6), the dark console with one ECharts instance holding a grid per parameter plus an event lane (linked axis pointer, one tooltip readout for every driver and parameter, inside + slider zoom on all panels, ←/→/Home/End move the cursor), readout table (at cursor / range summary), finishing-position box plot of the zoomed range, parameter definitions. Selection lives in the URL (`?d=`, `?p=`) |
| `analysis/SeasonInsights`, `analysis/CoveragePanel` | Overview findings with their sample, each opening the workspace on its drivers and parameters; data-coverage bars (rounds holding each kind of data) |
| `layout/RecordVisit` | Remembers record pages in localStorage for "Recently viewed" in search; only entries that exist in the current workspace's search index are shown |
| `extended/*` | Driver, team and race sections for the extended save data; render nothing for careers without it |

## Interaction patterns and where they come from

The analysis workspace (research in `docs/research/motorsport-software-analysis.md`) takes principles,
not looks, from engineering tools: ATLAS (parameter browser, calculated parameters, synchronised
cursor across displays, summary over a range, event markers), Grafana (shared crosshair and zoom,
dashboard state in the URL, panel → detail links) and RaceWatch (one environment where standings,
qualifying, race results and events sit on one time axis). The console is the only dark working surface
outside the heroes: dense multi-series charts read better on it, and it reuses the warm charcoal of the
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

Keyboard: Ctrl/⌘+K or `/` search, `?` shortcuts list, `g` then o/s/r/d/t/a/p/c/i jumps to a section.
Shortcuts are ignored while typing in a field and never use single letters without the `g` prefix, so
they do not collide with screen-reader quick keys in browse mode.

## States

Every data view has a skeleton (Suspense fallback), an empty state with a next action (the driver
comparison suggests starting pairs from the standings), and error handling (`app/error.tsx`,
`not-found.tsx`, both on the dark hero with links back into the app). Import shows pending, success (per-entity counts and
warnings), duplicate and failure (with details) states.

## Accessibility

Skip link, visible focus ring, `aria-current` on navigation, labelled controls, `aria-live` result
counts, `role="img"` + labels on charts, reduced-motion support. Dialogs use the native `<dialog>`
element (focus trapping and Escape handled by the browser). Matrix tints were computed with the WCAG
formula against the text colours: body text 12.5:1 or more, the small sprint numbers 5.8:1 or more.
