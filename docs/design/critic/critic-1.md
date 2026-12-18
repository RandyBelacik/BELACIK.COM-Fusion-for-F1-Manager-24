# Independent design critique, round 1 (Build 0.1.19 "r3" screens)

Reviewer: independent design critic, not involved in the build. Basis: all 52 r3 screenshots (desktop, full-page, mobile), the baseline set for comparison, and source checks of `globals.css`, `components/ui/misc.tsx`, `layout/app-shell.tsx`, `tables/*`.

## Summary verdict

A real jump from the baseline. The left rail, the graphite workspace, condensed Archivo titles, tabular figures and the purple "best value" rule turn a SaaS website into something that reads as a tool. The race classification, qualifying table and the season results grid are close to professional. The rest is let down by things a design lead would catch in a 10-minute review: teammates drawn in the same blue so two comparison charts can't be read, chart labels clipped at the right edge, panels with large empty areas, five identical dead-end pages in a 14-item nav, the "Fixture" badge repeated on every row, and the same "bold title / grey subtitle" panel used for everything. The audit's own goals are only partly met: #4 (single lead figure) and #9 (badge noise) are not delivered.

## Scorecard

| Category | Weight | Score | Justification |
|---|---|---|---|
| Visual identity | 15 | 6.5 | The graphite canvas, one teal accent and the red wordmark dot hang together. But it is a capable generic dark dashboard: nothing in the app says "timing screen" apart from the purple best value. The landing's black band plus white "classification sheet" works. |
| Typography | 10 | 7.0 | Condensed Archivo titles and KPI figures give it a voice, and tabular numbers align well (races_475, dashboard standings). Weak points: grey mono driver codes (`MAR`, `VAL`) on every row match the "monospace for small data labels" tell. Lap times and gaps are also mono. Docs/About H1s use a non-condensed face, and much 11–12 px secondary text is low contrast. |
| Layout and composition | 15 | 6.0 | The rail and breadcrumb bar are good. Panels don't size to their content: "Season by season" on drivers_430 and teams_265 is about 60% empty, as are "Driver contribution" on compare_teams, the Form guide and Data coverage on the dashboard, and the analysis left column (about 900 px dead below Data coverage). Panel heights and header baselines are mismatched in the dashboard's bottom row. The race summary on races_475 has a large blank top band. |
| Navigation and IA | 10 | 7.0 | One persistent rail listing every view is the right call, and groups are sensible. But nav labels and page titles disagree: Import a save → "Import data", Workspace and sources → "Data sources", Compare constructors → "Team comparison", the "Compare teams" button vs "Compare constructors". Breadcrumbs are inconsistent ("Drivers" has no group, the driver detail has no entity crumb). 5 of 14 rail items lead to the same empty state in the demo. |
| Data presentation | 15 | 6.0 | Classification, qualifying (purple pole), results heat grid and the box plot are strong. Serious defects: on compare_drivers, Marrow and Valcourt are both blue, so "Results count" and "Average positions" bars and the legend can't be told apart. End labels are clipped ("Halcyon Racing 30:", "Takumi Racing" cut off). Labels collide (Brenna/Quiroga, the bottom cluster on constructors' progression). Default ECharts blue bars on drivers and teams detail. Event glyphs (win vs podium dot) are nearly identical. |
| Component consistency | 10 | 6.5 | Fields, buttons and tables share tokens. But P1 is gold in tables and purple in the podium panel. Silver is indistinguishable from plain text on dark, so 1 and 3 are coloured and 2 is not. Danger actions come in two styles (outlined red button vs plain "Delete" text). The Fixture badge changes size between pages. Provenance tags use a dashed border for "Calculated", which reads like a placeholder. |
| Interaction design | 10 | 6.5 | There is a global `:focus-visible` ring, field hover, focus and disabled states, `aria-sort`, `aria-current`, Ctrl K, a shared cursor and arrow keys in analysis, and reduced motion is respected. Missing: row selection or inspection in tables (database-client standard), no hover state on panels except links, and the mobile nav cuts "Pit crews" in half with no scroll cue and hides the Data group. |
| Originality | 10 | 5.5 | The purple best value is the one memorable idea. Everything else is the SaaS card kit in dark mode: every block is a rounded 1 px panel with a bold title and grey subtitle, opened by a 6-up KPI strip ("Retirements 12" survived). There are numbered 1/2/3 callouts and steps on the landing, the "Fixture" chip appears about 25 times on the drivers list, and team-colour tick bars sit before every name in every table. |
| Landing page | 5 | 6.5 | Huge wordmark plus a real 1:1 screenshot is honest and confident. The numbered callout discs sit on top of the UI they describe (they cover "MAR P1" and "Calculated"). The CTAs float right, bottom-aligned to the paragraph, as if they belong to nothing. The "Read a season like a timing sheet" thumbnails are unreadably small. The mono route paths used as link labels look like developer notes. |

**Weighted overall: 6.35 / 10** (97.5 + 70 + 90 + 70 + 90 + 65 + 65 + 55 + 32.5 = 635 / 100). Target 9.0 with no category below 8: not met. Every category is below 8.

## Five weakest areas and fixes

1. **Series colour for teammates and comparisons (Data presentation, P0).** `resolveSeriesColors()` keeps the team hue for both teammates, so on compare_drivers the two series are identical blue. In the bar charts there are no line styles, so the chart fails outright.
   - Fix: when two selected entities share a team colour, give the second a lighter tint plus a pattern or outline for bars and a different marker for lines, or fall back to the `SERIES_COLORS` categorical palette for every comparison view (`charts/palette.ts`, compare drivers page).
   - Put the value labels inside the bars and drop the legend there.
2. **Clipped and colliding chart labels (Data presentation, P0).**
   - Set `grid.right` from the measured longest end label (or truncate the name and keep the value) in the shared line-chart option builder.
   - Run label de-collision (ECharts `labelLayout: { moveOverlap: 'shiftY' }`) on the season and constructor progression charts.
   - Replace the default thick blue bars on drivers and teams detail with thin team-colour bars, value labels on top, no y-axis, and race names on hover.
   - Fix the copy on drivers_430, which describes "a flat line… a hollow marker" on a bar chart.
3. **Panels that don't fit their content (Layout, P1).**
   - Stop forcing equal row heights (`items-stretch` grids). Let "Season by season" and "Driver contribution" collapse to content, or merge "Driver contribution" into the Season table as a stacked bar column.
   - On analysis, make the left column sticky with internal scroll, or move Data coverage into a collapsible footer, so the parameter list and the charts share the viewport and the 900 px void goes away.
   - On races_475, align the podium, the pole/fastest-lap block and the stats to the top. Remove the empty band.
4. **Template sameness and badge noise (Originality, P1).**
   - Drop the per-row `Fixture` badges in DataGrid. The banner and the source column already say it; keep one badge in the page header.
   - Drop the "Development fixture (fictional data)" eyebrow and the duplicate career line. The dashboard currently says "fixture" four times above the fold.
   - Deliver audit #4: one lead figure (leader + gap, with a sparkline) and a single ruled line of secondaries. Remove "Retirements".
   - Give the primary content a non-panel treatment: the standings table full-bleed with no card on Overview, and sections separated by rules instead of boxes.
   - Make "Calculated" provenance a solid muted tag, not dashed.
5. **Naming, empty Operations pages and position colours (IA and consistency, P1).**
   - Make each nav label in `nav.ts` match its page H1 exactly. Pick "Constructors" or "Teams" and use it everywhere.
   - Show the full breadcrumb, including the entity name, on detail pages.
   - When the active source has no extras, render the five Operations items in the rail as dimmed with a "Needs a real save" hint, instead of five identical dead pages.
   - In `PositionCell`, use one podium rule across the app (gold/silver/bronze where silver is actually distinguishable on dark, e.g. `#b8c4d6` against the `fg` white), and use the same rule in the dashboard podium.

## Plain answers

- **Professional software a company would ship?** The tables and results views, almost. As a whole, not yet: the comparison-chart failure and clipped labels would not pass QA at a real company.
- **Still looks AI-generated?** Yes, in specific places:
  - the uniform title/subtitle panel on every block;
  - the 6-up KPI strip;
  - the numbered disc callouts and the 1/2/3 steps on the landing;
  - mono grey micro-codes on every row;
  - repeated chips (Fixture, Completed on every calendar row);
  - identical empty states copied across five routes.
- **Trust it as a serious analytics tool?** The methodology and provenance work earns trust; the visual bugs undermine it. A viewer who sees two identical blue bars on a comparison page stops trusting the numbers.
- **What would a senior product designer change first?** Fix the comparison colours and chart clipping. Then remove every repeated badge and eyebrow. Then let content, not equal-height cards, define the layout of the Overview and detail pages.

## Bugs and visual defects

1. compare_drivers: both drivers are the same blue in the legend, the bars and the progression lines.
2. compare_teams and seasons_233: end label "Halcyon Racing 30:" is clipped. On constructors' progression, "Brightwater Motorsport"/"Takumi Racing 0" overlap and are cut. The "R8" axis label collides with the labels.
3. seasons_233: the drivers' standings table "Gap" column is clipped at the right panel edge.
4. drivers_430: the chart description doesn't match the chart type (it describes lines and markers on a bar chart).
5. Landing hero screenshot: callout discs 1 and 2 cover UI text ("MAR P1", "Calculated").
6. m_dashboard: KPI rows 2–3 are indented about 48 px more than row 1, which looks like a leftover separator padding. "Halcyon Rac…" and "38% of races with a know…" are truncated (the latter also on desktop).
7. m_nav: "Pit crews" is cut by the sticky footer, the Data group is hidden, and there is no scroll affordance.
8. m_analysis: the chart legend crowds the panel title.
9. m_landing: "Source on GitHub" is indented about 12 px relative to the buttons.
10. Podium colours: P1 is gold in tables and purple in the podium panel. P2 "silver" reads as plain white.
11. Dashboard bottom row: panel header heights differ (Constructors' has no subtitle), and the Form guide has about 110 px of empty space.
12. compare_drivers: the tie "Average finish 2.6 / 2.6" highlights only one side, while the "Podiums 5/5" and "Best finish P1/P1" ties highlight neither.
13. Data sources: the danger action is an outlined button in one place and plain text ("Delete") in the table.
14. Fixture badge size differs between pages (dashboard eyebrow vs calendar/finances title).
15. Analysis events lane: the win and podium glyphs are nearly identical white dots, and some glyphs look doubled (R6 BRE, R7–R8 MAR).
16. Docs/About use a different H1 face and size from the app and the landing hero.
