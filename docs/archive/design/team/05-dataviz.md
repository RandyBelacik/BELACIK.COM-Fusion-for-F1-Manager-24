# 05 · Data visualisation (charts, tiles, podium)

Method: the dataviz skill (form first, colour last, palette run through `validate_palette.js`). All ΔE figures below are
OKLab ×100 values from that validator, not estimates. The repo's own rules still apply: missing data is never zero, and
provenance (measured vs calculated) stays visible.

## 1. What is wrong now

**Palette.** `charts/palette.ts` (the Oracle Redwood DVT 12) fails on the dark console (`#211f1d`): `#245d63`, `#4e4137` and
`#83401e` fall outside the lightness band and under 3:1 contrast, four slots are below the chroma floor (they read as grey),
and `#b47282↔#699e61` is ΔE 5.0 for deutans. It also has 12 slots, and the method caps a categorical palette at 8.

**Team colours collide.** Charts use team colours as they come, through `onLight`/`onDark`, which only fix luminance.
Measured on the fixture's own colours (`adapters/dev-fixture.ts`):
- Halcyon `#3685FF` vs Aurex `#9B7BFF`: **protan ΔE 0.4**, so they are identical to a protanope. Normal-vision ΔE is 11.6, below the floor of 15.
- Nordlicht `#E8B45C` vs Solvane `#F08A4B`: normal ΔE 9.8, deutan 6.5.
- Meridian `#36C98F` vs Kestrel `#42C8D5`: normal ΔE 10.3. Brightwater `#5EA3A3` sits in the same cluster.
- On a real 2024 grid, Red Bull `#3671C6` vs RB `#6692FF` comes out at normal ΔE 13.0. Fails like these will happen in real saves, not just in the fixture.

**Teammates are drawn dashed** (`progression-chart.tsx` line 69, `workspace.tsx` `colors[].dashed`). This has three problems:
(a) a dash reads as "projection/forecast", which is the wrong meaning for recorded results; (b) the legend icon is
`roundRect` (set in `echart.tsx` `baseOption`), so the legend shows MAR and VAL as two identical blue bars
(`_dashboard`, `_seasons_101`, console legend in `_analysis`); (c) a dash on a 1.5 px line at a steep slope turns into dots and
disappears (VAL in "Positions gained", `full_analysis`).

**Marker clutter.** `showSymbol: rounds.length <= 12` (progression) and `<= 30` (console) put a 5 px hollow ring on every
point. With eight drivers that is 64 rings, and in the R1–R3 bundle of `_seasons_101` they hide which line is which.
The opposite problem also exists: with `connectNulls:false` and markers off (more than 30 rounds), a value with no neighbour on
either side is never drawn at all.

**Legend placement.** The legend sits centred on top (`_dashboard`) and repeats the end labels on the right. On the console it
repeats the driver chips at top right. End labels appear only for the first three series (`i < 3`), so lines 4–8 rely
on a legend whose icons can't show the dash.

**Axes.** Gridlines are dashed (`axisStyle` `type:[3,3]`). The skill classes this as an anti-pattern: a dashed grid reads as a
threshold. The axis name "Points" floats above the axis as a separate label. Position axes label odd steps (P1, P3, P6, P9, P12) because
`minInterval:1` lets ECharts choose. The box-plot y-axis name "Position" is cut off at the bottom (`full_analysis`), and
category labels (MAR/VAL/BRE) don't line up with the stats row under them.

**Titles.** Console panel titles are ECharts `title` with subtext `"Calculated · position"`. That is a middle-dot meta
string (an AI tell named in CONTEXT), it is 10 px at 50 % white, and it is placed over the grid.

**Points per round** (`points-bar-chart.tsx`, `_drivers_232`, `_teams_133`): 18 px bars in a 1 390 px plot look like
needles. `null` ("no result") and `0` points both draw nothing, and the subtitle "empty bar = no result" is wrong for
0-point finishes. That is a data-honesty bug.

**Podium** (`race/race-summary.tsx`, `_dashboard`): the bar heights are decorative, not data. The beige, grey and salmon fills look like a
stock template. The order is visually 2-1-3 but the DOM order is 1-2-3, and the step numeral is the loudest element on the panel.

**Stat tiles** (`ui/stat.tsx`): six tiles of equal weight with no hierarchy. Some tiles carry two metrics
("Avg finish / grid 3.0 / 2.5"). A 3 px team bar is set inside the value text (`_dashboard` "Marrow"). The `Form` chips on the driver page
colour positions arbitrarily (P4 green, P1 yellow, P3 salmon), so the colour carries no rule.

**Event lane** (`workspace.tsx` `EVENT_STYLE`): win and sprint win both use `#e9c46a`, podium `#cfb59a` is ΔE ≈ 8 from it,
DNF and DSQ share `#ff7a66`, and the glyphs are 8–11 px. The legend for the lane sits below the zoom slider, about 120 px from the lane.

## 2. Chart system spec

### Dark workspace (app default)
| Role | Hex |
|---|---|
| Chart surface (panel) | `#15171a` (if the art director moves the surface, re-run the validator against it) |
| Plot gridline, 1 px solid | `#262a30` |
| Axis baseline / zero line | `#3a3f46` (zero line on signed axes: `#5b616b`) |
| Tick labels | `#9aa1ab`, 11 px, tabular figures |
| Axis title / panel subtitle | `#9aa1ab`, 12 px |
| Panel title | `#e6e8eb`, 13 px semibold |
| Primary ink (values, end labels) | `#e6e8eb` |
| Dimmed series | `#4a4f57`, a solid colour rather than opacity (opacity muddies overlapping hues) |
| Crosshair | `#6b7280`, 1 px solid |
| Tooltip | bg `#1d2025`, 1 px border `#30343a`, radius 4, no glow |

**Light variant** (landing screenshots, `/docs`): surface `#ffffff`, grid `#e7e7e7`, baseline `#c2c2c2`, ticks `#666666`,
ink `#191919`, dimmed `#c9cdd2`.

**Type.** Use the UI sans chosen by design-systems for everything in a chart. Mono is only for driver codes inside the
tooltip table. No ALL-CAPS, sentence case. Every axis title states its unit: "Cumulative points", "Position (P1 at top)",
"Stationary time, s".

### Categorical palette (validated)
Dark, slot order fixed: `#338ced, #e76624, #00a888, #d28e05, #e24d8b, #0aac23, #9887ef, #eb6263`. On `#15171a` it passes every
gate: worst adjacent CVD ΔE 10.1, normal ΔE 21.1, all ≥ 3:1 contrast.
Light: `#257de0, #f47230, #00b894, #f2a600, #ee7fac, #008a17, #6a4ce2, #ec4647`. On white, four slots are under 3:1, so light
charts must carry direct labels.
This replaces `SERIES_COLORS` (keep the export name; split it into `SERIES_DARK` / `SERIES_LIGHT`). Status colours stay
separate: good `#0aac23`, warning `#fbb315`, critical `#dc3c3d`, always shown with an icon and a label.

### Team colours vs the neutral palette
Team colour is the default identity in charts because the F1 audience reads liveries. It must pass a check first:
- Add `resolveSeriesColors(entities, mode)` to `src/lib/color.ts`. It applies `onDark`/`onLight`, then computes pairwise OKLab ΔE plus
  simulated protan/deutan ΔE (port the validator's math; no new dependency).
- If every pair has normal ΔE ≥ 15 and CVD ΔE ≥ 8, use the team colours.
- If any pair fails, switch **the whole chart** to the validated palette, assigned in the order of the entity list
  (championship order, so colours stay stable when a filter changes). Show a 12 px note under the legend: "Team colours are too
  similar here; chart colours used." Swatches in the tooltip and legend then follow the chart colour. Tables keep the team swatch.
- **Same team (teammates):** keep the hue. The second driver gets the same colour lightened by OKLCH L +0.14 (dark) or
  −0.12 (light), a **solid** 1.5 px line (the first driver is 2 px) and a hollow end marker. Both lines get direct end labels. No dashes
  anywhere in the system except one: `markLine` reference lines ("leader") are 1 px dotted `#5b616b` and always carry a label.
- More than 8 series: none. The progression chart is already capped at 10 (`linked-standings` `MAX`). Reduce that to 8.

### Marks
Lines 2 px (1.5 px for teammate or dimmed lines), no markers at rest. Markers appear in four cases: (1) the last point, 6 px filled with a 2 px
surface ring; (2) isolated points (null on both sides), drawn as 6 px filled so they cannot disappear; (3) the hovered round;
(4) series with ≤ 3 points. Bars: width 60 % of the band, max 28 px, 2 px top radius, 2 px gap. Bars always start at zero. If a
non-zero baseline is needed, draw dots instead.

### Interaction
- **Highlight:** hovering a table row, a legend item or a line makes that line 2.5 px and z-top, draws the others in `#4a4f57`, and keeps every end label
  readable.
- **Crosshair:** one vertical rule shared across console panels (this already works; keep it).
- **Tooltip:** the header is "R8 Belgian Grand Prix". Rows are sorted by value (by position on position axes). Each row has a 10×2 px swatch,
  the driver name, then the value right-aligned in tabular figures. A missing value shows "no result" in `#9aa1ab`, never 0. Calculated
  parameters get a trailing "calc." badge in the console tooltip header row.
- **Legend:** if all series are direct-labelled and the end labels sit at least 12 px apart (ECharts
  `labelLayout:{moveOverlap:'shiftY'}`), drop the legend. Otherwise put it above the plot, left-aligned, with an icon that
  reproduces the line style.

### Missing data
`connectNulls:false` always. A null round leaves a gap. If the gap covers the hovered round, the tooltip says "no result (DNS)" etc.
Rounds not yet run stay on the x-axis at `#5b616b` tick colour, and the region carries a 1 px `#262a30` 45° hatch labelled
"Not run yet". No zero-fill and no carry-forward, except cumulative points, which are carried forward **by definition**
(the formula is documented).

### Annotations
Annotations are restrained and always labelled: sprint rounds as a small "S" under the tick (measured), the leader reference line in
single-driver views, and `0` lines on signed axes. No annotation states a prediction.

## 3. Redesigns

**Championship progression** (`progression-chart.tsx`, dashboard and season page)
- Add a segmented control above the chart: **Points | Gap to leader**. Both views come from existing parameters (`points_cum`,
  `gap_leader`). In the gap view the lines stop fanning out and the battle becomes readable. In that view the y-axis is inverted, with the 0 line on top.
- The x-axis covers the full season (R1–R12), with unrun rounds hatched as described above.
- No legend. Direct end labels for every series, e.g. "MAR 161", in 11 px ink with a 2 px swatch dash in front.
- Height 360 px; grid: right 88 px for labels, left 40 px.

**Analysis console** (`(analysis)/analysis/workspace.tsx`)
- Panel headers move out of ECharts `title` into HTML rows positioned over each grid: the title in 13 px `#e6e8eb`, then a
  provenance chip "Measured" or "Calculated" (outlined, `#9aa1ab`). The unit goes into the axis title, not a middot subtext.
- Delete the in-chart legend; the driver chips in the toolbar are the legend and carry a line-style sample.
- Position axes use fixed ticks P1, P5, P10, P15, P20 (P1 and the grid size only when the field is ≤ 10), interval forced.
- Panel height 132 px, 28 px gap between panels; zero line on signed panels in `#5b616b`.
- **Event lane:** shape carries the meaning and colour stays minimal. Win ● filled, podium ○ hollow, pole ◆, fastest lap ▲, sprint win ◇,
  all in ink `#e6e8eb` at 10 px. Retired ✕ and DSQ ■ use critical `#dc3c3d`; DNS □ uses `#6b7280`. Put the lane's legend directly
  above it, right-aligned.
- **Finishing distribution:** replace the box plot with a strip plot: each classified finish is a 6 px dot, jittered ±6 px,
  with a 16 px median tick. Show "n = 8" under each name. With n ≤ 24 and ordinal data, a box with whiskers over-claims
  precision. Drop "mean ± SD" (P2.5 ±1.5) and show the median and range instead.

**Driver / team profile**
- Points per round becomes two linked small multiples on one x-axis: (top) finishing position as dots on an inverted axis,
  64 px tall; (bottom) points bars. A 0-point finish draws a 2 px stub on the baseline. No result draws a `–` glyph in
  `#9aa1ab` with the tooltip "no result". Team page: a stacked bar per round, one segment per driver, in the teammate colour pair.
- Form chips: show only the position numerals at 15 px tabular. P1 in semibold, non-finishes as "DNF" in critical colour with an icon.
  No colour fills.
- Teammate head-to-head: a diverging bar from a centre line, driver colour on the left and `#6b7280` on the right, with counts at the
  ends.

**Finances** (`balance-chart.tsx`, `paddock/finances`)
- With every team on screen, ten coloured step lines turn into noise. Draw the player's team (or the hovered team) in its colour at 2 px and
  all others in `#4a4f57` at 1 px, with end labels for the highlighted team plus the top and bottom balance. Hovering any team
  row in "Team accounts" highlights its line.
- Add a $0 baseline in `#5b616b`. Y ticks "$40M". Keep the outlier footnote, attached under the plot.
- Bank balance bars: one neutral colour (slot 1), sorted, with the team swatch dot in the label, not team-coloured bars.

**Pit stops** (`paddock/pit-stops`)
- Replace the "Median clean stop" HBar with a strip plot. One row per crew, sorted by median. Each clean stop is a dot with a median
  tick, the axis is in seconds and need not start at 0 (dots, not bars). Stops with an incident are drawn as hollow `#dc3c3d` dots on the same row,
  so the 2.3 s median is shown next to the 9 s fumble rather than hiding it. Footnote: "Stationary time = sum of recorded stage
  durations (calculated)."

**Podium** (`Podium`)
- Replace the steps with three equal rows in reading order 1, 2, 3. Each row: the position numeral at 20 px tabular in `#9aa1ab`, a 3 px team rule,
  the surname at 14 px semibold, the team at 12 px, then on the right "25 pts" and "from P4". No heights, no tints. The race is a list, not a
  monument.

**KPI strip** (`ui/stat.tsx`)
- Put one hero tile first (championship leader, value 28 px) and smaller secondary tiles (20 px). One metric per tile:
  split "Avg finish / grid" into two tiles.
- Remove the team bar from inside values; put the team swatch on the hint line.
- Add a 24 px sparkline only where a per-round series exists ("Lead": gap P1–P2 by round). It has no axes, a last-point
  dot, and its tooltip shows the values.
- Calculated tiles show their basis in the hint line ("of 8 races with a known pole").

## 4. Honest-data audit (calculated but easily read as measured)

| Shown | Where | Label to add |
|---|---|---|
| Championship position per round | console, progression | "Calculated" chip; tooltip footnote "no countback per round" |
| "108 pts left, 7 in contention" | dashboard Lead tile | hint: "maximum available under this season's points table" + link to methodology |
| Positions gained, avg finish, DNF rate, points per start | profile tiles | hint names the basis ("classified starts") |
| Box plot "P2.5 ±1.5" | console | replace with median and range plus n; never mean ± SD on positions |
| Balance over time | finances | subtitle already says "reconstructed from the transaction ledger"; add the "Calculated" chip |
| Median clean stop, stationary time | pit stops | "Calculated: sum of stage durations, incident stops excluded" |
| Points share, driver contribution | team page | "Calculated from results while at this team" |
| Season insights values | dashboard | already rule-based with a basis; mark the column header "Calculated" |
| Design stat values | development | keep "unverified units" on the chart itself, not only in the page footnote |
| 0 pts vs no result | points bars | distinct glyphs, as in §3 (currently both render empty) |
| Rounds not run | progression | hatched "Not run yet", never a flat line extended forward |

Every chart's `aria-label` should name its provenance too ("calculated from results").
