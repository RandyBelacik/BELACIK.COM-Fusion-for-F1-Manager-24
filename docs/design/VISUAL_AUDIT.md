# Visual audit and redesign direction (Build 0.1.19 → 0.1.20)

Baseline: 24 screens of Build 0.1.19 (demo fixture, 1440 × 900), reviewed by five specialist reviews
(art direction, UX, design system, frontend, data visualisation; full reports in `docs/design/team/`).
This document consolidates them. It is deliberately blunt.

## Verdict on the baseline

The app read as **a website wrapped around a database client**. The tables were the most professional part;
the frame around them was template: a centred 1440 px column, header dropdowns that hid 11 of 14 pages and a
tab strip that repeated them, a 100–150 px title block on every page, a website footer inside the tool, the
same white rounded box for every kind of content, and the demo career name printed two or three times per page.
The light warm-grey look was exactly the "flat white/grey minimalism" the brief rejects, and the one dark surface
(the analysis console) sat inside a light page, so the product had two personalities.

## Findings

| # | What is wrong | Why it reads as unprofessional | What professional software does | Fix in 0.1.20 |
|---|---|---|---|---|
| 1 | Two navigations for one hierarchy: header dropdowns plus a sub-tab strip with the same links | Most destinations hidden; the user cannot see the product's scope | ATLAS, Grafana, DataGrip, Linear: one persistent left rail listing every view | Left rail with all pages; group tabs removed |
| 2 | Every page opens with eyebrow, badge, 24–26 px title, subtitle, sometimes a progress bar (100–150 px) | Marketing-page rhythm inside a tool; data starts below the fold | One compact header row; context lives in a top bar | Breadcrumb bar plus a single-row page header |
| 3 | Same white 6 px card with "bold title / grey subtitle" for charts, tables, podiums and help text | The SaaS card kit; no hierarchy between content types | Panes divided by 1 px rules, toolbars inside panes | Flat panes on a dark canvas, 4 px radius, header row as a toolbar |
| 4 | KPI strip of 5–6 equal boxes, some trivial ("Retirements 12") | Default dashboard opener | Few figures, ranked by importance, inline | One lead figure and secondary figures in one ruled row |
| 5 | Pastel gold/silver/bronze podium blocks with decorative heights; pastel form chips | Toy infographics; heights encode nothing | Classification as a table | Ranked list; form as plain positions |
| 6 | Default ECharts: legend on top repeating end labels, ring on every point, dashed gridlines, teammates dashed | Chart-library defaults; dashed lines read as forecasts | Direct labels, quiet grid, markers only where needed | New chart system (section below) |
| 7 | Fixture team colours collide (Halcyon vs Aurex identical for protanopes; three cyans) | Lines cannot be told apart | Colour check per chart, fallback palette | `resolveSeriesColors()` with ΔE check |
| 8 | Geist at one weight everywhere; six different page-title sizes; 147 hand-picked text sizes | Type with no voice and no scale | A deliberate family and a fixed scale | Archivo (width axis) + JetBrains Mono for identifiers; fixed scale |
| 9 | Badge noise: fixture badge beside titles, boxed status tags, a pill on all 13 parameters | When everything has a badge nothing stands out | Status as text, colour only for exceptions | Quieter tags; provenance as a small mark |
| 10 | Landing: shrunken hero screenshot, fact row, links ending in arrows, "01/02/03", middle-dot footer | Every AI-landing tell at once | A product page that shows the product at readable size | Rebuilt landing (section below) |
| 11 | Hard-coded light colours in charts and components (`#514c47`, `#fbfaf9`, white mixes) | Theme cannot change; inconsistent hovers | Tokens only | Token-driven dark theme, hex values removed |
| 12 | Empty Operations pages: five identical dead-end cards saying "Import the save again" (wrong for the demo) | Dead ends with wrong advice | Explain what is missing and why | Honest empty state naming the missing data |
| 13 | Disabled primary button at 50 % teal; delete styled like copy | States look broken or unmarked | Neutral disabled fill; danger style | Normalised button states |
| 14 | Motion: bars grow, menus scale, skeleton shimmer loops | Decorative motion | Motion only as feedback | Grow, scale and shimmer removed |

Not adopted: the brief mentions showcasing "database editing". The application has no editing feature (it is a
read-only analytics tool by design), so nothing about editing is shown or added.

## Direction: "timing screen and classification sheet"

The two artefacts every race weekend produces give the two surfaces:

- **The application is the timing screen**: a dark graphite workspace (`#171B21` canvas, `#1C2128` panes), dense,
  team colours carry the data, one cyan accent for interaction only.
- **The public site is the classification sheet**: white paper, black type, tables, no decoration, with one dark
  band where the product itself is shown.
- **One memorable element in the app:** the best value in a comparable column is set in purple, as on a timing
  screen (rule defined once in `src/lib/analytics/best.ts`).
- **One memorable element on the landing:** the product name at display size, then a hard cut into a full-width dark
  band holding a real 1:1 screenshot of the analysis workspace with numbered callouts.

Design system details: `docs/UI_DESIGN_SYSTEM.md`. Skills used: `docs/design/SKILLS.md`.
Critic reviews and scores: `docs/design/CRITIC_REVIEW.md`.
