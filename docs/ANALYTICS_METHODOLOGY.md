# Analytics methodology

All metrics are implemented as pure functions in `src/lib/analytics` and tested in
`tests/analytics.test.ts`. The in-app **Methodology** page shows the same definitions.

## Inputs

`ResultFact` (one row per driver per session: race or sprint) and `QualifyingFact`. Facts are loaded
per season or per source; metrics never mix data sources.

## General rules

- A missing value is **null** (shown as —), never 0. Means over an empty population are null.
- Non-classified results (DNF, DSQ, DNS) are **excluded** from position averages, not imputed.
- Point sums are rounded to one decimal to remove floating point artefacts (half points).
- Metrics compared side by side are always computed over the same scope (season or all seasons).
- **Best value** (`src/lib/analytics/best.ts`, tested in `tests/best.test.ts`): in a comparable set, the best
  present value by the metric's direction (higher or lower is better) is marked in purple. Ties are all
  best, judged at the precision shown (2.6 and 2.625 both read 2.6); missing values are never best; nothing
  is marked when fewer than two values are present or all present values are equal. Finishing positions are
  not "best values": P1–P3 use the podium colours.

## Driver metrics

| Metric | Definition |
|---|---|
| Entries | Main-race results (any status) |
| Starts | Main-race results with status ≠ DNS. Sprints are not starts. |
| Wins / Podiums | Classified main-race finishes in P1 / P1–P3 |
| Poles | Qualifying classification P1 |
| Points | Main race + sprint points as recorded by the source |
| Sprint points | Points from sprint sessions |
| Average finish | Mean classified main-race position |
| Average grid | Mean recorded main-race grid position |
| Average qualifying | Mean qualifying position |
| DNFs / DSQs | Main-race results with that status |
| DNF rate | DNFs ÷ starts |
| Points per start | Points (incl. sprint) ÷ main-race starts |
| Positions gained | Mean (grid − finish) over classified finishes with a grid |
| Best finish | Best classified main-race position |

## Constructor metrics

| Metric | Definition |
|---|---|
| Race weekends | Distinct main races with ≥ 1 team entry |
| Points | Sum over the team's entries (race + sprint), using the team of each result |
| Points per race | Points ÷ race weekends |
| Wins / Podiums | Classified main-race P1 / P1–P3 by any team driver |
| One-twos | Main races where the team finished P1 and P2 |
| Average finish | Mean classified main-race position over the team's entries |
| Driver contribution | Each driver's points for the team ÷ team points |

## Championship standings

Total points descending; ties broken by countback over main-race finishing positions (most wins, then
most P2, …). Entrants still level share the position. This follows the FIA tie-break principle; a game
may use additional criteria, which would then be documented here once verified.

## Standings movement (`standingsMovement`, tested in `tests/analytics.test.ts`)

Shown as **+/−** next to every standings table: Δ = P(before the latest round with results) − P(after it),
positive = climbed. Both positions come from the full standings rules above (points, then countback), so the
arrows always agree with the table. An entrant without a result before the latest round is marked "new";
with fewer than two rounds nothing is shown. Idea evaluated from the BTG league site (standings movement);
implemented independently.

## Progression

Cumulative points after each round that has results; an entrant without a result in a round carries its
total forward. Position progression ranks entrants by cumulative points after each round.

## Season summary (`src/lib/analytics/season-summary.ts`, tested in `tests/analytics.test.ts`)

| Metric | Definition |
|---|---|
| Points still available | Remaining main races × the highest points any driver scored in one main race of the season + remaining sprints × the highest sprint score. Derived from the results because the save's points system can be changed in the game; if a bonus point exists but nobody has scored it yet this season, the estimate is that bonus too low. Unknown (shown as "still open") when a sprint remains but no sprint has been run, and 0 once the season is completed. |
| Title contenders | Drivers whose points + points still available ≥ the leader's points. The title is "decided" when only the leader remains. Ties are not resolved by countback, so the count can include a driver who could only tie. |
| Won from pole | Main races where the qualifying P1 won, over races with both a known pole and a winner. |
| Form guide | The last *n* (5) main-race results of a driver in round order; non-finishers are shown by status. |
| Places changed | Per race: Σ \|grid − finish\| over classified finishers with a recorded grid. Not an overtake count (pit stops and retirements also change the order). |

## Head-to-head

Over main races both drivers started: a classified finish beats a non-classified one; if neither is
classified the race is reported as "neither classified" and awarded to nobody. Qualifying head-to-head
uses races where both have a qualifying position. "As teammates" restricts to races in the same team,
which is the fairer driver comparison because the car is equal.

**Teammate finish margin** (calculated, driver page): m = median(finish_driver − finish_teammate) over main
races in the same team that both finished; negative = ahead. Retirements are excluded (a position is never
imputed), and the margin is shown only from three such races (`TEAMMATE_MARGIN_MIN`, the same minimum as the
season insights). The count of races is shown next to it. A head-to-head count says *how often* a driver beat
the teammate; the margin says *by how much*.

## Extended data metrics (`src/lib/analytics/extended.ts`, tested in `tests/extended.test.ts`)

| Metric | Definition |
|---|---|
| Stationary time | Sum of the stage durations of a pit stop (raise car … release car). Verified on a real save: for every awarded stop it equals the game's own fastest-stop time. |
| Incident delay | Separate delay the game records for a stop (maximum over its stages); not part of stationary time. |
| Stop spread (IQR) | Q3 − Q1 (linear interpolation) of a team's clean stops; null below four clean stops. Lower = more consistent. |
| Incident rate | Stops with an incident delay ÷ all stops of the team. |
| Median clean stop | Median stationary time over a team's stops without an incident delay. The median is used because a few very slow stops would distort a mean. |
| Mean incl. delays | Mean of stationary time + incident delay over all stops. |
| Pit crew championship | Sum of the game's fastest-pit-stop award points per team in a season. |
| Income / expense by category | Sum of positive / negative ledger transactions per game category. |
| Balance history | Reconstructed backwards: balance at end of day *d* = balance at the save date − sum of transactions after *d*. The opening balance is the result of that calculation, not a stored value. |
| Rating (our average) | Mean of a person's attributes scaled to 0–100 (value ÷ max × 100). It is **not** the game's overall rating, whose weighting is not stored in the save. |
| Current part design | The highest-numbered design fitted to the cars at the save date; if none is fitted, the newest completed design. |

Charts that compare team balances leave out a team whose balance is more than five times the median
(e.g. a custom team with a large starting budget) and say so next to the chart; tables always list it.

## Analysis parameters (`src/lib/analytics/parameters.ts`, tested in `tests/parameters.test.ts`)

The analysis workspace (`/analysis`) plots one value per driver and **completed round** of one season.
Inspired by the calculated ("virtual") parameters of engineering telemetry tools such as ATLAS, every
parameter is labelled with its provenance:

- **Measured**: recorded by the game in the save and shown as stored.
- **Calculated**: derived by Fusion from measured values with the formula below. Nothing is estimated,
  interpolated or predicted; when an input is missing the value is null and the chart shows a gap.

| Parameter | Provenance | Definition |
|---|---|---|
| Points in round | Measured | Points of the round's main race plus its sprint. Null if the driver took no part. |
| Cumulative points | Calculated | Running sum of points in round. Rounds a driver missed carry the total forward. |
| Championship position | Calculated | 1 + drivers with more cumulative points after the round. Ties share a position (no per-round countback, unlike the standings table). |
| Gap to leader | Calculated | Leader's cumulative points − driver's, after the round. |
| Qualifying position | Measured | Qualifying classification (before grid penalties). |
| Gap to pole | Calculated | (best qualifying lap − fastest lap of the session) ÷ fastest lap × 100. Needs both lap times. |
| Gap to teammate | Calculated | (own best lap − teammate's best lap) ÷ teammate's lap × 100; negative = faster. Only when exactly one teammate of the same team set a lap. |
| Grid position | Measured | Main-race starting position (after penalties). |
| Finishing position | Measured | Classified main-race position; none for DNF/DSQ/DNS (shown as an event). |
| Positions gained | Calculated | Grid − finish for classified finishes with a grid. Not an overtake count. |
| Qualifying to finish | Calculated | Qualifying position − finishing position, classified finishes with a qualifying result. Starts from qualifying, so grid penalties count against the driver (unlike positions gained). |
| Race distance completed | Calculated | Laps completed ÷ laps completed by the race winner × 100, for every starter with a lap count. Lapped finishers are below 100 too; it is not a reliability rating. |
| Finish, 3-round average | Calculated | Mean of classified finishes in this round and the two before; missing finishes are left out, not counted. |

Events (win, podium, pole, fastest lap, sprint win, retired, disqualified, did not start) come straight
from the stored results and qualifying.

Range summaries use `rangeStatistics` (the readout's "Range" mode, modelled on the summary statistics of
telemetry tools such as ATLAS), over the rounds in view that have a value:

| Statistic | Definition | Minimum |
|---|---|---|
| Mean (min to max) | x̄ = (1/n) Σ xᵢ, with the smallest and largest value | 1 value |
| Standard deviation | σ = √((1/n) Σ (xᵢ − x̄)²), population form | 2 values |
| Change | last value − first value in the range | 2 values |
| Trend per round | least-squares slope b = Σ (kᵢ − k̄)(xᵢ − x̄) / Σ (kᵢ − k̄)², kᵢ = round index | 3 values |

The trend describes the rounds in view; it is not extrapolated. The finishing
position distribution uses the five-number summary with linear interpolation (`fiveNumber`, quantile
type 7) and the population standard deviation (`stdDev`, null below two values); every individual
finish is drawn as a dot so a small sample stays visible.

**Not available in an F1 Manager 24 save** and therefore not shown: lap-by-lap times, sector times,
tyre wear or compounds per stint, fuel, car telemetry channels and positions on track. Analyses that
professional tools build on those (tyre degradation, undercut threat, battle forecasts, track
dominance) are out of scope; see `docs/research/motorsport-software-analysis.md`.

## Season insights (`src/lib/analytics/insights.ts`)

Rule-based findings for the overview page. Each is produced only when its minimum sample is met, and
names its sample in the UI. They describe the season so far; none predicts anything.

| Insight | Rule | Minimum sample |
|---|---|---|
| Fastest over one lap | Lowest median gap to pole | 3 sessions with a lap time |
| Biggest race-day gainer | Highest mean positions gained (shown only if > 0) | 3 classified finishes with a grid |
| Most consistent finisher | Lowest standard deviation of classified finishes (shown with the mean) | 4 classified finishes |
| In form | Most points in the latest three completed rounds | 1 round |
| Closest teammate battle | Smallest absolute median qualifying gap between two teammates in the same sessions | 3 shared sessions |
| Most retirements | Most main races with status retired | 1 retirement |

Ties are broken by the secondary value named in the code (e.g. mean finish for consistency), then by
the lower internal id, so the result is deterministic.

## Interpretation caveats

Comparisons between drivers of different teams mix driver and car performance. Small samples (a few
races) produce unstable averages; the UI always shows the number of starts next to rates.
