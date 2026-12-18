# Independent design critique, round 2 (Build 0.1.19 "r5" screens)

Reviewer: independent design critic, not involved in the build. Basis: all 52 r5 screenshots (desktop viewport, full page, iPhone 13), compared with r3 and critic-1.md. Source checks: `components/layout/app-shell.tsx`, `app/globals.css`, `components/ui/misc.tsx`, `app/(app)/(analysis)/analysis/workspace.tsx`, `analysis/box-plot.tsx`. I modified no files.

## Summary verdict

This is a clear step up from round 1. The P0 chart failures are gone:
- Compare drivers uses blue and orange.
- End labels sit inside the plot and are no longer clipped.
- Detail bar charts are thin, labelled and have no y-axis.
- Per-row Fixture badges are gone.
- Nav labels now match page titles.
- Docs and About H1s use the condensed face.
- The landing callout discs are gone.

What remains sits one level down, and it is exactly what separates "good student project" from "shipped tool":
- **Colour logic breaks inside the analysis workspace.** The lines use series colours, while the box plot and the "Values at R8" table use team colours. Within one view, VAL is orange in one place and blue in another.
- **Several pages still leave 200–300 px voids** in one column: compare_teams, teams_44, drivers_88, seasons_37 and races_103.
- **The fixture label is still repeated three or four times per page** in header areas.
- **Silver is still near-white.**
- **The composition is still the same rounded "title + subtitle" panel kit everywhere.**

The target (≥9 overall, no category below 8) is **not met**.

## Status of round-1 findings

### The 16 listed defects

| # | Round-1 defect | Status | Evidence (r5) |
|---|---|---|---|
| 1 | compare_drivers: both drivers same blue | **Fixed** | full_compare_drivers: Marrow is blue and Valcourt orange in the chips, table headers, both bar charts and the progression lines. |
| 2 | Clipped/colliding end labels | **Fixed** | full_compare_teams: "Halcyon Racing 301" and "Vantor GP 215" are fully inside. full_seasons_37: the constructors' end labels are stacked without overlap. The bottom cluster (Nordlicht…Takumi) is tight but legible. |
| 3 | seasons: Gap column clipped | **Fixed** | full_seasons_37: the Gap and Pts columns are fully visible. |
| 4 | drivers detail: copy doesn't match chart | **Fixed** | full_drivers_88: the "Points per round" caption describes bars, baseline stubs and hollow circles. The chart is now thin bars with value labels and no y-axis. |
| 5 | Landing callout discs cover UI | **Fixed** | _.png / full_.png: the screenshot has no overlays. |
| 6 | m_dashboard indent + truncation | **Partly fixed** | m_dashboard: the KPI indent is gone (2-column grid). New truncation: "Elias Marr…" and "Valcourt, Marrow, Hartman…". "Won from pole" is orphaned alone in the last row. |
| 7 | m_nav cuts Pit crews, hides Data | **Mostly fixed** | m_nav: all Operations items are visible, and Data starts with "Import a save" at the fold. There is still no scroll cue for the last two Data items. |
| 8 | m_analysis legend crowds title | **Fixed** | m_analysis: the legend sits right of "Championship position" without overlap. |
| 9 | m_landing GitHub link indent | **Fixed** | m_landing: "Source on GitHub" is left-aligned with the buttons. |
| 10 | Podium colours inconsistent; silver reads white | **Partly fixed** | P1 is gold everywhere now (dashboard podium, tables, races_103). P2 still reads as plain white on dark (_dashboard podium "2", races_103 "2", drivers_88 finish "2"). The token is `--color-silver: #c8d4e4` against an fg of near-white (globals.css:102). |
| 11 | Dashboard bottom row mismatch, Form guide void | **Mostly fixed** | full_dashboard: Form guide removed. Both standings panels now have subtitles, so their headers align. Data coverage ends ~30 px above Season insights. |
| 12 | Tie highlighting inconsistent | **Fixed** | full_compare_drivers: Podiums 5/5, Avg finish 2.6/2.6 and Best finish P1/P1 all have no highlight. |
| 13 | Two danger-button styles | **Fixed** | _data_sources: "Delete workspace", row "Delete" and "Remove fixture" are all outlined red. |
| 14 | Fixture badge size varies | **Mostly fixed** | Title badges match on races, finances, market, seasons and drivers_88. The banner chip is smaller, which is acceptable inline. |
| 15 | Events lane glyphs ambiguous/doubled | **Fixed** | full_analysis: win is a filled gold dot, podium a hollow ring, pole a diamond, fastest lap a lilac triangle, sprint win a hollow gold diamond. Offsets (`dx`) separate them. |
| 16 | Docs/About H1 face differs | **Fixed** | _docs, _about, _docs_methodology: the H1s use condensed Archivo, matching the app. |

**Score: 11 fixed, 4 partly/mostly fixed, 1 regression-adjacent (#6 has new truncation).**

### Broader round-1 findings

- **Panels not fitting content: partly fixed.**
  - "Season by season" (drivers_88, teams_44) now collapses to content.
  - Analysis has a sticky left column.
  - New or remaining voids:
    - compare_teams: ~220 px under Metrics.
    - teams_44: ~260 px under Driver contribution.
    - drivers_88: ~220 px under Teammate head-to-head.
    - seasons_37: ~230 px under the linked chart.
    - races_103: ~100–130 px under the podium and the pole/fastest-lap columns.
- **Fixture noise: partly fixed.**
  - Per-row badges are gone (_drivers, _teams).
  - The page headers still repeat it:
    - _paddock_finances: banner, Fixture badge, "Career: Development fixture (fictional data)", and the season select "2025, Development fixture (fictional data)". That is four times above the fold.
    - _analysis: banner, eyebrow, badge and select, also four.
    - _races: banner, badge, subtitle and select.
- **Single lead figure: partly fixed.** The dashboard strip now leads with "Championship leader Elias Marrow" in large type plus "Lead +21" with a sparkline, and "Retirements" is gone. It is still five equal cells. The detail pages (drivers_88, teams_44) still open with a 6-up KPI strip.
- **Naming: fixed.** "Import a save", "Workspace and sources", "Compare constructors" and "Calendar and results" now match their H1s.
- **Breadcrumbs: partly fixed.** drivers_88 and teams_44 show the entity crumb, but "Drivers" and "Constructors" have no group crumb while "Championship / Seasons" does.
- **Operations empty pages: partly fixed.**
  - The group carries a "Needs a real save" hint.
  - The empty state is now a single honest card with an "Import your own save" CTA.
  - The muting is `text-fg-3` vs `text-fg-2` (app-shell.tsx:36). In _dashboard the Operations items are barely distinguishable from active groups.
  - All five pages are still identical.
- **"Calculated" dashed tag: fixed.** It is now a solid-border outline, while "Measured" is filled (_analysis).
- **Repeated status chips: not fixed.** "Completed" is a green chip on 8 of 12 calendar rows (_races), and "Finished" appears in 20 rows (drivers_88).

## Scorecard

| Category | Weight | Score | Justification |
|---|---|---|---|
| Visual identity | 15 | 7.5 | Graphite workspace, one teal accent, red dot and purple best-value are applied consistently, and the light landing/docs pair well. It still reads as a competent generic dark dashboard more than a distinct timing-screen product. |
| Typography | 10 | 8.0 | Condensed titles are now consistent across app, docs and landing. Tabular figures align everywhere, and mono is reduced to codes and identifiers. Low-contrast 11–12 px secondary text (KPI captions, panel subtitles) remains. |
| Layout and composition | 15 | 7.0 | Season tables collapse and analysis is sticky, but there are 200–300 px single-column voids on five pages. The race summary has dead bands, and the mobile KPI grid leaves an orphan cell. |
| Navigation and IA | 10 | 8.0 | Labels match titles, Operations is flagged, and the entity crumbs exist. Breadcrumb depth is inconsistent, and the Operations muting is nearly invisible. |
| Data presentation | 15 | 7.5 | The compare views, end labels, results grid, qualifying table and detail bars are now good. The analysis box plot and cursor table use different colours from the lines for the same driver. Silver is still invisible, the position axes have irregular ticks, and the teammate split bars are low-contrast. |
| Component consistency | 10 | 7.5 | Danger buttons, badges and tie rules are unified. Two colour systems (series vs team) are mixed inside one view, panel header heights vary (methodology), and status chips are used as decoration. |
| Interaction design | 10 | 7.0 | Linked standings-table checkboxes ↔ chart (seasons_37), the shared analysis cursor, presets/export/link, Ctrl K and a usable mobile sheet. There is still no row inspection in the grids, no visible hover state on panels, and the stuck left column clips "Practice sessions" without a scroll cue. |
| Originality | 10 | 6.5 | The purple best value, the timing-sheet results grid, the round-tile timeline and the insights table with "Analyse" links are real ideas. The overall composition is still the uniform rounded title/subtitle panel and KPI strip on every page. |
| Landing page | 5 | 7.5 | An honest full-width capture, left-aligned CTAs, no callouts, and a clear "What it reads from a save" table. At 1440 the right ~45% of the hero is empty, and the second-row thumbnails (race classification, metrics) are unreadably small. |

**Weighted overall: 7.38 / 10**

Arithmetic: 7.5×15 + 8.0×10 + 7.0×15 + 8.0×10 + 7.5×15 + 7.5×10 + 7.0×10 + 6.5×10 + 7.5×5 = 112.5 + 80 + 105 + 80 + 112.5 + 75 + 70 + 65 + 37.5 = 737.5 / 100.

Change: up from 6.35, a gain of 1.03.

**Target ≥9 with no category below 8: NOT met.** Only Typography and Navigation reach 8. Seven categories are below 8.

## Five weakest areas and concrete fixes

1. **Originality and template sameness (6.5).**
   - On the Overview (`app/(app)/dashboard`), render the drivers' standings and the progression chart without panel chrome, as full-width sections separated by a 1 px rule and a small caps section label.
   - Reserve bordered panels for secondary content (podium, insights).
   - Replace the 6-up KPI strip on driver and team detail (`drivers/[id]`, `teams/[id]`) with one lead line, e.g. "P1 · 161 pts · +21 to Valcourt", and a single ruled row of 3–4 secondaries.
   - Remove the "Completed" chips in the calendar (`races/page.tsx`): show status only for Next/Scheduled, and let completed rows carry the winner.
   - Drop the "Finished" status text in results tables when the status is a normal finish, so only exceptions (DNF/DSQ/DNS) show.

2. **Layout voids (7.0).**
   - compare_teams (`compare/teams`): put Driver contribution under Metrics in the left column, or make Constructors' progression span full width below both.
   - teams_44 / drivers_88: move "Driver contribution" and "Teammate head-to-head" into the same row as "Season by season", and let "Points per round" span full width below.
   - seasons_37: give the linked chart `position: sticky; top` inside its column so it follows the 21-row table instead of leaving ~230 px empty.
   - races_103 race summary: use a 3-column grid with `align-items: start`. Either remove the min-height or move the stats column into a horizontal ruled strip under the podium.
   - m_dashboard: let the leader name wrap to two lines (remove `truncate`), and span "Won from pole" across both columns or pair it with another cell.

3. **One colour system per view (Data presentation, Consistency).**
   - In `analysis/workspace.tsx:842`, pass the resolved series colour (`cs[i].color` from `resolveSeriesColors`) to `BoxPlot` instead of `teamColor(r.d.color)`.
   - Do the same for the "Values at R8" table swatches.
   - On seasons_37, where the chart falls back to categorical colours, also switch the table's row ticks to the same chart colour for the selected rows. Otherwise Valcourt is a blue tick next to an orange line.
   - Shorten the apologetic "Team colours are too similar…" caption to a legend note.
   - compare_teams Driver contribution: separate the two teammate segments with a 2 px gap and a lighter tint for the second driver, or label each segment inside it.

4. **Position colours and axis ticks (Data presentation).**
   - Silver: choose a value visibly different from fg on dark. Either a cool grey around `#9fb0c4` with bold weight, or render P1–P3 as small filled position chips (gold/silver/bronze background, dark text) in `PositionCell` (`components/ui/misc.tsx:12`) and the dashboard podium.
   - In the analysis position panels, set `interval: 1` or explicit ticks (P1, P5, P10, P15, P20) instead of the irregular P1/P3/P6/P9/P12 and P1/P2/P4/P6/P8.

5. **Fixture repetition and nav muting (IA).**
   - Keep the global banner and one Fixture badge next to the H1.
   - Remove the "Career: Development fixture (fictional data)" field and the eyebrow on analysis.
   - Shorten the season select option to "2025" when only one career exists (the races, finances, market and analysis headers).
   - In `app-shell.tsx` make muted Operations items visibly disabled-looking: `text-fg-3/60`, an icon at `opacity-50`, and the "Needs a real save" hint in a small outlined tag.
   - Add the group crumb on Drivers and Constructors (or remove it from Seasons) so breadcrumb depth is consistent.

## Remaining visual defects

1. **_analysis / full_analysis:** the box plot colours VAL blue and BRE red, while the lines and legend use VAL orange and BRE green. "Values at R8" uses the same team colours (VAL blue, BRE red). Cause: `workspace.tsx:842` uses `teamColor`.
2. **full_analysis:** the position axes use irregular ticks (P1, P3, P6, P9, P12 and P1, P2, P4, P6, P8).
3. **full_analysis:** the sticky left column cuts Data coverage mid-panel ("Practice sessions 0/8" bar hidden), with no fade or scroll cue.
4. **full_compare_teams:** ~220 px empty area below Metrics. The Driver contribution teammate segments are two near-identical shades.
5. **full_teams_44:** ~260 px void below Driver contribution. **full_drivers_88:** ~220 px void below Teammate head-to-head.
6. **full_seasons_37:** ~230 px void under the linked chart. The chart line colours (categorical) disagree with the team-colour ticks in the adjacent table (Valcourt is an orange line but has a blue tick). The apology caption appears twice on the page.
7. **full_races_103:** empty band under the podium (~100 px) and under the pole/fastest-lap block (~130 px) in Race summary.
8. **_dashboard, races_103, drivers_88:** P2 "silver" is indistinguishable from plain white text.
9. **m_dashboard:** "Elias Marr…" and "Valcourt, Marrow, Hartman…" are truncated. "Won from pole" is an orphan cell with an inconsistent divider.
10. **_paddock_finances, _paddock_market, _analysis, _races:** the fixture is stated 3–4 times in the header area besides the banner.
11. **_races:** a green "Completed" chip on every completed row. **full_drivers_88:** "Finished" is repeated in 20 rows.
12. **_dashboard and others:** the muted Operations nav items look almost the same as the active groups.
13. **_drivers, _teams:** the breadcrumb has no group ("Drivers"), while _seasons has "Championship / Seasons".
14. **_.png:** the hero's right ~45% is empty at 1440. **full_.png:** the second-row thumbnails (race classification, metrics) are unreadable at display size.
15. **_docs_methodology:** the "Driver metrics" panel header has no subtitle, so it is shorter than "Analysis parameters" and the first rows don't align.
16. **_dashboard:** the Lead sparkline is tiny (~70×15 px), with no axis or label of what it plots.
17. **full_dashboard:** Data coverage ends ~30 px above Season insights in the bottom row.

## Plain answers

- **Professional and shippable?** Close for the results views. The race classification, qualifying, the results grid, the calendar, compare drivers and the standings are at a shippable standard. As a whole, not yet: the mixed colour systems inside the analysis workspace would be filed as a bug, and the column voids on five pages look unfinished.
- **Still looks AI-generated? Less so, but yes in places:**
  - the identical rounded title/subtitle panel on every block;
  - the 6-up KPI strips on the detail pages;
  - the repeated fixture phrasing in every header;
  - the "Completed"/"Finished" chips on every row;
  - five identical Operations empty states;
  - apologetic explanatory captions under charts.
- **Trustworthy as an analytics tool?** Mostly. Provenance tags, the methodology page, honest empty states and the "missing is —" rule earn trust. The one real trust risk is analysis colour: a driver whose colour changes between panels makes the reader doubt which data belongs to whom.
- **What would a senior product designer change first?** Unify the series colour in the analysis workspace, which is a one-line fix and a P0. Then re-flow the detail and compare pages so no column ends 200 px early. Then strip the Overview's panel chrome and the repeated chips and fixture labels, so that the content, not the card kit, gives the app its look.
