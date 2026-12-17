# UI design system

Direction: a timing-sheet style data tool, not a template admin dashboard. Neutral graphite surfaces
so that team colours are the only strong colours in the data; one brand accent; little explanatory
filler text (definitions live on `/about`).

Brand: **BELACIK.COM Fusion**, subtitle "for F1 Manager 24". Text wordmark (`layout/Wordmark`), the dot
in "BELACIK.COM" in the accent colour; app icon `src/app/icon.svg`.

## Tokens (`src/app/globals.css`, Tailwind 4 `@theme`)

| Token | Value | Use |
|---|---|---|
| `bg` / `bg-2` | #0B0B0C / #0F0F11 | App background / inputs |
| `panel` / `elevated` | #131315 / #1B1B1E | Panels / hover, selected, controls |
| `line` / `line-strong` | #232327 / #323238 | Hairlines / control borders |
| `fg` / `fg-2` / `fg-3` | #ECECEE / #9D9DA6 / #67676F | Primary / secondary / muted text |
| `accent` | #FF6B1A | Brand, interaction, active navigation, primary button |
| `cyan` | #5AC8D8 | Data highlight (best value, fastest lap) |
| `pos` / `warn` / `neg` | #3FBF86 / #E3B04F / #EC5B5B | Status only (success, fixture/caution, error/DNF) |
| `gold` / `silver` / `bronze` | — | P1–P3 position tints |

Radius 4 px; no gradients or heavy shadows; 1 px borders separate surfaces. Chart colours in
`components/charts/echart.tsx` use the same values.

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
| `layout/SiteHeader`, `layout/SubNav`, `layout/SiteFooter` | Top navigation (Overview, Seasons, Races, Drivers, Teams, Compare, Data); Compare and Data have tabs; footer shows the build number. Only real routes (`layout/nav.ts`) |
| `layout/PageHeader` | Optional context line, title, description, actions |
| `layout/FixtureBanner` | Shown whenever fictional fixture data exists |
| `ui/Panel`, `ui/Stat`, `ui/StatStrip` | Surfaces and KPI rows |
| `ui/Badge`, `FixtureBadge`, `StatusBadge` | Status semantics |
| `ui/misc` | TeamSwatch, PositionCell, EmptyState, ButtonLink, Skeleton/PageSkeleton, Explain |
| `ui/SeasonSelect`, `ui/EntityPicker`, `ScopeSelect`, `SourceSelect` | URL-state controls (shareable views) |
| `tables/standings`, `tables/metric-matrix`, `tables/sortable` | Data tables with sticky headers, sortable columns (`aria-sort`) |
| `charts/*` | ECharts wrappers with a shared theme: progression lines (teammates dashed), grouped bars, per-round bars |

## States

Every data view has a skeleton (Suspense fallback), an empty state with a next action, and error
handling (`app/error.tsx`, `not-found.tsx`). Import shows pending, success (per-entity counts and
warnings), duplicate and failure (with details) states.

## Accessibility

Skip link, visible focus ring, `aria-current` on navigation, labelled controls, `aria-live` result
counts, `role="img"` + labels on charts, reduced-motion support.
