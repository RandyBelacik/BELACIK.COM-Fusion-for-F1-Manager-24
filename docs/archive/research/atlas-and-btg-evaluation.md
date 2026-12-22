# ATLAS interaction study and BTG indicator evaluation (Build 0.1.22)

Second research round for the analysis workspace and the standings, December 2026. The first round
(ATLAS, RaceWatch, Grafana and others) is [motorsport-software-analysis.md](motorsport-software-analysis.md).
Rule for both: adopt only what Fusion's session-level save data supports honestly (no lap, sector,
telemetry or estimated values).

## 1. Motion Applied ATLAS: verified interaction patterns

Sources: the official ATLAS documentation (`atlas.motionapplied.com`, `docs.atlas.motionapplied.com`),
pages for the Waveform, Numeric and Summary displays, display essentials, Session Browser and Session
Properties, read on 2026-12-18 from stored copies. `motionapplied.com/atlas` itself did not load. Visual
details (fonts, palette, spacing) could not be verified from text and are not claimed here.

| ATLAS pattern (documented) | Fusion | Decision |
|---|---|---|
| Waveform: main and reference cursor; statistics for the window between them, shown in the legend (Min, Max, Mean, Delta, Std Dev) | Readout "Range" mode with a statistic selector: mean (min to max), standard deviation, change, trend per round | **Adopted** (`rangeStatistics`) |
| Summary display: per-parameter Start, End, Change, Range, Mean, Std Dev, Slope per lap | Same statistics over championship rounds; slope by least squares from three values | **Adopted** |
| Statistics levels prefixed in the legend (Display / Lap / Session / All) | The readout subtitle names the range (e.g. "Summary, R1–R8 (zoomed range)") | Adopted in wording; no separate levels |
| Legend hide (struck through) versus delete | Driver chips already hide/remove series | Existing |
| Event markers under the x axis with priority colours, masking | Events lane (win, pole, fastest lap, retirement) | Existing; priorities not added (all events are of one kind: results) |
| Synchronised cursor across displays; up to 8 compare sets | Shared cursor and zoom across panels; up to six drivers | Existing |
| Numeric display: grid of values with warning/critical states and trend arrows | Standings **+/−** column with ▲/▼ since the previous round | **Adopted** in the standings |
| Session Properties: editable (white) versus read-only (grey) metadata | Import detail shows read-only source facts (game build, save date, checks) | Existing; editable notes not added (no accounts) |
| Workbooks store layout, not data | View state in the URL (shareable link) | Existing |

## 2. BTG league site (github.com/ThatEd/BTG_Site): indicator evaluation

Source code read at commit 644b3ae on 2026-12-18. **The repository has no licence**, so no code is copied;
concepts that fit were implemented independently. BTG runs on its own league database, not on game saves.

| Idea (BTG) | What it measures | Data required | Available in Fusion? | Value | Decision |
|---|---|---|---|---|---|
| Standings movement vs previous round | Places gained or lost in the table | points, finishes per round | yes | high | **Implemented**: `standingsMovement`, +/− column |
| Teammate finish margin | By how much a driver beats the teammate | finish positions, team | yes | high | **Implemented**: median margin on the driver page |
| Field percentile of qualifying pace | Rank in the field, 0–100 | qualifying laps | yes (last stage reached only) | medium | Not yet: biased for drivers knocked out early; candidate |
| Circuit record (favourite circuit) | Results per circuit across seasons | circuit, finish | yes | medium | Not yet: meaningful only with several seasons |
| Countback tie-break, points share in team, gap to fastest | — | — | yes | — | Already in Fusion |
| Median race lap, pace score (0.3 quali + 0.7 race lap) | Race pace | race lap times | no | — | Not possible: no lap times in the save |
| Racecraft, Driver of the Day, damage incidents, pit loss from sectors | Overtaking, highlights, damage | overtakes, sectors, damage | no | — | Not possible |
| Composite scores (overall 0–20, season grade, prestige points, weighted OVR) | Single "rating" | mixed | partly | low | Rejected: weights are invented, against the "no estimated value" rule |

Defects noticed in BTG (for the record, not reproduced): pole is counted as grid P1 (after penalties)
rather than qualifying P1; a reliability helper always returns 50 before its adjustments; a form weighting
uses the newest season in the data rather than the race being viewed.

## 3. What was implemented

- `rangeStatistics` (`src/lib/analytics/parameters.ts`): mean, min, max, population standard deviation,
  change and least-squares slope over the rounds in view; used by the analysis readout.
- `standingsMovement` (`src/lib/analytics/standings.ts`): +/− column in the drivers' and constructors'
  standings on the overview and season pages.
- `finishMargins` in `headToHead` (`src/lib/analytics/head-to-head.ts`): median finish margin to the
  teammate, shown from three races both finished.

Definitions: [ANALYTICS_METHODOLOGY.md](../../ANALYTICS_METHODOLOGY.md); tests in `tests/parameters.test.ts`
and `tests/analytics.test.ts`.
