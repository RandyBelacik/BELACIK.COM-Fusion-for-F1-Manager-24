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

## Progression

Cumulative points after each round that has results; an entrant without a result in a round carries its
total forward. Position progression ranks entrants by cumulative points after each round.

## Head-to-head

Over main races both drivers started: a classified finish beats a non-classified one; if neither is
classified the race is reported as "neither classified" and awarded to nobody. Qualifying head-to-head
uses races where both have a qualifying position. "As teammates" restricts to races in the same team,
which is the fairer driver comparison because the car is equal.

## Interpretation caveats

Comparisons between drivers of different teams mix driver and car performance. Small samples (a few
races) produce unstable averages; the UI always shows the number of starts next to rates.
