# Independent design critique, round 3 ("r6" screens)

Reviewer: independent design critic, not involved in the build. Basis: all 52 r6 screenshots (24 desktop viewport, 24 full page, 4 iPhone 13), compared with r5 and critic-2.md. I checked the source in five places:
- `components/layout/app-shell.tsx` (nav muting)
- `components/tables/standings.tsx:116` (Last 5 cells)
- `components/layout/profile-hero.tsx:65` (formTone)
- `app/globals.css` (silver token)
- `analysis/workspace.tsx:244` (sticky aside)

I modified no project files. Two caveats:
- The footer still reads Build 0.1.19, as in round 2. The work is uncommitted (`git status` shows the changes as modified), so the build number does not identify this round.
- In every full-page capture the sidebar background stops at 900 px. That is the sticky rail in a stitched screenshot, not a product defect. The same goes for the analysis Parameters column, which is `xl:sticky` (workspace.tsx:244), so the empty area under it in full_analysis is not a real void.

## Summary verdict

This is a real improvement on round 2. The round-2 P0 is gone:
- The analysis box plot and the "Values at R8" swatches now use the line colours (MAR blue, VAL orange, BRE green).
- Silver is a distinct filled chip.
- The position axes are regular.
- The column voids on compare_teams, seasons and the race summary are resolved.
- The fixture label appears once per header plus the banner.
- The "Completed" and "Finished" chips are gone.
- The landing hero is now a two-column composition with a spec table, and the landing thumbnails are readable.

What is left is mostly the deeper layer the round-2 review called "template sameness":
- every block is still a bordered, rounded title/subtitle panel;
- the detail pages still open with a 6-up KPI strip;
- the five Operations pages are pixel-identical;
- a handful of small consistency bugs remain: breadcrumb depth, two colour marks per row in the season table, Last 5 chips glued to plain cells, and misaligned methodology panels.

**Overall: 7.95 / 10 (up from 7.38). Target ≥9 with no category below 8: NOT met.** Two categories (Interaction 7.5, Originality 7.0) are below 8, and none reaches 9.

## Status of round-2 findings

### Top 5 (weakest areas)

| # | Round-2 area | Status | Evidence (r6) |
|---|---|---|---|
| 1 | Originality / template sameness | **Partly fixed** | Done: the "Completed" chips are gone from _races (status now only shows "Next"/"Scheduled"), the "Finished" text is gone from full_drivers_199 (only DNF chips in races_277), and the landing hero has an editorial spec table. Not done: the Overview is still all bordered panels (full_dashboard). drivers_199 and teams_100 still open with a 6-up KPI strip, and every block uses the same title/subtitle panel header. |
| 2 | Layout voids | **Mostly fixed** | compare_teams: the two columns end level. seasons_101: the chart and table now share one panel. races_277: the race summary is two columns with a ~70 px tail. Remaining: teams_100 Driver contribution ~110 px empty, drivers_199 Teammate H2H ~80 px, compare_drivers Metrics ~50 px, and the landing Metrics thumbnail ~280 px shorter than the classification beside it. |
| 3 | One colour system per view | **Mostly fixed** | full_analysis: the box plot, the R8 table, the chips, the legend and the lines all agree. full_seasons_101: the selected rows now show a line-colour swatch, but the team-colour tick is kept beside the name, so Valcourt shows an orange swatch and a blue tick in one row. The constructors chart (Vantor orange) sits next to a table with Vantor red. The compare_teams contribution segments now have a gap and a darker second tint (fixed). |
| 4 | Position colours and axis ticks | **Fixed** | P1–P3 are filled chips (gold, silver #c8d4e4, bronze) in the dashboard, races_277, drivers_199 and the seasons table, and P2 is clearly distinct. Analysis ticks: P1/P5/P10 for championship and P1–P7 at interval 1 for finishing. |
| 5 | Fixture repetition and nav muting | **Partly fixed** | Repetition fixed: _races, _analysis and _paddock_finances show the banner plus one badge, the season select reads "2025", and the analysis eyebrow and "Career:" field are gone. Nav muting partly: the code adds `opacity-60` (app-shell.tsx:36), which reads dimmer in _dashboard, but the "Needs a real save" hint is still plain fg-3 text, not a tag. Breadcrumbs not fixed (see #13 below). |

### The 17 listed defects

| # | Round-2 defect | Status | Evidence (r6) |
|---|---|---|---|
| 1 | Analysis box plot / R8 table use team colours | **Fixed** | full_analysis: VAL is orange and BRE green in the box plot and the R8 table. |
| 2 | Irregular position ticks | **Fixed** | full_analysis: P1/P5/P10 and P1…P7. |
| 3 | Sticky column clips Data coverage | **Fixed** | Data coverage moved to the main column (full_analysis bottom), and the left rail now holds only Parameters. |
| 4 | compare_teams void; teammate segments alike | **Fixed** | full_compare_teams: the columns are balanced, and the segments have a gap and two tints, with labels below. |
| 5 | teams_44 / drivers_88 voids | **Mostly fixed** | teams_100 ~110 px and drivers_199 ~80 px (down from 260/220). |
| 6 | seasons void, colour mismatch, caption twice | **Partly fixed** | The void is gone and the caption appears once. The double colour mark per row and the team-vs-chart mismatch in the constructors section remain (full_seasons_101). |
| 7 | races race-summary bands | **Fixed** | full_races_277: two columns with no dead band. |
| 8 | Silver invisible | **Fixed** | Filled silver chip in every table and on the podium. |
| 9 | m_dashboard truncation / orphan | **Partly fixed** | The leader is now full-width and "Won from pole" is paired. "Valcourt, Marrow, Hartman…" is still truncated. |
| 10 | Fixture stated 3–4× in headers | **Fixed** | Banner plus one badge on _races, _analysis, _paddock_*. |
| 11 | "Completed" / "Finished" chips | **Fixed** | _races, full_drivers_199. One side effect: the Status column in drivers_199 is now empty in all 20 rows. |
| 12 | Muted Operations nav barely distinct | **Partly fixed** | `opacity-60` is visibly dimmer, but the hint is not styled as a tag. |
| 13 | Breadcrumb depth inconsistent | **Not fixed** | _drivers "Drivers" and _teams "Constructors" vs _races "Championship / Calendar and results" and _seasons "Championship / Seasons". |
| 14 | Landing hero void, unreadable thumbnails | **Fixed** | _.png: the hero has a spec table on the right. full_.png: the classification and metrics thumbnails are full size and legible. |
| 15 | Methodology panel header heights | **Not fixed** | _docs_methodology: "Driver metrics" has no subtitle, so its first row (y≈277) sits ~13 px above "Points in round" (y≈290). |
| 16 | Tiny Lead sparkline | **Partly fixed** | _dashboard: it is larger (~95×25 px), but there is still no label of what it plots. |
| 17 | Dashboard bottom row mismatch | **Fixed** | full_dashboard: Season insights and Data coverage end level. |

**Tally: 10 fixed, 6 partly/mostly fixed, 2 not fixed** (#5 is counted as mostly fixed).

## New regressions and new defects

1. **_dashboard / full_dashboard, Last 5 column:**
   - the filled podium chips fill the whole 36 px cell with no gap, while non-podium values are plain left-aligned text;
   - so "P3Ret", "P1P4", "P2P5" read as glued strings and the columns don't align.
   - Cause: `FormCells` in `components/tables/standings.tsx:116` (no gap; chip and plain text share `w-9`).
2. **full_drivers_199:** the "Status" column is empty in every row now that "Finished" is suppressed. The header occupies ~120 px for nothing.
3. **_paddock_* (all five):**
   - the content area is pixel-identical across the five pages (verified by image diff);
   - a Season select and a Fixture badge sit above an empty state that has no data to which either applies.
4. **_.png hero vs the data table:** the hero says "Does not show: Lap times…", yet Qualifying (and races_277) shows best lap times. It should say "lap-by-lap times" (the landing table row already does).
5. **_.png spec table:** the horizontal rules break at the gutter between the label and value columns, which looks like a rendering slip rather than a design choice.

## Scorecard

| Category | Weight | Score | Justification |
|---|---|---|---|
| Visual identity | 15 | 8.0 | The wordmark-as-hero landing and the editorial spec table give the public side a distinct voice. The app is coherent (graphite, teal, red marker, purple best value, podium chips) but still reads as a well-made generic dark dashboard. |
| Typography | 10 | 8.0 | Condensed titles are consistent across app, docs and landing, and the figures are tabular. Low-contrast 11–12 px captions remain, and the mono driver codes in the analysis chips and legend are fine. |
| Layout and composition | 15 | 8.0 | The big voids are gone and seasons is a strong linked composition. There are small tails (teams_100, drivers_199, compare_drivers) and the empty Status column. Operations pages are a single card in a 1200 px void. |
| Navigation and IA | 10 | 8.0 | Labels match titles, Operations is dimmed, and the fixture label is no longer repeated. Breadcrumb depth is still inconsistent and there is no mobile scroll cue for Data. |
| Data presentation | 15 | 8.5 | One colour per series in analysis, legible podium chips, regular ticks, a strong results grid, and qualifying/classification at a timing-sheet standard. Remaining: the Last 5 glue, two colour marks per row in seasons, and the unlabeled sparkline. |
| Component consistency | 10 | 8.0 | Badges, danger buttons, tie rules and the select copy are unified. Panel header heights differ (methodology, compare_drivers "Results count" vs "Average positions"), and the KPI strips mix captioned and uncaptioned cells (teams_100). |
| Interaction design | 10 | 7.5 | The linked table↔chart, shared cursor, presets, export/link and Ctrl K are good, and the static screens show no regression. Nothing new is visible (no row inspection, no hover preview), and the Operations select does nothing for the demo. |
| Originality | 10 | 7.0 | The timing-sheet grid, round tiles, linked standings and the purple best value are real ideas. The page chassis is unchanged: bordered panel + subtitle + KPI strip on every page. |
| Landing page | 5 | 8.5 | The two-column hero with spec table, an honest full capture, a readable second row and a clear provenance table. The hero headline is the brand name, not a value proposition, and there is the lap-time copy slip. |

**Weighted overall: 7.95 / 10**

Arithmetic: 8.0×15 + 8.0×10 + 8.0×15 + 8.0×10 + 8.5×15 + 8.0×10 + 7.5×10 + 7.0×10 + 8.5×5 = 120 + 80 + 120 + 80 + 127.5 + 80 + 75 + 70 + 42.5 = 795 / 100.

Change: up from 7.38, a gain of 0.57.

**Target ≥9 overall with no category below 8: NOT met.** Overall is 1.05 short. Originality (7.0) and Interaction (7.5) are below 8, and no category reaches 9.

## Five weakest areas and concrete fixes

1. **Originality and page chassis (7.0).**
   - In `app/(app)/(championship)/dashboard/page.tsx`, drop panel chrome on the two primary blocks (progression chart, drivers' standings). Use full-bleed sections with a 1 px top rule and a small label, and keep bordered panels only for secondary blocks (podium, insights, coverage).
   - In `drivers/[id]/page.tsx` and `teams/[id]/page.tsx`, replace the 6-up KPI strip with one lead line (e.g. "P1 · 161 pts · +21 to Valcourt") plus a single ruled row of 3–4 secondaries.
   - Give each Operations page in `paddock/*` a specific preview of what it would show (the column headers of its real table, greyed, with "No data in the demo career"), instead of one shared card.
2. **Interaction depth (7.5).**
   - Add row inspection to `tables/DataGrid` (the drivers and constructors lists): hover reveals a "Compare" / "Open in analysis" action.
   - On the Overview, link a hover on a standings row to its line in the progression chart, the way seasons already does.
   - Hide or disable the Season select on paddock pages when the career has no operations data.
3. **Residual colour duplication (Data presentation / Consistency).**
   - In the seasons drivers' table (`seasons/[id]/page.tsx`), when a row is plotted, hide the team tick or recolour it to the line colour, so each row carries one mark.
   - Apply the same rule to the constructors' table next to a categorical-colour chart, or draw the constructors chart in team colours with `onDark()` and dashed lines for clashing pairs.
   - Label the dashboard Lead sparkline ("lead by round").
4. **Table micro-layout.**
   - In `components/tables/standings.tsx:116` (FormCells), add `gap-1` and render every Last 5 value as a fixed-width centered cell, with the chip as a background on the same box, so plain and chip values align.
   - Remove the Status column in the driver results table when no row has an exception, or fold DNF/DSQ into the Finish cell.
   - In methodology, give "Driver metrics" a subtitle (or drop subtitles on both) so the rows align.
5. **IA polish.**
   - Make breadcrumbs consistent in `app-shell.tsx`, either "Drivers / Elias Marrow" everywhere (drop the "Championship" group crumb) or the group on all pages.
   - Style "Needs a real save" as a small outlined tag.
   - Add a bottom fade to the mobile nav sheet as a scroll cue.
   - Let the m_dashboard "Race winners" caption wrap instead of truncating.

## Remaining defects

1. **_dashboard, full_dashboard:** Last 5 chips abut plain values ("P3Ret", "P1P4"), and the columns misalign.
2. **_dashboard:** the Lead sparkline has no label or axis meaning.
3. **full_seasons_101:**
   - two colour marks per plotted row: a line swatch plus a team tick (Valcourt orange/blue, Brenna green/red);
   - in the constructors table, Vantor is red while the chart beside it draws Vantor orange;
   - the "Team colours are too similar…" caption is still present.
4. **full_seasons_101:** the bottom-cluster labels of the constructors' progression (Nordlicht…Takumi, 7 labels in ~80 px) are packed, though legible.
5. **full_drivers_199:** the Status column is empty in all 20 rows. The Teammate head-to-head panel has a ~80 px tail.
6. **full_teams_100:** Driver contribution has a ~110 px tail, and the KPI captions are present on 4 of 6 cells.
7. **full_compare_drivers:** the "Results count" header has no subtitle but "Average positions" has one, so the header heights differ. The Metrics panel has a ~50 px tail.
8. **_paddock_finances / market / development / facilities / pit_stops:** identical content, and a Season select and Fixture badge over an empty state.
9. **_drivers, _teams, _drivers_199, _teams_100:** the breadcrumb has no group, while _races and _seasons do.
10. **_docs_methodology:** the first rows of the two panels are misaligned (~13 px).
11. **m_dashboard:** "Valcourt, Marrow, Hartman…" is truncated.
12. **m_nav:** no scroll cue below "Import a save".
13. **_.png:** "Does not show: Lap times" contradicts the qualifying best laps shown in the app. The spec-table rules break at the column gutter.
14. **full_.png:** the Metrics thumbnail is ~280 px shorter than the classification beside it, leaving an empty block.
15. **_races:** the season timeline tiles occupy ~2/3 of the panel width and the right third is empty.
16. **Footer (all pages):** still "Build 0.1.19" because the work is uncommitted, so the build number does not distinguish this round.

## Plain answers

- **Professional and shippable?** Yes for the results, standings, comparison and analysis views. They are now at a standard I would ship, and the one P0 from round 2 (colour inconsistency in analysis) is fixed. The remaining issues are polish-level (glued Last 5 cells, double colour marks, breadcrumbs). The identical Operations pages are acceptable only because the demo is honestly scoped.
- **Still looks AI-generated? Less, but in three places:**
  - the uniform bordered title/subtitle panel on every block;
  - the 6-up KPI strips on the detail pages;
  - the five identical Operations empty states.
  The copy is now restrained, and the chips and fixture repetition that made it feel generated are gone.
- **Trustworthy?** Yes. Provenance tags (Measured/Calculated), parameter definitions under the analysis, a Data coverage panel, "—" for missing values, an honest "Not in an F1 Manager 24 save" line and a single clear fixture banner all support trust. The two remaining trust nicks:
  - the season table's two colours per driver;
  - the landing "does not show lap times" wording, which a careful reader will catch against the qualifying table.
- **What would a senior product designer change first?** Rebuild the page chassis, not the components:
  - an Overview without panel chrome for the primary content;
  - a single lead line in place of KPI strips on the detail pages;
  - Operations previews specific to each page.
  Then fix the Last 5 cells and the double colour marks, which are a one-hour job.

## Inherent limits vs fixable design work

**Inherent:**
- No lap/telemetry data, so no lap charts, stints or gaps.
- The demo fixture is results-only, so Operations pages cannot show content without a real save, and the banner and badges are a project rule.
- Small samples (8 rounds) make the box plots and insights thin.
None of these should be "designed around" with invented content.

**Fixable design work:**
- everything in the defect list;
- page-specific Operations empty states (a skeleton of the real table);
- the page chassis and KPI strips (Originality);
- interaction depth (row actions, Overview hover-linking);
- breadcrumbs and nav tags;
- the landing copy.
These are what stand between 7.95 and the ≥9 target.
