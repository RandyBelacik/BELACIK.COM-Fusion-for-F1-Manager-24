# UI design system

Direction: a light enterprise analytics product in the style of Oracle's Redwood design language
(warm greys, white surfaces, a dark warm header band, teal for interaction, one brand red used
sparingly), so the data reads like a business report rather than a template dashboard. Team colours
are the only saturated colours in the data; status colours only signal status.

Brand: **BELACIK.COM Fusion**, subtitle "F1 Manager 24". Text wordmark (`layout/Wordmark`) with a
small brand-red square; app icon `src/app/icon.svg`. The one decorative element is a contour pattern of
racing lines (`public/pattern-lines.svg`) behind page titles.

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

Radius 2/4/6 px, a 1 px border plus a barely visible shadow on panels, no gradients. Headings use weight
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
| `layout/SiteHeader`, `layout/SubNav`, `layout/SiteFooter` | Dark header band with top navigation (Overview, Seasons, Races, Drivers, Teams, Paddock, Compare, Data); Paddock, Compare and Data have tabs; footer shows the build number. Only real routes (`layout/nav.ts`) |
| `layout/PageHeader` | Title band: eyebrow, title, a labelled facts row (`meta`) instead of "A · B · C" strings, actions |
| `layout/FixtureBanner` | Shown whenever fictional fixture data exists |
| `ui/Panel`, `ui/Stat`, `ui/StatStrip` | Surfaces and KPI rows |
| `ui/Badge`, `FixtureBadge`, `StatusBadge` | Status semantics |
| `ui/misc` | TeamSwatch, PositionCell, EmptyState, ButtonLink, Skeleton/PageSkeleton, Explain |
| `ui/SeasonSelect`, `ui/EntityPicker`, `ScopeSelect`, `SourceSelect` | URL-state controls (shareable views) |
| `tables/standings`, `tables/metric-matrix`, `tables/sortable` | Data tables with sticky headers, sortable columns (`aria-sort`) |
| `charts/*` | ECharts wrappers with a shared theme: progression lines (teammates dashed), grouped bars, per-round bars, balance step lines, horizontal ranking bars, ratings radar |
| `ui/meter` | Meter (rating bar), LevelPips (facility level), FactList (labelled values) |
| `extended/*` | Driver, team and race sections for the extended save data; render nothing for careers without it |

## States

Every data view has a skeleton (Suspense fallback), an empty state with a next action, and error
handling (`app/error.tsx`, `not-found.tsx`). Import shows pending, success (per-entity counts and
warnings), duplicate and failure (with details) states.

## Accessibility

Skip link, visible focus ring, `aria-current` on navigation, labelled controls, `aria-live` result
counts, `role="img"` + labels on charts, reduced-motion support.
