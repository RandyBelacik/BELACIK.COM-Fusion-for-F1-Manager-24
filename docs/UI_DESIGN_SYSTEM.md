# UI design system

Direction: an engineering tool, not a marketing dashboard. Dark, dense, precise; colour carries meaning.

## Tokens (`src/app/globals.css`, Tailwind 4 `@theme`)

| Token | Value | Use |
|---|---|---|
| `bg` / `bg-2` | #080B10 / #0D121A | App background / sidebar, inputs |
| `panel` / `elevated` | #111923 / #17212D | Panels / hover, selected, controls |
| `line` / `line-strong` | #1F2A37 / #2B3846 | Hairlines / control borders |
| `fg` / `fg-2` / `fg-3` | #F1F4F8 / #8D9AAA / #5D6A79 | Primary / secondary / muted text |
| `accent` | #3685FF | Interaction, selection, active navigation |
| `cyan` | #42C8D5 | Data highlight (best value, fastest lap) |
| `pos` / `warn` / `neg` | #36C98F / #E8B45C / #EF626C | Status only (success, fixture/caution, error/DNF) |
| `gold` / `silver` / `bronze` | — | P1–P3 position tints |

Radii are small (2–6 px); no gradients or heavy shadows; 1 px borders separate surfaces.

## Typography

Geist Sans for UI text, Geist Mono with tabular figures (`.num`) for every number, code, lap time and
identifier so columns align. Labels use small uppercase "eyebrow" text.

## Components (`src/components`)

| Component | Notes |
|---|---|
| `layout/Sidebar` | Persistent sections (Overview, Championship, People & Teams, Analytics, Data Management, System); only real routes; collapsible on mobile |
| `layout/PageHeader` | Eyebrow, title, description, actions |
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
