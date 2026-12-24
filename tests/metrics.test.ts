/** Metrics beyond totals: championship arithmetic, qualifying pace, distributions, constructor and state comparison. */
import { describe, expect, it } from "vitest";
import {
  bandGains,
  bestLapGaps,
  bothCars,
  decisiveRounds,
  pointsGap,
  circuitTypeEffect,
  compareStates,
  constructorStandings,
  costPerPoint,
  driverStandings,
  effectiveNumber,
  finishDistribution,
  formDelta,
  gridAdjustedGain,
  leadDriverShare,
  medianGap,
  medianOf,
  orderFromStages,
  nextInTable,
  operatingCost,
  pointsAvailable,
  pointsShare,
  poleGaps,
  qualifyingTrend,
  quantile,
  raceGaps,
  longestFinishing,
  retirementRate,
  stopTenths,
  rulesFromResults,
  scoringRate,
  seasonInsights,
  stageGaps,
  stageRates,
  sponsorTargets,
  startConversion,
  teammateGaps,
  teamRaceGap,
  theilSen,
  titleHistory,
  titleStatus,
  unbooked,
  wilson,
  wonFromP1,
  type CareerState,
  type PointsRules,
  type StageFact,
} from "@/lib/analytics";
import { fmtMargin } from "@/lib/format";
import { quali, res } from "./helpers/facts";

const RULES: PointsRules = { racePoints: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], sprintPoints: [8, 7, 6, 5, 4, 3, 2, 1], fastestLapPoint: true, polePoint: false, doubleLastRace: false, derived: false };
const calendar = (done: number, total: number, sprints: number[] = []) => Array.from({ length: total }, (_, i) => ({ round: i + 1, completed: i < done, sprint: sprints.includes(i + 1) }));
const stage = (driverId: number, round: number, n: number, lapMs: number | null, extra: Partial<StageFact> = {}): StageFact => ({ raceId: round, seasonId: 1, round, driverId, teamId: 100 + Math.ceil(driverId / 2), position: 1, stage: n, lapMs, shootout: false, ...extra });

describe("statistics", () => {
  it("interpolates quantiles and returns null instead of zero", () => {
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([], 0.5)).toBeNull();
  });
  it("keeps a Wilson interval inside 0 to 1, also for no and all hits", () => {
    expect(wilson(0, 0)).toBeNull();
    expect(wilson(0, 11)).toMatchObject({ rate: 0, low: 0 });
    expect(wilson(0, 11)!.high).toBeCloseTo(0.2588, 3);
    expect(wilson(4, 11)!.low).toBeCloseTo(0.1517, 3);
    expect(wilson(11, 11)!.high).toBe(1);
  });
  it("does not let one outlier turn a trend, and counts equal winners", () => {
    expect(theilSen([1, 2, 3, 4, 90].map((y, x) => ({ x, y })))).toBe(1);
    expect(theilSen([{ x: 1, y: 1 }])).toBeNull();
    expect(effectiveNumber([5, 5])).toBe(2);
    expect(effectiveNumber([0, 0])).toBeNull();
  });
});

describe("title arithmetic", () => {
  it("adds up what is left, per driver and per team", () => {
    // Two races, one with a sprint: (25 + 1) × 2 + 8, and (43 + 1) × 2 + 15.
    expect(pointsAvailable(calendar(3, 5, [2, 5]), RULES, "driver")).toBe(60);
    expect(pointsAvailable(calendar(3, 5, [2, 5]), RULES, "constructor")).toBe(103);
    expect(pointsAvailable(calendar(5, 5), RULES, "driver")).toBe(0);
    expect(pointsAvailable(calendar(3, 5), { ...RULES, doubleLastRace: true }, "driver")).toBe(78);
  });
  const row = (key: number, points: number, wins = 0, position = key) => ({ key, position, points, wins, podiums: wins, finishCounts: [wins] });

  it("keeps a rival alive on level points only when enough wins are possible", () => {
    const s = titleStatus([row(1, 50, 3), row(2, 24, 2), row(3, 24, 0)], 26, 1)!;
    expect([...s.alive]).toEqual([1, 2]);
    expect(s).toMatchObject({ champion: null, toClinch: 1, swingPerRound: 27 });
  });
  it("names the champion once nobody can catch up, also before the end", () => {
    expect(titleStatus([row(1, 80), row(2, 20)], 26, 1)).toMatchObject({ champion: 1, toClinch: 0, swingPerRound: null });
    expect(titleStatus([row(1, 80), row(2, 80, 0, 2)], 0, 0)).toMatchObject({ champion: 1 });
    expect(titleStatus([], 26, 1)).toBeNull();
  });
  it("leaves a full tie at the end undecided", () => {
    expect(titleStatus([row(1, 80), row(2, 80, 0, 1)], 0, 0)!.champion).toBeNull();
  });
  it("follows the title round by round", () => {
    const results = [
      res({ driverId: 1, round: 1, pos: 1, points: 25 }), res({ driverId: 2, round: 1, pos: 2, points: 18 }),
      res({ driverId: 2, round: 2, pos: 1, points: 25 }), res({ driverId: 1, round: 2, pos: null }),
      res({ driverId: 2, round: 3, pos: 1, points: 25 }), res({ driverId: 1, round: 3, pos: null }),
    ];
    const h = titleHistory(results, calendar(3, 4), { ...RULES, fastestLapPoint: false }, "driver", driverStandings);
    expect(h.rounds.map((r) => [r.leader, r.lead, r.available])).toEqual([[1, 7, 75], [2, 18, 50], [2, 43, 25]]);
    expect(h).toMatchObject({ leadChanges: 1, leaders: 2, largestLead: { round: 3, points: 43 }, clinchRound: 3 });
  });
  it("reads a points scale off the results without counting a fastest-lap bonus into it", () => {
    const r = rulesFromResults([
      res({ driverId: 1, round: 1, pos: 1, points: 26, fastestLap: true }), res({ driverId: 2, round: 1, pos: 2, points: 18 }), res({ driverId: 3, round: 1, pos: 3, points: 0 }),
      res({ driverId: 2, round: 2, pos: 1, points: 25 }), res({ driverId: 1, round: 2, pos: 2, points: 18 }),
    ]);
    expect(r).toMatchObject({ racePoints: [25, 18], fastestLapPoint: true, derived: true });
    expect(rulesFromResults([])).toBeNull();
  });
  it("counts wins from the first grid slot by the grid, not by qualifying", () => {
    expect(wonFromP1([res({ driverId: 1, round: 1, pos: 1, gridPosition: 1 }), res({ driverId: 2, round: 2, pos: 1, gridPosition: 4 }), res({ driverId: 1, round: 2, pos: 2, gridPosition: 1 }), res({ driverId: 1, round: 3, pos: 1 })])).toEqual({ races: 2, converted: 1 });
  });
});

describe("qualifying pace", () => {
  it("measures the gap to pole from the last lap, and leaves out sessions without one", () => {
    const q = [
      { ...quali(1, 1, 1), bestLapMs: 80_000 }, { ...quali(2, 1, 2), bestLapMs: 80_400 },
      { ...quali(1, 2, 1), bestLapMs: 100_000 }, { ...quali(2, 2, 2), bestLapMs: null },
    ];
    const gaps = poleGaps(2, q);
    expect(gaps).toHaveLength(1);
    expect(gaps[0].gapPct).toBeCloseTo(0.5);
    expect(medianGap(gaps)).toBeNull(); // one session is not a season value
  });
  it("compares with the stage best and with the teammate in the last common stage", () => {
    const s = [stage(1, 1, 1, 81_000), stage(1, 1, 2, 80_000), stage(2, 1, 1, 81_810), stage(3, 1, 1, 80_500), stage(3, 1, 2, 79_000)];
    expect(stageGaps(2, s)[0]).toMatchObject({ stage: 1 });
    expect(stageGaps(2, s)[0].gapPct).toBeCloseTo((81_810 / 80_500 - 1) * 100);
    expect(teammateGaps(1, 2, s)[0]).toMatchObject({ stage: 1 });
    expect(teammateGaps(2, 1, s)[0].gapPct).toBeCloseTo(1);
    expect(teammateGaps(1, 3, s)).toEqual([]); // different teams
  });
  it("never mixes sprint qualifying in unasked, and skips races with a third driver", () => {
    expect(stageGaps(1, [stage(1, 1, 1, 80_000, { shootout: true })])).toEqual([]);
    expect(teammateGaps(1, 2, [stage(1, 1, 1, 80_000), stage(2, 1, 1, 80_100), stage(9, 1, 1, 80_200, { teamId: 101 })])).toEqual([]);
    expect(stageRates(1, [stage(1, 1, 1, 80_000), stage(1, 1, 2, 80_000), stage(1, 2, 1, 80_000), stage(1, 2, 3, 80_000, { shootout: true })])).toEqual([1, 1, 0]);
  });
  it("reads sprint qualifying apart, with its order taken from the last stage of each driver", () => {
    const sq = { shootout: true };
    const s = [
      stage(1, 1, 1, 81_000, { ...sq, position: 3 }), stage(1, 1, 2, 80_500, { ...sq, position: 2 }), stage(1, 1, 3, 80_000, { ...sq, position: 1 }),
      stage(2, 1, 1, 80_900, { ...sq, position: 2 }), stage(2, 1, 2, 80_600, { ...sq, position: 3 }),
      stage(3, 1, 1, null, { ...sq, position: 4 }),
      stage(3, 1, 1, 79_000, { position: 1 }),
    ];
    expect(orderFromStages(s, "sprint").map((q) => [q.driverId, q.position, q.bestLapMs])).toEqual([[1, 1, 80_000], [2, 3, 80_600], [3, 4, null]]);
    expect(orderFromStages(s, "race").map((q) => q.driverId)).toEqual([3]);
    expect(stageGaps(1, s)).toEqual([]);
    expect(stageGaps(2, s, "sprint")[0].gapPct).toBeCloseTo((80_600 / 80_500 - 1) * 100);
    expect(stageRates(1, s, "sprint")).toEqual([0, 0, 1]);
    expect(teammateGaps(1, 2, s, "sprint")[0]).toMatchObject({ stage: 2 });
  });
  it("gives a change of car pace from eight rounds on", () => {
    const rounds = (n: number) => Array.from({ length: n }, (_, i) => [stage(1, i + 1, 1, 80_000 - i * 100), stage(3, i + 1, 1, 80_000), stage(5, i + 1, 1, 80_000)]).flat();
    expect(qualifyingTrend(101, rounds(7)).change).toBeNull();
    const t = qualifyingTrend(101, rounds(8));
    expect(t.change).toBeCloseTo(-0.375);
    expect(t.slope).toBeCloseTo(-0.125);
  });
});

describe("driver metrics", () => {
  const season = [1, 2, 3, 4, 5].map((pos, i) => res({ driverId: 1, round: i + 1, pos, points: 10 - pos, gridPosition: pos + 2 }));

  it("describes finishes without counting a retirement as a position", () => {
    const d = finishDistribution(1, [...season, res({ driverId: 1, round: 6, pos: null })])!;
    expect(d).toMatchObject({ starts: 6, classified: 5, median: 3, q1: 2, q3: 4, iqr: 2 });
    expect(finishDistribution(1, season.slice(1))).toBeNull();
  });
  it("counts a retirement as a start, a non-start not, and sprints apart", () => {
    const s = scoringRate(1, [res({ driverId: 1, round: 1, pos: 1, points: 25 }), res({ driverId: 1, round: 2, pos: null }), res({ driverId: 1, round: 3, pos: null, status: "dns" }), res({ driverId: 1, round: 3, pos: 1, points: 8, session: "sprint" })]);
    expect(s).toEqual({ starts: 2, racePointsPerStart: 12.5, sprints: 1, sprintPointsPerStart: 8, pointsFinishes: 1, pointsFinishRate: 0.5 });
    expect(scoringRate(9, season).racePointsPerStart).toBeNull();
  });
  it("compares race pace per lap, so a lapped car stays comparable", () => {
    const results = [res({ driverId: 1, round: 1, pos: 1, totalTimeMs: 5_000_000, lapsCompleted: 50, bestLapMs: 98_000 }), res({ driverId: 2, round: 1, pos: 2, totalTimeMs: 4_949_000, lapsCompleted: 49, bestLapMs: 98_980 }), res({ driverId: 3, round: 1, pos: null, totalTimeMs: 1_000_000, lapsCompleted: 10, bestLapMs: 97_000 })];
    expect(raceGaps(2, results)[0]).toMatchObject({ leadLap: false, gapPerLapMs: 1000 });
    expect(raceGaps(2, results)[0].gapPct).toBeCloseTo(1);
    expect(raceGaps(3, results)).toEqual([]);
    expect(bestLapGaps(1, results)[0].gapPct).toBeCloseTo((98_000 / 97_000 - 1) * 100);
    expect(medianOf(raceGaps(2, results))).toBeNull();
  });
  it("judges places gained against others from the same part of the grid", () => {
    // Everyone starts 16th; driver 1 gains 6 places each time, the other two gain 0.
    const rows = [1, 2, 3, 4, 5].flatMap((round) => [res({ driverId: 1, round, pos: 10, gridPosition: 16 }), res({ driverId: 2, round, pos: 16, gridPosition: 16 }), res({ driverId: 3, round, pos: 16, gridPosition: 16 })]);
    expect(bandGains(rows).get("1|4")).toEqual({ mean: 2, n: 15 });
    expect(gridAdjustedGain(1, rows)).toEqual({ value: 4, raw: 6, n: 5 });
    expect(gridAdjustedGain(1, rows.filter((r) => r.round < 5))).toBeNull();
  });
  it("counts what grid slots became, retirements as misses", () => {
    const c = startConversion(1, [res({ driverId: 1, round: 1, pos: 1, points: 25, gridPosition: 1 }), res({ driverId: 1, round: 2, pos: null, gridPosition: 1 }), res({ driverId: 1, round: 3, pos: 9, points: 2, gridPosition: 14 })]);
    expect(c).toEqual({ p1ToWin: { hit: 1, of: 2 }, top3ToPodium: { hit: 1, of: 2 }, top10ToPoints: { hit: 1, of: 2 }, outsideTop10ToPoints: { hit: 1, of: 1 } });
  });
  it("finds the longest run of finishes in the order of the races, and names everybody who shares it", () => {
    const l = [res({ driverId: 1, round: 1, pos: 3 }), res({ driverId: 1, round: 2, pos: null }), res({ driverId: 1, round: 3, pos: 5 }), res({ driverId: 1, round: 4, pos: 4 }), res({ driverId: 2, round: 1, pos: 1 }), res({ driverId: 2, round: 2, pos: null, status: "dns" }), res({ driverId: 2, round: 3, pos: 2 }), res({ driverId: 2, round: 4, pos: null })];
    const order = [1, 2, 3, 4].map((n) => l.find((r) => r.round === n)!.raceId);
    const best = longestFinishing([...l].reverse(), order)!;
    expect(best.n).toBe(2);
    expect(best.runs.map((r) => r.driverId).sort()).toEqual([1, 2]);
    expect(best.runs.find((r) => r.driverId === 1)).toMatchObject({ from: order[2], to: order[3] });
    expect(longestFinishing([res({ driverId: 1, round: 1, pos: null })], order)).toBeNull();
  });
  it("sorts stops into tenths of the distance", () => {
    expect(stopTenths([0, 0.05, 0.1, 0.3, 0.999, 1].map((share) => ({ share }))).map((p) => p.length)).toEqual([2, 1, 0, 1, 0, 0, 0, 0, 0, 2]);
  });
  it("rates retirements over starts, disqualifications and non-starts apart", () => {
    expect(retirementRate([res({ driverId: 1, round: 1, pos: null }), res({ driverId: 1, round: 2, pos: null, status: "dsq" }), res({ driverId: 1, round: 3, pos: null, status: "dns" })])).toMatchObject({ k: 1, n: 2 });
  });
  it("compares form with the driver's own season from eight starts on", () => {
    const run = (n: number) => Array.from({ length: n }, (_, i) => res({ driverId: 1, round: i + 1, pos: 1, points: i < n - 5 ? 5 : 15 }));
    expect(formDelta(1, run(8))).toEqual({ recent: 15, earlier: 5, delta: 10 });
    expect(formDelta(1, run(7))).toBeNull();
  });
});

describe("constructor metrics", () => {
  const pair = (round: number, a: number | null, b: number | null, pa = 0, pb = 0) => [res({ driverId: 1, round, pos: a, points: pa, teamId: 10 }), res({ driverId: 2, round, pos: b, points: pb, teamId: 10 })];

  it("shares points of everything awarded and of the most possible", () => {
    const results = [...pair(1, 1, 2, 26, 18), res({ driverId: 3, round: 1, pos: 3, points: 16, teamId: 20 })];
    expect(pointsShare(10, results, RULES)).toEqual({ points: 44, awarded: 44 / 60, ofMaximum: 1 });
    expect(pointsShare(10, results, null).ofMaximum).toBeNull();
  });
  it("shows the top scorer's share from five rounds and ten points on, and marks a substitute", () => {
    const five = [1, 2, 3, 4, 5].flatMap((r) => pair(r, 1, 2, 6, 4));
    expect(leadDriverShare(10, five)).toEqual({ driverId: 1, share: 0.6, substitution: false });
    expect(leadDriverShare(10, five.slice(2))).toBeNull();
    expect(leadDriverShare(10, [...five.slice(1), res({ driverId: 7, round: 1, pos: 3, points: 1, teamId: 10 })])).toMatchObject({ substitution: true });
  });
  it("counts races with both cars, only when two ran", () => {
    expect(bothCars(10, [...pair(1, 1, 2, 25, 18), ...pair(2, 1, null, 25), res({ driverId: 1, round: 3, pos: 1, points: 25, teamId: 10 })])).toEqual({ races: 2, points: 1, oneTwo: 1, podium: 1, classified: 1 });
  });
  it("splits the points gap between two teams into parts that add up to it", () => {
    const at = (driverId: number, teamId: number, round: number, pos: number, points: number, session: "race" | "sprint" = "race") => res({ driverId, teamId, round, pos, points, session });
    const results = [
      ...[at(1, 10, 1, 1, 25), at(2, 10, 1, 9, 2), at(3, 20, 1, 2, 18), at(4, 20, 1, 3, 15)],
      // The other car is the better one here, and the rival enters one car only.
      ...[at(1, 10, 2, 8, 4), at(2, 10, 2, 5, 10), at(3, 20, 2, 1, 25)],
      ...[at(1, 10, 2, 1, 8, "sprint"), at(3, 20, 2, 2, 7, "sprint")],
    ];
    const gap = pointsGap(10, 20, results);
    expect(gap.parts).toEqual([
      { part: "best", own: 35, rival: 43 },
      { part: "second", own: 6, rival: 15 },
      { part: "sprint", own: 8, rival: 7 },
    ]);
    expect(gap.total).toBe(49 - 65);
    expect(gap.rounds.map((r) => [r.round, r.diff])).toEqual([[2, -10], [1, -6]]);
    // The gap came from round 2 first; the largest rounds bring what happened in them, and equals are never cut.
    expect(decisiveRounds(10, 20, results, 1)).toMatchObject([{ raceId: 2, round: 2, diff: -10, own: { cars: [{ finishPosition: 5 }, { finishPosition: 8 }], sprint: 8 }, rival: { cars: [{ finishPosition: 1 }], sprint: 7 } }]);
    const level = [1, 2, 3].flatMap((r) => [at(1, 10, r, 2, 18), at(3, 20, r, 1, 25)]);
    expect(decisiveRounds(10, 20, level, 2).map((r) => r.round)).toEqual([1, 2, 3]);
    expect(decisiveRounds(10, 20, [])).toEqual([]);
  });

  it("calls a circuit type clear only beyond its sampling error", () => {
    const layout = new Map(Array.from({ length: 12 }, (_, i) => [i + 1, i < 6 ? "street" : "permanent"]));
    const steady = Array.from({ length: 12 }, (_, i) => pair(i + 1, 1, 2, i < 6 ? 20 + (i % 2) : 10 + (i % 2))).flat();
    expect(circuitTypeEffect(10, steady, layout).find((e) => e.layout === "street")).toMatchObject({ races: 6, mean: 5, clear: true });
    const noisy = Array.from({ length: 12 }, (_, i) => pair(i + 1, 1, 2, i % 3 ? 0 : 40)).flat();
    expect(circuitTypeEffect(10, noisy, layout).every((e) => !e.clear)).toBe(true);
    expect(circuitTypeEffect(10, steady.slice(0, 10), layout)).toEqual([]);
  });
  it("leaves investments and income out of the operating cost, and refuses tiny denominators", () => {
    const cost = operatingCost([{ amount: -100, category: "staff_wages" }, { amount: -50, category: "building_upgrade" }, { amount: -30, category: "part_design" }, { amount: 500, category: "prize" }]);
    expect(cost).toBe(130);
    expect(costPerPoint(cost, 13)).toBe(10);
    expect(costPerPoint(cost, 9)).toBeNull();
  });
  it("credits standings to the team of the day", () => {
    expect(constructorStandings(pair(1, 1, 2, 25, 18))).toMatchObject([{ key: 10, points: 43, wins: 1 }]);
  });
});

describe("comparison of two states", () => {
  const driver = (driverId: number, teamId: number, braking: number, salary = 1) => ({ driverId, teamId, positionInTeam: 1, contractEndSeason: 2028, salary, mentality: null, marketability: null, attributes: { braking: [braking, 100] as [number, number] } });
  const before: CareerState = { asOfDate: "2028-01-01", drivers: [driver(1, 10, 80), driver(2, 10, 70)], teams: [{ teamId: 10, balance: 100, facilities: { factory: [2, 5] } }] };
  const after: CareerState = { asOfDate: "2028-06-01", drivers: [driver(1, 20, 82), driver(3, 10, 60)], teams: [{ teamId: 10, balance: null, facilities: { factory: [3, 5] } }] };

  it("reports changes, arrivals and departures, and no difference where a side is unknown", () => {
    const { drivers, teams } = compareStates(before, after);
    const of = (id: number) => drivers.find((d) => d.driverId === id)!;
    expect(of(1)).toMatchObject({ presence: "both", team: { before: 10, after: 20 }, salary: null, rating: { delta: 2 }, attributes: [{ key: "braking", before: 80, after: 82 }] });
    expect(of(2)).toMatchObject({ presence: "gone", rating: { delta: null }, attributes: [] });
    expect(of(3)).toMatchObject({ presence: "new", team: null });
    expect(teams[0]).toMatchObject({ balance: { delta: null }, upgrades: [{ facility: "factory", before: 2, after: 3 }] });
  });
});

describe("season insights", () => {
  it("shows nothing without a race and only findings whose sample is met", () => {
    expect(seasonInsights([], [])).toEqual([]);
    expect(seasonInsights([res({ driverId: 1, round: 1, pos: 1, points: 25, gridPosition: 1 })], []).map((i) => i.id)).toEqual([]);
    expect(seasonInsights([res({ driverId: 1, round: 1, pos: null })], []).map((i) => i.id)).toEqual(["reliability"]);
  });
});

describe("figures next to a rival or an expectation", () => {
  it("counts sponsor targets by the game's outcome, from five races on", () => {
    const race = (round: number, pos: number | null, target: number | null, met: boolean) => res({ driverId: 1, round, pos, targetPosition: target, targetMet: target == null ? null : met });
    const five = [race(1, 3, 5, true), race(2, 6, 5, false), race(3, null, 8, false), race(4, 1, 5, true), race(5, 4, 5, true)];
    expect(sponsorTargets(1, five.slice(0, 4))).toBeNull();
    // The retirement counts as missed and has no distance to the target: +2, −1, +4, +1.
    expect(sponsorTargets(1, [...five, race(6, 2, null, false)])).toMatchObject({ rate: { k: 3, n: 5 }, places: 1.5 });
  });
  it("measures a team only by races driven for it, and against its neighbour in the table", () => {
    const lap = (driverId: number, round: number, pos: number, teamId: number, perLap: number) => res({ driverId, round, pos, teamId, lapsCompleted: 50, totalTimeMs: perLap * 50 });
    const rows = [1, 2, 3].flatMap((round) => [lap(1, round, 1, 10, 80_000), lap(2, round, 2, 20, 80_800)]);
    // Driver 2 drives for the winning team in round 4; that must not count for team 20.
    rows.push(lap(2, 4, 1, 10, 80_000));
    expect(teamRaceGap(20, rows)).toBeCloseTo(1, 6);
    expect([nextInTable(["a", "b", "c"], 2), nextInTable(["a", "b", "c"], 0), nextInTable(["a"], 0)]).toEqual(["b", "b", undefined]);
  });
  it("names money without a transaction only with both balances known", () => {
    expect(unbooked(100, 50, 30, 125)).toBe(5);
    expect(unbooked(null, 50, 30, 125)).toBeNull();
    expect(unbooked(100, 50, 30, null)).toBeNull();
  });
  it("words a margin without a sign", () => {
    expect([fmtMargin(-1, "places"), fmtMargin(1.5, "places"), fmtMargin(0, "places"), fmtMargin(-0.125, "%")]).toEqual(["1 place ahead", "1.5 places behind", "level", "0.13 % ahead"]);
  });
});
