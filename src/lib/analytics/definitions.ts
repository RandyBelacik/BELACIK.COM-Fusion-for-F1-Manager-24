import { DISTRIBUTION_MIN } from "./driver-metrics";
import { TEAMMATE_MARGIN_MIN } from "./head-to-head";
import { PARAMETERS } from "./parameters";
import { ELO_K, ELO_MIN, ELO_START, ORDER_MIN, SPLIT_MIN } from "./patterns";
import { QUALIFYING_MIN } from "./qualifying";
import { HALF_MIN } from "./records";

/**
 * Written definition of every calculated figure. /docs/methodology renders this list and `npm run docs:metrics`
 * writes it into docs/ANALYTICS_METHODOLOGY.md, so page and document cannot differ (tests/definitions.test.ts).
 */
export type MetricDefinition = {
  name: string;
  /** How it is calculated. */
  formula: string;
  unit: string;
  /** How to read it, with its limits. */
  reading: string;
  /** What happens without data, and the smallest sample. */
  missing: string;
  /** Function in src/lib/analytics. */
  code: string;
};
export type MetricGroup = { id: string; title: string; intro: string; metrics: MetricDefinition[] };

const NONE = "No value without such races.";

export const METRIC_GROUPS: MetricGroup[] = [
  {
    id: "championship",
    title: "Championship",
    intro: "Standings are calculated from the stored results on every request and never stored, so table, chart and results always agree. On import they are compared with the game's own tables.",
    metrics: [
      { name: "Standings", formula: "Sum of race and sprint points. Level on points: more main-race wins, then more second places, and so on.", unit: "points", reading: "The countback of the FIA sporting regulations. Entrants still level share a position.", missing: "An entrant without a result is not listed.", code: "driverStandings, constructorStandings" },
      { name: "Lead by round", formula: "Points of a driver after a round − points of the best of the others.", unit: "points", reading: "Below zero while someone else leads.", missing: "Only rounds with results.", code: "leadByRound" },
      { name: "Movement", formula: "Position before the latest round − position after it, both from the full standings.", unit: "places", reading: "Positive means climbed.", missing: "Marked new without an earlier result; nothing before the second round.", code: "standingsMovement" },
      { name: "Points still available", formula: "For every round not yet run: the points of a win, for constructors first and second, plus bonus points and sprints in force.", unit: "points", reading: "An upper limit, not a forecast. The rules come from the save; for seasons without stored rules they are read off the results and marked.", missing: "Unknown before the first result of a season without stored rules.", code: "pointsAvailable" },
      { name: "Can still win", formula: "Own points + points available > leader's points; when equal, own wins + remaining races ≥ leader's wins.", unit: "yes or no", reading: "Exact for each rival alone. It says what is possible, not what is likely.", missing: "Not shown for a season without results.", code: "titleStatus" },
      { name: "Points to clinch", formula: "Second's points + points available − leader's points + 1.", unit: "points", reading: "What the leader needs so that nobody can catch up whatever the rivals score.", missing: "0 once the title is decided.", code: "titleStatus" },
      { name: "Swing per round", formula: "(leader's points − second's points + 1) ÷ remaining races.", unit: "points per race", reading: "How much second must gain on the leader in every remaining race.", missing: "Not shown once decided.", code: "titleStatus" },
      { name: "Won from first on the grid", formula: "Main races won by the driver who started first ÷ races with a known first starter and a winner.", unit: "races", reading: "The grid, not qualifying: a grid penalty can move the fastest qualifier back.", missing: NONE, code: "wonFromP1" },
      { name: "Places changed", formula: "Σ |grid − finish| of the classified finishers of a race.", unit: "places", reading: "How much the order moved. It is not a number of overtakes: stops and retirements move cars too.", missing: "Finishers without a grid position are left out.", code: "placesChanged" },
    ],
  },
  {
    id: "driver",
    title: "Driver",
    intro: "A start is a main-race result other than did not start; sprints are not starts. The team is always the one of that race. Every value contains the car: only the comparison of teammates takes it out.",
    metrics: [
      { name: "Average finish", formula: "Mean finishing position of classified main races.", unit: "position", reading: "Read it with the retirements: they are left out, not counted as last.", missing: "No value without a classified finish.", code: "computeDriverStats" },
      { name: "Race points per start", formula: "Main-race points ÷ starts.", unit: "points", reading: "Sprint points are counted apart, because seasons differ in the number of sprints. A retirement counts as a start with 0 points.", missing: "No value without a start.", code: "scoringRate" },
      { name: "Starts in the points", formula: "Starts with points ÷ starts.", unit: "%", reading: "How often a start paid, whatever the amount.", missing: "No value without a start.", code: "scoringRate" },
      { name: "Finish distribution", formula: "Median and quartiles of classified finishes (linear interpolation); the spread is the upper minus the lower quartile.", unit: "position", reading: "A small spread is consistent, not necessarily good.", missing: `From ${DISTRIBUTION_MIN} classified finishes on.`, code: "finishDistribution" },
      { name: "Race pace to the winner", formula: "(own race time ÷ own laps) ÷ (winner's race time ÷ winner's laps) − 1; the season value is the median.", unit: "%", reading: "Average pace over the whole race with fuel, tyres, stops and safety cars. It is not clean pace.", missing: "Classified finishes with a stored time; the median from three races on.", code: "raceGaps, medianOf" },
      { name: "Best lap to the fastest", formula: "Own best lap ÷ best lap of the race − 1; the season value is the median.", unit: "%", reading: "Depends on tyres and fuel at the time of the lap.", missing: "Classified finishes with a stored lap; from three races on.", code: "bestLapGaps" },
      { name: "Sponsor targets met", formula: "Races in which the driver's sponsor target was met ÷ races with a stored target.", unit: "%", reading: "The game asks every driver for a finishing position before each race, so this measures a season against its expectation of driver and car. The outcome is the game's own: a retirement is a miss. Difficulty is chosen per race and most often medium.", missing: "From five races with a target on.", code: "sponsorTargets" },
      { name: "Places gained for the grid slot", formula: "(grid − finish) minus the season's mean of everyone who started from the same part of the grid (1–3, 4–6, 7–10, 11–15, 16 and lower).", unit: "places per race", reading: "A plain gain favours cars that start at the back. This compares a driver with others who had the same room to gain.", missing: "At least five finishes of the driver and ten of the grid part.", code: "gridAdjustedGain" },
      { name: "Grid to result", formula: "Starts from a grid range that ended in a win, a podium or points ÷ all starts from that range.", unit: "starts", reading: "Always shown as a count, because the samples are small. A retirement counts as not converted.", missing: "Not shown without such starts.", code: "startConversion" },
      { name: "Retirement rate", formula: "Retirements ÷ starts with the 95 % Wilson interval.", unit: "%", reading: "The save records that a car retired, not why, so this is not a reliability rating of the car.", missing: "No value without a start.", code: "retirementRate" },
      { name: "Longest run of finishes", formula: "Most main-race starts of one driver in a row that all ended in a classified finish.", unit: "starts", reading: "A race the driver did not start neither adds to the run nor ends it. A retirement or a disqualification ends it.", missing: "Not shown without a classified finish.", code: "longestFinishing" },
      { name: "Where cars stop", formula: "Laps completed by a retired car ÷ laps of the race, sorted into ten equal parts.", unit: "retirements", reading: "It says when cars stop, not why: the cause is not in the save.", missing: "Retirements without stored laps are left out and counted beside it.", code: "stopTenths" },
      { name: "Recent form", formula: "Mean race points of the last five starts − mean of the earlier starts of the season.", unit: "points per race", reading: "Compares a driver with their own season. It predicts nothing.", missing: "From eight starts on.", code: "formDelta" },
      { name: "Poles", formula: "Races in which the driver was first in qualifying.", unit: "count", reading: "The qualifying classification, not the grid.", missing: "No value when the save no longer holds qualifying of a race the driver took part in.", code: "computeDriverStats" },
    ],
  },
  {
    id: "qualifying",
    title: "Qualifying",
    intro: "Percentages of the lap time, because circuits differ in length: 0.5 % is 0.4 s on a lap of 80 s. Sprint qualifying is a session of its own: the same measures, shown apart and never mixed in. The game deletes qualifying when a season ends, so past seasons have it only when a save from that season was imported.",
    metrics: [
      { name: "Gap to pole", formula: "Own lap in the last stage reached ÷ pole lap − 1; the season value is the median.", unit: "%", reading: "The track is usually faster in Q3, so drivers out in Q1 look slower than they are. Use the gap to the stage best for them.", missing: `Median from ${QUALIFYING_MIN} sessions on.`, code: "poleGaps, medianGap" },
      { name: "Gap to stage best", formula: "Own lap in the last stage reached ÷ best lap of the same stage − 1.", unit: "%", reading: "Same conditions for both laps.", missing: `Median from ${QUALIFYING_MIN} sessions on.`, code: "stageGaps" },
      { name: "Gap to teammate", formula: "Own lap ÷ teammate's lap − 1 in the last stage in which both set a lap.", unit: "%", reading: "Negative is faster. The nearest thing to a comparison of drivers, because the car is the same model.", missing: `Races in which exactly these two drove for the team; median from ${QUALIFYING_MIN} on.`, code: "teammateGaps" },
      { name: "Order of sprint qualifying", formula: "Place in the last stage a driver took part in (SQ1, SQ2 or SQ3), with the lap of that stage.", unit: "place", reading: "The save keeps the stages but no final list of this session. For the qualifying of the race it keeps both, and there the same rule gives the stored list.", missing: "No value without stored stages. The grid of a sprint is not in the save, so a penalty before the sprint cannot be seen.", code: "orderFromStages" },
      { name: "Car pace over the season", formula: "Best Q1 lap of a team ÷ median of all teams' best Q1 laps − 1. Change: median of the last five rounds − median of the first five.", unit: "%", reading: "Q1, because every car runs in it. The change contains development and circuits together and is not the effect of a single part.", missing: "The change needs eight rounds. The slope per round is the median of all pairwise slopes (Theil–Sen), from five rounds on.", code: "qualifyingTrend" },
    ],
  },
  {
    id: "head-to-head",
    title: "Head to head",
    intro: "Counts say how often one driver was ahead, margins by how much.",
    metrics: [
      { name: "Races ahead", formula: "Main races both started in which one finished ahead. A classified finish beats a retirement.", unit: "races", reading: "Across different teams it compares the cars as much as the drivers.", missing: "A race neither finished counts for nobody.", code: "headToHead" },
      { name: "Finish margin of teammates", formula: "Median of own finish − teammate's finish over races both finished for the same team.", unit: "places", reading: "Retirements are left out, so read it next to the count.", missing: `From ${TEAMMATE_MARGIN_MIN} such races on.`, code: "headToHead" },
    ],
  },
  {
    id: "constructor",
    title: "Constructor",
    intro: "Every value uses the team a driver raced for in that session.",
    metrics: [
      { name: "Points per weekend", formula: "Team points, sprints included ÷ race weekends.", unit: "points", reading: "Compare within a season: sprint counts differ between seasons.", missing: "No value without a race.", code: "computeTeamStats" },
      { name: "Share of points", formula: "Team points ÷ all points awarded, and ÷ the most a team could have scored in the rounds run.", unit: "%", reading: "The second share is 100 % for a team that finished first and second in everything.", missing: "The second share needs known rules.", code: "pointsShare" },
      { name: "Share of the points over time", formula: "Points of a constructor or driver over the last five race weekends of the season ÷ points of everybody over the same weekends.", unit: "%", reading: "Shows who was strong when. Early in a season fewer weekends count, so it moves faster there; it starts anew with every season.", missing: "Weekends without any points are left out.", code: "pointStream" },
      { name: "Share of the top scorer", formula: "Points of the team's best scorer ÷ team points.", unit: "%", reading: "50 % means both drivers scored the same. Marked when a third driver took part.", missing: "From five rounds and ten points on.", code: "leadDriverShare" },
      { name: "Both cars", formula: "Races in which both cars scored, finished on the podium or were classified ÷ races with two cars.", unit: "races", reading: "Shows whether a result rests on one car.", missing: "Races with fewer than two cars are left out.", code: "bothCars" },
      { name: "Points gap to a rival", formula: "Difference of the points of the better-placed car of each race + difference of the other car + difference in sprints.", unit: "points", reading: "The three parts add up to the gap in the table. The better car is chosen race by race, so it is not one driver. The rounds listed with it are the three largest differences in the direction of the gap, and any equal to the third.", missing: "A race with one car counts nothing for the second.", code: "pointsGap" },
      { name: "Circuit types", formula: "Mean race points on a circuit type − the team's mean of the same season, over all imported seasons.", unit: "points per race", reading: "Marked as clear only when the difference is at least one point and larger than its sampling error (99 %). Most are not.", missing: "From six races of a type on.", code: "circuitTypeEffect" },
      { name: "Cost per point", formula: "Operating cost in the ledger ÷ points of the same period.", unit: "$", reading: "Wages, car development, upkeep, power units and incidents. Buildings and hiring are investments and left out. It describes spending, not efficiency.", missing: "From ten points on.", code: "operatingCost, costPerPoint" },
    ],
  },
  {
    id: "operations",
    title: "Operations",
    intro: "Contracts, money, facilities and parts are the state on a date. Older dates are known only from saves that were imported.",
    metrics: [
      { name: "Usual pit stop", formula: "Median stationary time of stops without an incident and without a new front wing.", unit: "s", reading: "The stationary time is the sum of the stored stages, incident delay included. A wing change adds the same 7.5 s for everyone.", missing: "No value without such stops.", code: "pitCrew" },
      { name: "Spread of stops", formula: "Upper − lower quartile of the same stops.", unit: "s", reading: "Lower is steadier.", missing: "From four such stops on.", code: "pitCrew" },
      { name: "Time lost per stop", formula: "Σ incident delay ÷ all stops.", unit: "s", reading: "Separates errors from normal speed.", missing: "0 when no stop had an incident.", code: "pitCrew" },
      { name: "Change of balance", formula: "Stored balance of one state − stored balance of the state before, next to the cash the ledger booked in between.", unit: "$", reading: "The game moves some money without a transaction. The difference is shown as unexplained and never spread over days.", missing: "The booked part is unknown when the ledger restarted in between (1 January).", code: "balanceSteps" },
      { name: "Income and spending", formula: "Sum of ledger entries by type. Positive entries for power units are credits against the cost cap, not cash, and left out.", unit: "$", reading: "The ledger covers the current year only.", missing: "—", code: "financeByCategory" },
      { name: "Mean of attributes", formula: "Mean of a person's stored attributes on a scale of 0 to 100.", unit: "0 to 100", reading: "A summary of Fusion, not the game's overall rating, whose weights are not in the save.", missing: "No value without attributes.", code: "attributeAverage, ratingOf" },
    ],
  },
  {
    id: "car",
    title: "Car engineering",
    intro: "Figures of the car page. Each belongs to one part and one value. They are never added up into a rating of the car: neither the save nor the developer says how much a part counts.",
    metrics: [
      { name: "Game value", formula: "The value as the game shows it: stored raw value on a scale of 0 to 1,000, or the stored shown value where the save holds one.", unit: "game scale", reading: "An index of the game. Percentages are positions on that scale, not shares of a physical quantity, and nothing is converted into newtons, kilowatts or km/h.", missing: "— when no design is fitted to that car.", code: "designOn" },
      { name: "Place among constructors", formula: "1 + number of constructors with a higher value on the car with the same number.", unit: "place", reading: "Ranked on the raw value, because the shown one is rounded. Equal values share a place. Not given where it is not known whether higher is better.", missing: "From three constructors with a value on.", code: "fieldStanding" },
      { name: "Change against the design before", formula: "Value of the fitted design − value of the newest finished design with a smaller number.", unit: "game scale", reading: "What the design changed on paper. Its effect on results cannot be isolated.", missing: "No value for the first design of a season.", code: "referenceDesigns, designChange" },
      { name: "Development by day", formula: "Value of the newest finished design on each day; it holds until the next one is finished.", unit: "game scale", reading: "The state of development, not of the car: a finished design may never be fitted.", missing: "The median of the field needs a finished design of every constructor.", code: "developmentByDay" },
      { name: "Power unit allocation left", formula: "Allowed number of the season − components used.", unit: "components", reading: "Below zero when the limit was exceeded.", missing: "— when the save holds no limit.", code: "allocationLeft" },
    ],
  },
  {
    id: "patterns",
    title: "Patterns",
    intro: "Figures of the windows under Patterns. They read finishing orders, grid places and points of the main races together. The Elo rating is a model of this project, not a value of the game.",
    metrics: [
      { name: "Title decided", formula: "First round after which no rival can reach the leader with the points that are left; changes of the lead: rounds after which another entrant led than before.", unit: "round", reading: "Exact for the points rules of the season. A decided title says nothing about when it became likely.", missing: "Open while a rival can still catch up.", code: "titleHistory" },
      { name: "Elo rating against teammates", formula: `Start ${ELO_START}. After each race: + ${ELO_K} × (share of teammates beaten − expected share), expected against one rival = 1 ÷ (1 + 10^((rival − own) ÷ 400)).`, unit: "rating", reading: "Only classified teammates are compared, so both had the same model of car; drivers who change teams tie the pairs together. Equal pairs say nothing about the level of the pair. The window states how many places change with half and with twice the step.", missing: `From ${ELO_MIN} compared races on. Retirements do not count, because the save does not say why a car stopped.`, code: "eloRatings, eloOrder, eloSwing" },
      { name: "Elo rating against the field", formula: "The same, compared with every classified car of the race.", unit: "rating", reading: "Contains the car: it describes driver and car together.", missing: `From ${ELO_MIN} compared races on.`, code: "eloRatings" },
      { name: "Order change", formula: "Pairs of cars that finished in the other order than they started ÷ all pairs (normalised Kemény distance).", unit: "%", reading: "0 is the order of the grid, about 50 what chance would give, 100 the reverse. Strategy and retirements of others move cars too, so it is no number of overtakes.", missing: `From ${ORDER_MIN} classified cars with a grid place on.`, code: "orderChange, raceOrderChange" },
      { name: "Value of a grid place", formula: "Per place: starts, wins, podiums, starts with points, mean points per start, mean classified finish.", unit: "per start", reading: "What was reached from there in this career. Fast cars start in front, so it is no effect of the place alone.", missing: "Starts without a stored grid place are left out.", code: "gridSlots, gridToFinish" },
      { name: "Duel", formula: "Races in which the first of two drivers finished ahead ÷ races that at least one of them finished.", unit: "races", reading: "A classified finish beats a retirement. Between different teams it compares the cars as well.", missing: "Races that neither finished do not count.", code: "ahead, duels, sharedPodiums" },
      { name: "Streak", formula: "Longest unbroken series of starts that meet the condition, and the one still open after the last start.", unit: "races", reading: "Races a driver did not start neither extend nor end it. Over whole lives the real races before the career come first; a season nobody knows race by race ends a run.", missing: "— without such a start.", code: "runs" },
      { name: "Points of another era", formula: "Finishing places of the main races × the points of that era.", unit: "points", reading: "Compares scales, not seasons: everyone would have raced differently. All results count, also where the era dropped the worst; sprints and bonus points are left out.", missing: NONE, code: "standingsUnder" },
      { name: "Gain in the rain, with a safety car", formula: "Mean points per start in such races − mean points per start in the others.", unit: "points per start", reading: "Few races of one kind make a large difference easily; the number of races stands beside it.", missing: `From ${SPLIT_MIN} starts of each kind on.`, code: "splitBy" },
      { name: "Rolling form", formula: "Mean points of the last 3, 5 or 8 starts, after every start.", unit: "points per start", reading: "Runs on over the winter within the career.", missing: "Nothing before there are as many starts.", code: "rollingPoints" },
      { name: "Age on a day", formula: "Full years and days between the stored date of birth and the day of the race.", unit: "years and days", reading: "Dates of the save, so of the game's calendar. A first win before the career has the day of the real race; where only its season is known, the age is one of two years.", missing: "— without a stored date of birth.", code: "ageOn" },
    ],
  },
  {
    id: "seasons",
    title: "Comparing seasons",
    intro: "Two seasons of one career side by side. By default both are cut to the rounds that both have run, so that a running season is not measured against a finished one.",
    metrics: [
      { name: "Same rounds", formula: "Results of the first n rounds of both, n = rounds run in the shorter one.", unit: "rounds", reading: "The calendars may differ, so round 5 need not be the same circuit; the tab Circuits compares by circuit.", missing: "Nothing to compare before the first race.", code: "firstRounds" },
      { name: "Lead in wins", formula: "Points between first and second ÷ points of a win in that season.", unit: "wins", reading: "Makes seasons with different points comparable.", missing: "— with one driver only.", code: "seasonProfile" },
      { name: "Winners, constructors as if equal", formula: "1 ÷ Σ share², over wins per driver or points per constructor.", unit: "number", reading: "The number of equal parties that would share out the wins or points like this (Laakso and Taagepera). 1 is a monopoly.", missing: "— without a win or a point.", code: "seasonProfile" },
      { name: "Order changed in the race", formula: "Mean order change over the races of the season.", unit: "%", reading: "See order change.", missing: "— when no race has enough classified cars with a grid place.", code: "seasonProfile" },
      { name: "Winner ahead by", formula: "Median of the gap between first and second, where both drove the same laps.", unit: "seconds", reading: "The median, so that one runaway win does not decide it.", missing: "— without stored race times.", code: "seasonProfile" },
      { name: "Table against table", formula: "Order change between the final positions of those who stand in both.", unit: "%", reading: "How much the championship order was reshuffled from one season to the other.", missing: `From ${ORDER_MIN} entrants in both on.`, code: "tableChange" },
    ],
  },
  {
    id: "career",
    title: "Entire career and whole lives",
    intro: "What is counted over every season of a save, and what is added from before it. The figures of the career itself never hold anything from before. A first, an age, a milestone or a lifetime total does, because it would be wrong without: a driver who won in 2016 does not win for the first time in 2026. Before the career stand the real results (F1DB, CC BY 4.0) or, with that switched off, what the save keeps.",
    metrics: [
      { name: "Same person", formula: "Same date of birth and family name; or the same full name with a date of birth less than 400 days away.", unit: "yes or no", reading: "An invented driver, or a real one whom the game gave another birthday and name, keeps what the save says.", missing: "Without exactly one match nothing is added. Somebody whom an old table names a second time counts once. Two drivers with a birthday who would be the same person are both left out.", code: "matchDriver" },
      { name: "Real season", formula: "Two thirds of the known drivers in the final table of the save have the real place, or the real points within one.", unit: "yes or no", reading: "A season that was played, or changed by a mod, is not the real one and keeps the data of the save. Seasons older than every table of the save are real, because the game begins in 2024.", missing: "From three known drivers in the table on.", code: "realHistory" },
      { name: "Constructor before the career", formula: "The real constructor with the same place and points (within two) in a final table.", unit: "constructor", reading: "Names change and the save does not follow, so the tables decide. Older names stay constructors of their own, except Toro Rosso, which the game itself counts under AlphaTauri.", missing: "Without a table that fits, the totals of the save stand. Where the save counts more than was found, its total stays as a lower limit.", code: "realHistory" },
      { name: "Lifetime total", formula: "Figure of the career + the same figure of every season before it.", unit: "as the figure", reading: "Shown beside the career, never in place of it. A plus marks a lower limit and says which season is not known in full.", missing: "A season without the figure is unknown, not zero.", code: "reachBack, withReal" },
      { name: "First and last time", formula: "The earliest and the latest race in which it happened, before the career or in it.", unit: "race", reading: "A title is dated with the last race of its season.", missing: "— where an older season is unknown and could hold an earlier one.", code: "priorOf" },
      { name: "Milestone", formula: "The race in which a count of starts, wins, podiums, poles or points reaches 1 or a round number.", unit: "race", reading: "Counts on from what somebody had before the career. A constructor starts and wins once per race.", missing: "Said to be of this career where the count before it is not known exactly.", code: "milestones, nextMark" },
      { name: "Poles of a finished season", formula: "Season record of the game, if it counts as many starts as there are results.", unit: "poles", reading: "The game deletes the qualifying of a season once the next one begins.", missing: "— where the two do not agree, and then for the career as well.", code: "polesFromRecord" },
      { name: "Drivers who can still win the title", formula: "Drivers whose points + points left ≥ points of the leader, with those who start later in the season counted from the first round.", unit: "drivers", reading: "Never rises from one round to the next.", missing: "Needs the calendar and the points of the season.", code: "titleHistory" },
      { name: "Seasons joined", formula: "Rounds of all seasons numbered through; a sprint keeps the number of its weekend.", unit: "races", reading: "Lets a chart of the workspace run over the career. Points and places begin again with each season.", missing: "Who did not race has no value there.", code: "countThrough, joinChannels" },
    ],
  },
  {
    id: "records",
    title: "Records",
    intro: "Read from finishing orders, grid places, points and stored times of the main races.",
    metrics: [
      { name: "Hat-trick", formula: "Started first, won, and set the fastest lap.", unit: "races", reading: "The first grid place stands for pole, because it is stored for every season. Laps led are not in the save, so there is no grand slam.", missing: "Only races with a stored winner.", code: "weekendFeats" },
      { name: "One-two, front row, double podium, sweep", formula: "Both cars of a constructor first and second; on the first two grid places; among the first three; all of the first two and the fastest lap.", unit: "races", reading: "A sweep holds the other three.", missing: "Only races with a stored winner.", code: "weekendFeats" },
      { name: "Order at average pace", formula: "Laps driven at a moment = start box + pace × (time − time stood in the pits). Pace = own laps ÷ (own race time − own stops), the same all the way.", unit: "laps", reading: "The film of a race. The grid, the finish, the time and laps of each car and the laps of its stops are stored; the order between them is calculated and says so. Boxes stand 8 m apart.", missing: "A car without a stored time stays at its place on the grid until the finish.", code: "raceMoment" },
      { name: "Winning margin", formula: "Race time of the second − race time of the winner.", unit: "seconds", reading: "Small margins can come from a late safety car.", missing: "Only where both have a time and drove the same laps.", code: "winningMargins" },
      { name: "Rivals", formula: "Races in which two drivers finished directly behind one another.", unit: "races", reading: "Teammates in equal cars rank high by nature.", missing: "Only races both finished.", code: "rivalries" },
      { name: "Halves of a season", formula: "Points per race started in the second half − in the first half.", unit: "points per race", reading: "The second half begins after half of the rounds, rounded down.", missing: `From ${HALF_MIN * 2} races of a season on, with at least ${HALF_MIN - 1} starts in each half. A running season does not count into a mean.`, code: "seasonHalves" },
      { name: "Character of a circuit", formula: "Wins from the first grid place, mean grid place of the winner, mean order change, share of cars that retired, median winning margin.", unit: "per circuit", reading: "Few races are held at one circuit, so the number of races stands beside it.", missing: "— for each part that is not stored.", code: "circuitCharacter" },
      { name: "Moves that worked", formula: "Overtakes ÷ (overtakes + attempts that failed), as counted by the game.", unit: "%", reading: "The game decides what an attempt is.", missing: "Only results that hold both numbers.", code: "attempts" },
    ],
  },
  {
    id: "insights",
    title: "Season insights",
    intro: "Rule-based findings of the overview. Each appears only when its smallest sample is met and names it. They describe the season so far.",
    metrics: [
      { name: "Fastest over one lap", formula: "Smallest median gap to pole.", unit: "%", reading: "See gap to pole.", missing: `From ${QUALIFYING_MIN} timed sessions on.`, code: "seasonInsights" },
      { name: "Gains most for the grid slot", formula: "Largest places gained for the grid slot, if above zero.", unit: "places per race", reading: "See the driver metric.", missing: "From five finishes on.", code: "seasonInsights" },
      { name: "Most consistent finisher", formula: "Smallest spread of classified finishes, then the better median.", unit: "places", reading: "Only drivers classified in 80 % of their starts who started half of the rounds.", missing: `From ${DISTRIBUTION_MIN} classified finishes on.`, code: "seasonInsights" },
      { name: "Most improved on the season", formula: "Largest recent form, if above zero.", unit: "points per race", reading: "See recent form.", missing: "From eight starts on.", code: "seasonInsights" },
      { name: "Closest teammate battle", formula: "Smallest absolute median gap between teammates in qualifying.", unit: "%", reading: "See gap to teammate.", missing: `From ${QUALIFYING_MIN} shared sessions on.`, code: "seasonInsights" },
      { name: "Most retirements", formula: "Most main races ended early.", unit: "retirements", reading: "The cause is not in the save.", missing: "Not shown without a retirement.", code: "seasonInsights" },
    ],
  },
];

const cell = (s: string) => s.replaceAll("|", "\\|");
/** The definitions as Markdown, written between two markers of docs/ANALYTICS_METHODOLOGY.md. */
export function definitionsMarkdown(): string {
  const groups = METRIC_GROUPS.map((g) =>
    [`## ${g.title}`, "", g.intro, "", "| Metric | Calculation | Unit | How to read it | Without data | Code |", "|---|---|---|---|---|---|", ...g.metrics.map((m) => `| ${[m.name, m.formula, m.unit, m.reading, m.missing].map(cell).join(" | ")} | \`${m.code}\` |`)].join("\n"),
  );
  const parameters = [
    "## Parameters of the analysis workspace",
    "",
    "One value per driver and completed round. Stored values are read from the save, calculated ones use the formula.",
    "",
    "| Parameter | Origin | Unit | Definition |",
    "|---|---|---|---|",
    ...PARAMETERS.map((p) => `| ${p.label} | ${p.provenance === "measured" ? "Stored" : "Calculated"} | ${p.unit} | ${cell(p.formula)} |`),
  ].join("\n");
  return [...groups, parameters].join("\n\n");
}
