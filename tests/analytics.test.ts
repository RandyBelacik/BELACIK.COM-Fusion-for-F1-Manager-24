import { describe, expect, it } from "vitest";
import { computeDriverStats, computeTeamStats, constructorStandings, driverStandings, headToHead, pointsProgression, positionProgression } from "@/lib/analytics";
import { quali, res } from "./helpers/facts";

describe("computeDriverStats", () => {
  const results = [
    res({ driverId: 1, round: 1, pos: 1, points: 25, gridPosition: 3 }),
    res({ driverId: 1, round: 2, pos: null, gridPosition: 1 }), // DNF
    res({ driverId: 1, round: 3, pos: 4, points: 12, gridPosition: 2 }),
    res({ driverId: 1, round: 3, pos: 2, points: 7, session: "sprint" }),
    res({ driverId: 1, round: 4, pos: null, status: "dns" }),
    res({ driverId: 2, round: 1, pos: 2, points: 18 }),
  ];
  const q = [quali(1, 1, 1), quali(1, 2, 1), quali(1, 3, 5)];
  const s = computeDriverStats(1, results, q);

  it("counts starts excluding DNS and sprints", () => {
    expect(s.entries).toBe(4);
    expect(s.starts).toBe(3);
  });
  it("excludes non-classified results from average finish instead of imputing", () => {
    expect(s.avgFinish).toBe((1 + 4) / 2);
    expect(s.classifiedFinishes).toBe(2);
  });
  it("includes sprint points in points but not in wins/podiums", () => {
    expect(s.points).toBe(44);
    expect(s.sprintPoints).toBe(7);
    expect(s.wins).toBe(1);
    expect(s.podiums).toBe(1);
  });
  it("uses main-race starts as the points-per-start denominator", () => {
    expect(s.pointsPerStart).toBeCloseTo(44 / 3);
  });
  it("derives poles from qualifying and DNF rate from starts", () => {
    expect(s.poles).toBe(2);
    expect(s.dnfs).toBe(1);
    expect(s.dnfRate).toBeCloseTo(1 / 3);
  });
  it("computes positions gained only over classified finishes with a grid", () => {
    expect(s.avgPositionsGained).toBe(((3 - 1) + (2 - 4)) / 2);
  });
  it("returns null, not zero, when a metric has no population", () => {
    const empty = computeDriverStats(9, results, q);
    expect(empty.avgFinish).toBeNull();
    expect(empty.pointsPerStart).toBeNull();
    expect(empty.dnfRate).toBeNull();
    expect(empty.points).toBe(0);
  });
  it("avoids floating point drift on half points", () => {
    const half = [0.1, 0.2, 0.5].map((p, i) => res({ driverId: 5, round: i + 1, pos: 9, points: p }));
    expect(computeDriverStats(5, half, []).points).toBe(0.8);
  });
});

describe("standings", () => {
  it("orders by points then countback, sharing positions only on a full tie", () => {
    const results = [
      res({ driverId: 1, round: 1, pos: 1, points: 25 }),
      res({ driverId: 2, round: 1, pos: 2, points: 18 }),
      res({ driverId: 3, round: 1, pos: 3, points: 15 }),
      res({ driverId: 2, round: 2, pos: 1, points: 25 }),
      res({ driverId: 1, round: 2, pos: 2, points: 18 }),
      res({ driverId: 3, round: 2, pos: 3, points: 15 }),
      // 4 and 5 level on points; 4 has a better best result.
      res({ driverId: 4, round: 1, pos: 6, points: 8 }),
      res({ driverId: 5, round: 1, pos: 7, points: 6 }),
      res({ driverId: 5, round: 2, pos: 10, points: 1 }),
      res({ driverId: 5, round: 2, pos: 10, points: 1, session: "sprint" }),
    ];
    const s = driverStandings(results);
    expect(s.map((r) => [r.key, r.position, r.points])).toEqual([
      [1, 1, 43],
      [2, 1, 43],
      [3, 3, 45 - 15],
      [4, 4, 8],
      [5, 5, 8],
    ]);
  });

  it("credits constructor points to the team of each result (historical affiliation)", () => {
    const results = [
      res({ driverId: 1, round: 1, pos: 1, points: 25, teamId: 10 }),
      res({ driverId: 1, round: 2, pos: 1, points: 25, teamId: 20 }), // transferred
      res({ driverId: 2, round: 1, pos: 2, points: 18, teamId: 20 }),
    ];
    const c = constructorStandings(results);
    expect(c.find((r) => r.key === 10)?.points).toBe(25);
    expect(c.find((r) => r.key === 20)?.points).toBe(43);
  });
});

describe("team stats", () => {
  it("counts one-twos, race weekends and driver contribution", () => {
    const results = [
      res({ driverId: 1, round: 1, pos: 1, points: 25, teamId: 10 }),
      res({ driverId: 2, round: 1, pos: 2, points: 18, teamId: 10 }),
      res({ driverId: 1, round: 2, pos: null, teamId: 10 }),
      res({ driverId: 2, round: 2, pos: 3, points: 15, teamId: 10 }),
    ];
    const t = computeTeamStats(10, results);
    expect(t.raceWeekends).toBe(2);
    expect(t.oneTwos).toBe(1);
    expect(t.points).toBe(58);
    expect(t.pointsPerRace).toBe(29);
    expect(t.dnfs).toBe(1);
    expect(t.driverContribution[0]).toMatchObject({ driverId: 2, points: 33 });
    expect(t.driverContribution.reduce((a, c) => a + (c.share ?? 0), 0)).toBeCloseTo(1);
  });
});

describe("progression", () => {
  it("carries totals forward through rounds without a result", () => {
    const results = [
      res({ driverId: 1, round: 1, pos: 1, points: 25 }),
      res({ driverId: 2, round: 1, pos: 2, points: 18 }),
      res({ driverId: 2, round: 2, pos: 1, points: 25 }),
    ];
    const p = pointsProgression(results, (r) => r.driverId, [1, 2]);
    expect(p.rounds).toEqual([1, 2]);
    expect(p.series[0].cumulative).toEqual([25, 25]);
    expect(p.series[1].cumulative).toEqual([18, 43]);
    const pos = positionProgression(results, (r) => r.driverId, [1, 2]);
    expect(pos.series[0].cumulative).toEqual([1, 2]);
    expect(pos.series[1].cumulative).toEqual([2, 1]);
  });
});

describe("headToHead", () => {
  it("awards classified over DNF, ignores double retirements and DNS", () => {
    const results = [
      res({ driverId: 1, round: 1, pos: 2, teamId: 10 }),
      res({ driverId: 2, round: 1, pos: 5, teamId: 10 }),
      res({ driverId: 1, round: 2, pos: null, teamId: 10 }),
      res({ driverId: 2, round: 2, pos: 9, teamId: 10 }),
      res({ driverId: 1, round: 3, pos: null, teamId: 10 }),
      res({ driverId: 2, round: 3, pos: null, teamId: 10 }),
      res({ driverId: 1, round: 4, pos: 1, teamId: 10 }),
      res({ driverId: 2, round: 4, pos: null, status: "dns", teamId: 10 }),
      res({ driverId: 1, round: 5, pos: 3, teamId: 10 }),
      res({ driverId: 2, round: 5, pos: 4, teamId: 20 }),
    ];
    const h = headToHead(1, 2, results, [quali(1, 1, 3), quali(2, 1, 4), quali(1, 2, 8), quali(2, 2, 2)]);
    expect(h.sharedRaces).toBe(4);
    expect(h.raceAhead).toEqual([2, 1]);
    expect(h.neitherClassified).toBe(1);
    expect(h.asTeammates).toEqual({ races: 3, raceAhead: [1, 1] });
    expect(h.qualifyingAhead).toEqual([1, 1]);
  });
});
