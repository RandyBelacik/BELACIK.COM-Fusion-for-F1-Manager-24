import { describe, expect, it } from "vitest";
import { buildChannels, channelSummary, fiveNumber, rangeStatistics, seasonInsights, stdDev } from "@/lib/analytics";
import type { QualifyingFact, StageFact } from "@/lib/analytics";
import { quali, res } from "./helpers/facts";

const lap = (driverId: number, round: number, position: number, ms: number | null, teamId?: number): QualifyingFact => ({
  ...quali(driverId, round, position, teamId),
  bestLapMs: ms,
});

/** The same laps as one stage, the source of teammate gaps. */
const asStage = (q: QualifyingFact[]): StageFact[] => q.map((x) => ({ raceId: x.raceId, seasonId: x.seasonId, round: x.round, driverId: x.driverId, teamId: x.teamId, position: x.position, stage: 1, shootout: false, lapMs: x.bestLapMs ?? null }));

// Drivers 1 and 2 are teammates (team 101), 3 and 4 (team 102).
const results = [
  res({ driverId: 1, round: 1, pos: 1, points: 25, gridPosition: 1, fastestLap: true }),
  res({ driverId: 2, round: 1, pos: 3, points: 15, gridPosition: 4 }),
  res({ driverId: 3, round: 1, pos: 2, points: 18, gridPosition: 2 }),
  res({ driverId: 4, round: 1, pos: null, gridPosition: 3 }),
  res({ driverId: 1, round: 2, pos: 2, points: 18, gridPosition: 2 }),
  res({ driverId: 2, round: 2, pos: 1, points: 25, gridPosition: 3 }),
  res({ driverId: 2, round: 2, pos: 1, points: 8, session: "sprint" }),
  res({ driverId: 3, round: 2, pos: 3, points: 15, gridPosition: 1 }),
  res({ driverId: 4, round: 2, pos: 4, points: 12, gridPosition: 4 }),
];
const qualifying = [
  lap(1, 1, 1, 80000),
  lap(3, 1, 2, 80100),
  lap(4, 1, 3, 80200),
  lap(2, 1, 4, 80400),
  lap(3, 2, 1, 79000),
  lap(1, 2, 2, 79079),
  lap(2, 2, 3, 79158),
  lap(4, 2, 4, null),
];

describe("buildChannels", () => {
  const set = buildChannels(results, qualifying, asStage(qualifying));
  it("uses main-race rounds as the x axis", () => {
    expect(set.rounds).toEqual([1, 2]);
  });
  it("adds sprint points to round points and accumulates them", () => {
    expect(set.channels.points_round[2]).toEqual([15, 33]);
    expect(set.channels.points_cum[2]).toEqual([15, 48]);
  });
  it("derives championship position and gap to leader", () => {
    // After R2: D2 48, D1 43, D3 33, D4 12.
    expect(set.channels.champ_pos[2]).toEqual([3, 1]);
    expect(set.channels.champ_pos[1]).toEqual([1, 2]);
    expect(set.channels.gap_leader[1]).toEqual([0, 5]);
  });
  it("leaves unclassified finishes as gaps and records the event", () => {
    expect(set.channels.finish[4]).toEqual([null, 4]);
    expect(set.channels.gained[4]).toEqual([null, 0]);
    expect(set.events).toContainEqual({ round: 1, driverId: 4, type: "dnf" });
  });
  it("computes gap to pole and to the teammate from lap times only", () => {
    expect(set.channels.pole_gap_pct[2][0]).toBeCloseTo(0.5, 10);
    expect(set.channels.pole_gap_pct[1][1]).toBeCloseTo(0.1, 10);
    expect(set.channels.teammate_gap_pct[2][0]).toBeCloseTo((400 / 80000) * 100, 10);
    expect(set.channels.teammate_gap_pct[1][0]).toBeCloseTo((-400 / 80400) * 100, 10);
    // D4 has no lap in R2: no gap for D4, and D3 has no teammate lap to compare with.
    expect(set.channels.pole_gap_pct[4][1]).toBeNull();
    expect(set.channels.teammate_gap_pct[3][1]).toBeNull();
  });
  it("records wins, podiums, poles, fastest laps and sprint wins", () => {
    const types = set.events.filter((e) => e.driverId === 2).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(["podium", "win", "sprint_win"]));
    expect(set.events).toContainEqual({ round: 1, driverId: 1, type: "fastest_lap" });
    expect(set.events).toContainEqual({ round: 2, driverId: 3, type: "pole" });
  });
  it("averages only classified finishes in the rolling mean", () => {
    expect(set.channels.finish_avg3[4]).toEqual([null, 4]);
    expect(set.channels.finish_avg3[2]).toEqual([3, 2]);
  });
});

describe("summaries", () => {
  it("summarises a channel ignoring gaps", () => {
    expect(channelSummary([3, null, 1, 2])).toEqual({ n: 3, min: 1, max: 3, mean: 2 });
    expect(channelSummary([null])).toEqual({ n: 0, min: null, max: null, mean: null });
  });
  it("computes quartiles by linear interpolation", () => {
    expect(fiveNumber([1, 2, 3, 4, 5])).toEqual([1, 2, 3, 4, 5]);
    expect(fiveNumber([1, 2, 3, 4])).toEqual([1, 1.75, 2.5, 3.25, 4]);
    expect(fiveNumber([])).toBeNull();
  });
  it("adds spread, change and a least-squares trend over the range", () => {
    // Rounds 0..4, round 2 missing: points 10, 12, —, 16, 18 lie on a line rising 2 per round.
    const r = rangeStatistics([10, 12, null, 16, 18]);
    expect(r).toMatchObject({ n: 4, min: 10, max: 18, mean: 14, change: 8 });
    expect(r.slope).toBeCloseTo(2, 10);
    expect(r.sd).toBeCloseTo(Math.sqrt(10), 10);
  });
  it("leaves change and trend empty when the sample is too small", () => {
    expect(rangeStatistics([5])).toMatchObject({ n: 1, sd: null, change: null, slope: null });
    expect(rangeStatistics([5, null, 7])).toMatchObject({ n: 2, change: 2, slope: null });
    expect(rangeStatistics([null, null])).toMatchObject({ n: 0, mean: null, change: null, slope: null });
  });
  it("needs two values for a standard deviation", () => {
    expect(stdDev([4])).toBeNull();
    expect(stdDev([2, 4])).toBe(1);
  });
});

describe("seasonInsights", () => {
  it("only reports findings whose minimum sample is met", () => {
    const ids = seasonInsights(results, qualifying).map((i) => i.id);
    // Two rounds: too few for every finding that needs a sample.
    expect(ids).toEqual(["reliability"]);
  });
  it("names the in-form driver and the most retirements", () => {
    // Eight rounds: driver 2 scores 5 points at first and 25 in the last five races.
    const eight = Array.from({ length: 8 }, (_, i) => [res({ driverId: 1, round: i + 1, pos: 2, points: 18 }), res({ driverId: 2, round: i + 1, pos: 1, points: i < 3 ? 5 : 25 }), res({ driverId: 4, round: i + 1, pos: i ? 3 : null })]).flat();
    const ins = seasonInsights(eight, []);
    expect(ins.find((i) => i.id === "form")).toMatchObject({ driverId: 2, value: 20 });
    expect(ins.find((i) => i.id === "reliability")).toMatchObject({ driverId: 4, value: 1 });
  });
  it("finds the fastest qualifier and the closest teammates with enough sessions", () => {
    const rounds = [1, 2, 3];
    const r = rounds.flatMap((round) => [1, 2, 3, 4].map((d) => res({ driverId: d, round, pos: d, gridPosition: d })));
    const q = rounds.flatMap((round) => [lap(1, round, 1, 90000), lap(2, round, 2, 90090), lap(3, round, 3, 90900), lap(4, round, 4, 91800)]);
    const ins = seasonInsights(r, q, asStage(q));
    expect(ins.find((i) => i.id === "pace")).toMatchObject({ driverId: 1, value: 0 });
    const tm = ins.find((i) => i.id === "teammates")!;
    expect(tm.driverId).toBe(1);
    expect(tm.otherDriverId).toBe(2);
    expect(tm.value).toBeCloseTo((90 / 90090) * 100, 10);
  });
});

describe("qualifying-to-finish and race distance", () => {
  const withLaps = [
    { ...res({ driverId: 1, round: 1, pos: 1, points: 25, gridPosition: 1 }), lapsCompleted: 50 },
    { ...res({ driverId: 2, round: 1, pos: 2, points: 18, gridPosition: 3 }), lapsCompleted: 49 },
    { ...res({ driverId: 3, round: 1, pos: null, gridPosition: 2 }), lapsCompleted: 20 },
    { ...res({ driverId: 4, round: 1, pos: 3, points: 15, gridPosition: 4 }), lapsCompleted: null },
  ];
  const q = [quali(1, 1, 1), quali(2, 1, 2), quali(3, 1, 3), quali(4, 1, 4)];
  const set = buildChannels(withLaps, q);
  it("measures qualifying position minus finish, classified finishes only", () => {
    expect(set.channels.quali_to_finish[1]).toEqual([0]);
    expect(set.channels.quali_to_finish[4]).toEqual([1]);
    expect(set.channels.quali_to_finish[3]).toEqual([null]);
  });
  it("expresses laps completed as a share of the winner's laps and leaves unknown laps empty", () => {
    expect(set.channels.laps_share[2][0]).toBeCloseTo(98, 10);
    expect(set.channels.laps_share[3][0]).toBeCloseTo(40, 10);
    expect(set.channels.laps_share[4][0]).toBeNull();
  });
});
