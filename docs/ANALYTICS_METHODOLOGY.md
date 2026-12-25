# Analytics methodology

Every calculated figure in Fusion, with its formula and limits. The metric tables are generated from
`src/lib/analytics/definitions.ts` and `parameters.ts` with `npm run docs:metrics`; the public page
`/docs/methodology` renders the same list, and `tests/definitions.test.ts` fails when the two differ. The functions
are pure (`src/lib/analytics`) and tested in `tests/analytics.test.ts`, `tests/metrics.test.ts`,
`tests/extended.test.ts` and `tests/parameters.test.ts`.

## Kinds of figures

| Kind | Meaning | Example |
|---|---|---|
| Extracted | Read from the save as it is | Finishing position, lap time, salary |
| Stored by the game | A total or rating the game keeps itself | Championship table of a past season, marketability |
| Calculated | Formula in this document | Median gap to pole |
| Aggregated | Sum or count of extracted values | Points, wins, starts |
| Not available | Not in the save, so not shown | Fuel, tyre temperatures, lap by lap times, reasons for retirements |

Nothing is estimated or predicted. The field registry (`src/ingestion/registry/f1m24.json`) and the coverage page
state for every field how certain its meaning is.

## Rules for every figure

- **Missing is null, never zero.** It renders as —. A mean of nothing is null.
- **Status.** Did not start: neither a start nor a result. Retired: a start without a position; it counts in points
  per start and in rates, never in position averages. Disqualified: a start with its stored points and no position.
  The game classifies retired cars by position too; Fusion stores the status and drops that position.
- **Sprints** count towards points and the standings. They are not starts, wins, podiums or poles.
- **Team of the day.** A result belongs to the team the driver raced for in that session.
- **Scope.** Figures next to each other cover the same races. Careers never mix.
- **Small samples.** Below the smallest sample stated for a metric nothing is shown. Shares of few races are shown as
  counts, rates with the 95 % Wilson interval. Quartiles use linear interpolation (type 7, as spreadsheets do).
- **Percentages for lap times.** Circuits differ in length, so gaps are compared in percent; seconds are shown next to
  them for one event.
- **Points** are rounded to one decimal after summing, which removes floating-point noise.
- **Best value.** Purple marks the best value of a comparable set, judged at the precision shown. Ties are all best;
  nothing is marked with fewer than two values, when all
  are equal, or when more than three entrants making up a third of the set share the value. Finishing positions use the podium colours.

<!-- metrics:start -->

## Championship

Standings are calculated from the stored results on every request and never stored, so table, chart and results always agree. On import they are compared with the game's own tables.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Standings | Sum of race and sprint points. Level on points: more main-race wins, then more second places, and so on. | points | The countback of the FIA sporting regulations. Entrants still level share a position. | An entrant without a result is not listed. | `driverStandings, constructorStandings` |
| Lead by round | Points of a driver after a round − points of the best of the others. | points | Below zero while someone else leads. | Only rounds with results. | `leadByRound` |
| Movement | Position before the latest round − position after it, both from the full standings. | places | Positive means climbed. | Marked new without an earlier result; nothing before the second round. | `standingsMovement` |
| Points still available | For every round not yet run: the points of a win, for constructors first and second, plus bonus points and sprints in force. | points | An upper limit, not a forecast. The rules come from the save; for seasons without stored rules they are read off the results and marked. | Unknown before the first result of a season without stored rules. | `pointsAvailable` |
| Can still win | Own points + points available > leader's points; when equal, own wins + remaining races ≥ leader's wins. | yes or no | Exact for each rival alone. It says what is possible, not what is likely. | Not shown for a season without results. | `titleStatus` |
| Points to clinch | Second's points + points available − leader's points + 1. | points | What the leader needs so that nobody can catch up whatever the rivals score. | 0 once the title is decided. | `titleStatus` |
| Swing per round | (leader's points − second's points + 1) ÷ remaining races. | points per race | How much second must gain on the leader in every remaining race. | Not shown once decided. | `titleStatus` |
| Won from first on the grid | Main races won by the driver who started first ÷ races with a known first starter and a winner. | races | The grid, not qualifying: a grid penalty can move the fastest qualifier back. | No value without such races. | `wonFromP1` |
| Places changed | Σ \|grid − finish\| of the classified finishers of a race. | places | How much the order moved. It is not a number of overtakes: stops and retirements move cars too. | Finishers without a grid position are left out. | `placesChanged` |

## Driver

A start is a main-race result other than did not start; sprints are not starts. The team is always the one of that race. Every value contains the car: only the comparison of teammates takes it out.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Average finish | Mean finishing position of classified main races. | position | Read it with the retirements: they are left out, not counted as last. | No value without a classified finish. | `computeDriverStats` |
| Race points per start | Main-race points ÷ starts. | points | Sprint points are counted apart, because seasons differ in the number of sprints. A retirement counts as a start with 0 points. | No value without a start. | `scoringRate` |
| Starts in the points | Starts with points ÷ starts. | % | How often a start paid, whatever the amount. | No value without a start. | `scoringRate` |
| Finish distribution | Median and quartiles of classified finishes (linear interpolation); the spread is the upper minus the lower quartile. | position | A small spread is consistent, not necessarily good. | From 5 classified finishes on. | `finishDistribution` |
| Race pace to the winner | (own race time ÷ own laps) ÷ (winner's race time ÷ winner's laps) − 1; the season value is the median. | % | Average pace over the whole race with fuel, tyres, stops and safety cars. It is not clean pace. | Classified finishes with a stored time; the median from three races on. | `raceGaps, medianOf` |
| Best lap to the fastest | Own best lap ÷ best lap of the race − 1; the season value is the median. | % | Depends on tyres and fuel at the time of the lap. | Classified finishes with a stored lap; from three races on. | `bestLapGaps` |
| Sponsor targets met | Races in which the driver's sponsor target was met ÷ races with a stored target. | % | The game asks every driver for a finishing position before each race, so this measures a season against its expectation of driver and car. The outcome is the game's own: a retirement is a miss. Difficulty is chosen per race and most often medium. | From five races with a target on. | `sponsorTargets` |
| Places gained for the grid slot | (grid − finish) minus the season's mean of everyone who started from the same part of the grid (1–3, 4–6, 7–10, 11–15, 16 and lower). | places per race | A plain gain favours cars that start at the back. This compares a driver with others who had the same room to gain. | At least five finishes of the driver and ten of the grid part. | `gridAdjustedGain` |
| Grid to result | Starts from a grid range that ended in a win, a podium or points ÷ all starts from that range. | starts | Always shown as a count, because the samples are small. A retirement counts as not converted. | Not shown without such starts. | `startConversion` |
| Retirement rate | Retirements ÷ starts with the 95 % Wilson interval. | % | The save records that a car retired, not why, so this is not a reliability rating of the car. | No value without a start. | `retirementRate` |
| Longest run of finishes | Most main-race starts of one driver in a row that all ended in a classified finish. | starts | A race the driver did not start neither adds to the run nor ends it. A retirement or a disqualification ends it. | Not shown without a classified finish. | `longestFinishing` |
| Where cars stop | Laps completed by a retired car ÷ laps of the race, sorted into ten equal parts. | retirements | It says when cars stop, not why: the cause is not in the save. | Retirements without stored laps are left out and counted beside it. | `stopTenths` |
| Recent form | Mean race points of the last five starts − mean of the earlier starts of the season. | points per race | Compares a driver with their own season. It predicts nothing. | From eight starts on. | `formDelta` |
| Poles | Races in which the driver was first in qualifying. | count | The qualifying classification, not the grid. | No value when the save no longer holds qualifying of a race the driver took part in. | `computeDriverStats` |

## Qualifying

Percentages of the lap time, because circuits differ in length: 0.5 % is 0.4 s on a lap of 80 s. Sprint qualifying is a session of its own: the same measures, shown apart and never mixed in. The game deletes qualifying when a season ends, so past seasons have it only when a save from that season was imported.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Gap to pole | Own lap in the last stage reached ÷ pole lap − 1; the season value is the median. | % | The track is usually faster in Q3, so drivers out in Q1 look slower than they are. Use the gap to the stage best for them. | Median from 3 sessions on. | `poleGaps, medianGap` |
| Gap to stage best | Own lap in the last stage reached ÷ best lap of the same stage − 1. | % | Same conditions for both laps. | Median from 3 sessions on. | `stageGaps` |
| Gap to teammate | Own lap ÷ teammate's lap − 1 in the last stage in which both set a lap. | % | Negative is faster. The nearest thing to a comparison of drivers, because the car is the same model. | Races in which exactly these two drove for the team; median from 3 on. | `teammateGaps` |
| Order of sprint qualifying | Place in the last stage a driver took part in (SQ1, SQ2 or SQ3), with the lap of that stage. | place | The save keeps the stages but no final list of this session. For the qualifying of the race it keeps both, and there the same rule gives the stored list. | No value without stored stages. The grid of a sprint is not in the save, so a penalty before the sprint cannot be seen. | `orderFromStages` |
| Car pace over the season | Best Q1 lap of a team ÷ median of all teams' best Q1 laps − 1. Change: median of the last five rounds − median of the first five. | % | Q1, because every car runs in it. The change contains development and circuits together and is not the effect of a single part. | The change needs eight rounds. The slope per round is the median of all pairwise slopes (Theil–Sen), from five rounds on. | `qualifyingTrend` |

## Head to head

Counts say how often one driver was ahead, margins by how much.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Races ahead | Main races both started in which one finished ahead. A classified finish beats a retirement. | races | Across different teams it compares the cars as much as the drivers. | A race neither finished counts for nobody. | `headToHead` |
| Finish margin of teammates | Median of own finish − teammate's finish over races both finished for the same team. | places | Retirements are left out, so read it next to the count. | From 3 such races on. | `headToHead` |

## Constructor

Every value uses the team a driver raced for in that session.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Points per weekend | Team points, sprints included ÷ race weekends. | points | Compare within a season: sprint counts differ between seasons. | No value without a race. | `computeTeamStats` |
| Share of points | Team points ÷ all points awarded, and ÷ the most a team could have scored in the rounds run. | % | The second share is 100 % for a team that finished first and second in everything. | The second share needs known rules. | `pointsShare` |
| Share of the points over time | Points of a constructor or driver over the last five race weekends of the season ÷ points of everybody over the same weekends. | % | Shows who was strong when. Early in a season fewer weekends count, so it moves faster there; it starts anew with every season. | Weekends without any points are left out. | `pointStream` |
| Share of the top scorer | Points of the team's best scorer ÷ team points. | % | 50 % means both drivers scored the same. Marked when a third driver took part. | From five rounds and ten points on. | `leadDriverShare` |
| Both cars | Races in which both cars scored, finished on the podium or were classified ÷ races with two cars. | races | Shows whether a result rests on one car. | Races with fewer than two cars are left out. | `bothCars` |
| Points gap to a rival | Difference of the points of the better-placed car of each race + difference of the other car + difference in sprints. | points | The three parts add up to the gap in the table. The better car is chosen race by race, so it is not one driver. The rounds listed with it are the three largest differences in the direction of the gap, and any equal to the third. | A race with one car counts nothing for the second. | `pointsGap` |
| Circuit types | Mean race points on a circuit type − the team's mean of the same season, over all imported seasons. | points per race | Marked as clear only when the difference is at least one point and larger than its sampling error (99 %). Most are not. | From six races of a type on. | `circuitTypeEffect` |
| Cost per point | Operating cost in the ledger ÷ points of the same period. | $ | Wages, car development, upkeep, power units and incidents. Buildings and hiring are investments and left out. It describes spending, not efficiency. | From ten points on. | `operatingCost, costPerPoint` |

## Operations

Contracts, money, facilities and parts are the state on a date. Older dates are known only from saves that were imported.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Usual pit stop | Median stationary time of stops without an incident and without a new front wing. | s | The stationary time is the sum of the stored stages, incident delay included. A wing change adds the same 7.5 s for everyone. | No value without such stops. | `pitCrew` |
| Spread of stops | Upper − lower quartile of the same stops. | s | Lower is steadier. | From four such stops on. | `pitCrew` |
| Time lost per stop | Σ incident delay ÷ all stops. | s | Separates errors from normal speed. | 0 when no stop had an incident. | `pitCrew` |
| Change of balance | Stored balance of one state − stored balance of the state before, next to the cash the ledger booked in between. | $ | The game moves some money without a transaction. The difference is shown as unexplained and never spread over days. | The booked part is unknown when the ledger restarted in between (1 January). | `balanceSteps` |
| Income and spending | Sum of ledger entries by type. Positive entries for power units are credits against the cost cap, not cash, and left out. | $ | The ledger covers the current year only. | — | `financeByCategory` |
| Mean of attributes | Mean of a person's stored attributes on a scale of 0 to 100. | 0 to 100 | A summary of Fusion, not the game's overall rating, whose weights are not in the save. | No value without attributes. | `attributeAverage, ratingOf` |

## Car engineering

Figures of the car page. Each belongs to one part and one value. They are never added up into a rating of the car: neither the save nor the developer says how much a part counts.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Game value | The value as the game shows it: stored raw value on a scale of 0 to 1,000, or the stored shown value where the save holds one. | game scale | An index of the game. Percentages are positions on that scale, not shares of a physical quantity, and nothing is converted into newtons, kilowatts or km/h. | — when no design is fitted to that car. | `designOn` |
| Place among constructors | 1 + number of constructors with a higher value on the car with the same number. | place | Ranked on the raw value, because the shown one is rounded. Equal values share a place. Not given where it is not known whether higher is better. | From three constructors with a value on. | `fieldStanding` |
| Change against the design before | Value of the fitted design − value of the newest finished design with a smaller number. | game scale | What the design changed on paper. Its effect on results cannot be isolated. | No value for the first design of a season. | `referenceDesigns, designChange` |
| Development by day | Value of the newest finished design on each day; it holds until the next one is finished. | game scale | The state of development, not of the car: a finished design may never be fitted. | The median of the field needs a finished design of every constructor. | `developmentByDay` |
| Power unit allocation left | Allowed number of the season − components used. | components | Below zero when the limit was exceeded. | — when the save holds no limit. | `allocationLeft` |

## Patterns

Figures of the windows under Patterns. They read finishing orders, grid places and points of the main races together. The Elo rating is a model of this project, not a value of the game.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Title decided | First round after which no rival can reach the leader with the points that are left; changes of the lead: rounds after which another entrant led than before. | round | Exact for the points rules of the season. A decided title says nothing about when it became likely. | Open while a rival can still catch up. | `titleHistory` |
| Elo rating against teammates | Start 1500. After each race: + 32 × (share of teammates beaten − expected share), expected against one rival = 1 ÷ (1 + 10^((rival − own) ÷ 400)). | rating | Only classified teammates are compared, so both had the same model of car; drivers who change teams tie the pairs together. Equal pairs say nothing about the level of the pair. The window states how many places change with half and with twice the step. | From 10 compared races on. Retirements do not count, because the save does not say why a car stopped. | `eloRatings, eloOrder, eloSwing` |
| Elo rating against the field | The same, compared with every classified car of the race. | rating | Contains the car: it describes driver and car together. | From 10 compared races on. | `eloRatings` |
| Order change | Pairs of cars that finished in the other order than they started ÷ all pairs (normalised Kemény distance). | % | 0 is the order of the grid, about 50 what chance would give, 100 the reverse. Strategy and retirements of others move cars too, so it is no number of overtakes. | From 5 classified cars with a grid place on. | `orderChange, raceOrderChange` |
| Value of a grid place | Per place: starts, wins, podiums, starts with points, mean points per start, mean classified finish. | per start | What was reached from there in this career. Fast cars start in front, so it is no effect of the place alone. | Starts without a stored grid place are left out. | `gridSlots, gridToFinish` |
| Duel | Races in which the first of two drivers finished ahead ÷ races that at least one of them finished. | races | A classified finish beats a retirement. Between different teams it compares the cars as well. | Races that neither finished do not count. | `ahead, duels, sharedPodiums` |
| Streak | Longest unbroken series of starts that meet the condition, and the one still open after the last start. | races | Races a driver did not start neither extend nor end it. Over whole lives the real races before the career come first; a season nobody knows race by race ends a run. | — without such a start. | `runs` |
| Points of another era | Finishing places of the main races × the points of that era. | points | Compares scales, not seasons: everyone would have raced differently. All results count, also where the era dropped the worst; sprints and bonus points are left out. | No value without such races. | `standingsUnder` |
| Gain in the rain, with a safety car | Mean points per start in such races − mean points per start in the others. | points per start | Few races of one kind make a large difference easily; the number of races stands beside it. | From 3 starts of each kind on. | `splitBy` |
| Rolling form | Mean points of the last 3, 5 or 8 starts, after every start. | points per start | Runs on over the winter within the career. | Nothing before there are as many starts. | `rollingPoints` |
| Age on a day | Full years and days between the stored date of birth and the day of the race. | years and days | Dates of the save, so of the game's calendar. A first win before the career has the day of the real race; where only its season is known, the age is one of two years. | — without a stored date of birth. | `ageOn` |

## Comparing seasons

Two seasons of one career side by side. By default both are cut to the rounds that both have run, so that a running season is not measured against a finished one.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Same rounds | Results of the first n rounds of both, n = rounds run in the shorter one. | rounds | The calendars may differ, so round 5 need not be the same circuit; the tab Circuits compares by circuit. | Nothing to compare before the first race. | `firstRounds` |
| Lead in wins | Points between first and second ÷ points of a win in that season. | wins | Makes seasons with different points comparable. | — with one driver only. | `seasonProfile` |
| Winners, constructors as if equal | 1 ÷ Σ share², over wins per driver or points per constructor. | number | The number of equal parties that would share out the wins or points like this (Laakso and Taagepera). 1 is a monopoly. | — without a win or a point. | `seasonProfile` |
| Order changed in the race | Mean order change over the races of the season. | % | See order change. | — when no race has enough classified cars with a grid place. | `seasonProfile` |
| Winner ahead by | Median of the gap between first and second, where both drove the same laps. | seconds | The median, so that one runaway win does not decide it. | — without stored race times. | `seasonProfile` |
| Table against table | Order change between the final positions of those who stand in both. | % | How much the championship order was reshuffled from one season to the other. | From 5 entrants in both on. | `tableChange` |

## Entire career and whole lives

What is counted over every season of a save, and what is added from before it. The figures of the career itself never hold anything from before. A first, an age, a milestone or a lifetime total does, because it would be wrong without: a driver who won in 2016 does not win for the first time in 2026. Before the career stand the real results (F1DB, CC BY 4.0) or, with that switched off, what the save keeps.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Same person | Same date of birth and family name; or the same full name with a date of birth less than 400 days away. | yes or no | An invented driver, or a real one whom the game gave another birthday and name, keeps what the save says. | Without exactly one match nothing is added. Somebody whom an old table names a second time counts once. Two drivers with a birthday who would be the same person are both left out. | `matchDriver` |
| Real season | Two thirds of the known drivers in the final table of the save have the real place, or the real points within one. | yes or no | A season that was played, or changed by a mod, is not the real one and keeps the data of the save. Seasons older than every table of the save are real, because the game begins in 2024. | From three known drivers in the table on. | `realHistory` |
| Constructor before the career | The real constructor with the same place and points (within two) in a final table. | constructor | Names change and the save does not follow, so the tables decide. Older names stay constructors of their own, except Toro Rosso, which the game itself counts under AlphaTauri. | Without a table that fits, the totals of the save stand. Where the save counts more than was found, its total stays as a lower limit. | `realHistory` |
| Lifetime total | Figure of the career + the same figure of every season before it. | as the figure | Shown beside the career, never in place of it. A plus marks a lower limit and says which season is not known in full. | A season without the figure is unknown, not zero. | `reachBack, withReal` |
| First and last time | The earliest and the latest race in which it happened, before the career or in it. | race | A title is dated with the last race of its season. | — where an older season is unknown and could hold an earlier one. | `priorOf` |
| Milestone | The race in which a count of starts, wins, podiums, poles or points reaches 1 or a round number. | race | Counts on from what somebody had before the career. A constructor starts and wins once per race. | Said to be of this career where the count before it is not known exactly. | `milestones, nextMark` |
| Poles of a finished season | Season record of the game, if it counts as many starts as there are results. | poles | The game deletes the qualifying of a season once the next one begins. | — where the two do not agree, and then for the career as well. | `polesFromRecord` |
| Drivers who can still win the title | Drivers whose points + points left ≥ points of the leader, with those who start later in the season counted from the first round. | drivers | Never rises from one round to the next. | Needs the calendar and the points of the season. | `titleHistory` |
| Seasons joined | Rounds of all seasons numbered through; a sprint keeps the number of its weekend. | races | Lets a chart of the workspace run over the career. Points and places begin again with each season. | Who did not race has no value there. | `countThrough, joinChannels` |

## Records

Read from finishing orders, grid places, points and stored times of the main races.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Hat-trick | Started first, won, and set the fastest lap. | races | The first grid place stands for pole, because it is stored for every season. Laps led are not in the save, so there is no grand slam. | Only races with a stored winner. | `weekendFeats` |
| One-two, front row, double podium, sweep | Both cars of a constructor first and second; on the first two grid places; among the first three; all of the first two and the fastest lap. | races | A sweep holds the other three. | Only races with a stored winner. | `weekendFeats` |
| Order at average pace | Laps driven at a moment = start box + pace × (time − time stood in the pits). Pace = own laps ÷ (own race time − own stops), the same all the way. | laps | The film of a race. The grid, the finish, the time and laps of each car and the laps of its stops are stored; the order between them is calculated and says so. Boxes stand 8 m apart. | A car without a stored time stays at its place on the grid until the finish. | `raceMoment` |
| Winning margin | Race time of the second − race time of the winner. | seconds | Small margins can come from a late safety car. | Only where both have a time and drove the same laps. | `winningMargins` |
| Rivals | Races in which two drivers finished directly behind one another. | races | Teammates in equal cars rank high by nature. | Only races both finished. | `rivalries` |
| Halves of a season | Points per race started in the second half − in the first half. | points per race | The second half begins after half of the rounds, rounded down. | From 8 races of a season on, with at least 3 starts in each half. A running season does not count into a mean. | `seasonHalves` |
| Character of a circuit | Wins from the first grid place, mean grid place of the winner, mean order change, share of cars that retired, median winning margin. | per circuit | Few races are held at one circuit, so the number of races stands beside it. | — for each part that is not stored. | `circuitCharacter` |
| Moves that worked | Overtakes ÷ (overtakes + attempts that failed), as counted by the game. | % | The game decides what an attempt is. | Only results that hold both numbers. | `attempts` |

## Season insights

Rule-based findings of the overview. Each appears only when its smallest sample is met and names it. They describe the season so far.

| Metric | Calculation | Unit | How to read it | Without data | Code |
|---|---|---|---|---|---|
| Fastest over one lap | Smallest median gap to pole. | % | See gap to pole. | From 3 timed sessions on. | `seasonInsights` |
| Gains most for the grid slot | Largest places gained for the grid slot, if above zero. | places per race | See the driver metric. | From five finishes on. | `seasonInsights` |
| Most consistent finisher | Smallest spread of classified finishes, then the better median. | places | Only drivers classified in 80 % of their starts who started half of the rounds. | From 5 classified finishes on. | `seasonInsights` |
| Most improved on the season | Largest recent form, if above zero. | points per race | See recent form. | From eight starts on. | `seasonInsights` |
| Closest teammate battle | Smallest absolute median gap between teammates in qualifying. | % | See gap to teammate. | From 3 shared sessions on. | `seasonInsights` |
| Most retirements | Most main races ended early. | retirements | The cause is not in the save. | Not shown without a retirement. | `seasonInsights` |

## Parameters of the analysis workspace

One value per driver and completed round. Stored values are read from the save, calculated ones use the formula.

| Parameter | Origin | Unit | Definition |
|---|---|---|---|
| Points in round | Stored | pts | Points the game awarded in the round's main race plus its sprint, if any. |
| Cumulative points | Calculated | pts | Running sum of points in round, from round 1 to this round. |
| Championship position | Calculated | pos | Position in the standings after this round: points, then countback on main-race finishes (most wins, then second places, and so on). |
| Gap to leader | Calculated | pts | Leader's cumulative points − driver's cumulative points after this round (0 for the leader). |
| Qualifying position | Stored | pos | Qualifying classification as stored by the game (before grid penalties). |
| Gap to pole | Calculated | % | (lap in the driver's last qualifying stage ÷ pole sitter's lap − 1) × 100. Below zero when a lap in an earlier stage was faster than the pole lap. |
| Gap to stage best | Calculated | % | (lap in the driver's last qualifying stage ÷ best lap of that same stage − 1) × 100. Same track conditions for both laps, unlike the gap to pole. |
| Gap to teammate | Calculated | % | (driver's lap ÷ teammate's lap − 1) × 100, both from the last stage in which the two set a lap. Below zero = faster than the teammate. |
| Qualifying stage reached | Stored | stage | Last qualifying stage the driver took part in: 1, 2 or 3. |
| Sprint qualifying position | Calculated | pos | Place in the last stage of sprint qualifying the driver took part in. The save keeps the stages of this session, not a final list. Only rounds with a sprint have a value. |
| Sprint qualifying gap | Calculated | % | (lap in the driver's last stage of sprint qualifying ÷ best lap of that same stage − 1) × 100. Only rounds with a sprint have a value. |
| Sprint finish | Stored | pos | Classified finishing position of the sprint as stored by the game. Empty for a retirement and for a round without a sprint. |
| Grid position | Stored | pos | Main-race starting position as stored by the game (after penalties). |
| Finishing position | Stored | pos | Classified main-race finishing position. Retirements, disqualifications and non-starts have none (gap, shown as an event). |
| Positions gained | Calculated | places | Grid position − finishing position, for classified finishes with a recorded grid. Not an overtake count. |
| Qualifying to finish | Calculated | places | Qualifying position − finishing position, for classified finishes with a qualifying result. Unlike positions gained it starts from qualifying, so grid penalties count against the driver. |
| Average race lap gap | Calculated | % | (race time ÷ laps completed) against the same value of the winner, in %. Classified finishers, lapped cars included. Fuel, tyres, stops and safety cars are part of it, so it is not clean pace. |
| Best race lap gap | Calculated | % | (driver's best race lap ÷ best lap of the race − 1) × 100, classified finishers. Fuel load and tyres of either lap are not known. |
| Race distance completed | Calculated | % | Laps completed ÷ laps completed by the race winner × 100, for every starter. Shows how far a retirement got; lapped finishers are below 100 as well. |
| Finish, 3-round average | Calculated | pos | Mean of the driver's classified finishing positions in this round and the two before it; rounds without a classified finish are left out, not counted as zero. |
| Sponsor target | Stored | pos | Finishing position the driver's race sponsor asked for, at the difficulty that was chosen. The game sets it before each race, so it reads as its expectation of driver and car. |
| Finish against the target | Calculated | places | Sponsor target − finishing position, for classified finishes. Above zero = better than asked. |

<!-- metrics:end -->

## Colours of several series

At most five lines carry a colour; the rest of the field is grey. Two series of one chart never share a colour: when
team colours are too close (OKLab distance, also for red- and green-blind vision), the later series takes a neutral
palette colour. Teammates in a comparison always do. See `src/lib/color.ts`.

## What Fusion does not calculate

| Question | Why not |
|---|---|
| Lap by lap pace, stints, tyre wear, fuel | The save holds totals, best laps and pit stops, not single laps. The session tables with laps are empty between races. |
| Overtakes as a ranking of drivers | The counts are stored, but cars that start further back pass more. The race page shows them as stored. |
| Reasons for retirements, reliability of a car | Only the status is stored. |
| Effect of one upgrade | Rounds before and after also differ in circuit, weather and the rivals' upgrades. |
| Overall rating of a car or driver | The game's weights are not in the save. Attributes are shown one by one, with their plain mean. |
| Chances of winning the title | It would need a model of the rest of the season. Fusion shows what is still possible, exactly. |
| Balance on any day | The game moves some money without a transaction. Only balances of dated states are shown. |
| Verdict on the cost cap | The stored projection is the game's own estimate; Fusion shows spending booked so far. |
