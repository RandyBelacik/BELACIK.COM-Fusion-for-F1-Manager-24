import { describe, expect, it } from "vitest";
import {
  computeDriverStats,
  computeTeamStats,
  constructorStandings,
  driverStandings,
  standingsMovement,
  headToHead,
  pointsProgression,
  placesChanged,
  poleConversion,
  positionProgression,
  recentForm,
  titleFight,
} from "@/lib/analytics";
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

describe("standingsMovement", () => {
  it("compares the table before and after the latest round, with countback", () => {
    const results = [
      res({ driverId: 1, round: 1, pos: 1, points: 25 }),
      res({ driverId: 2, round: 1, pos: 2, points: 18 }),
      res({ driverId: 3, round: 1, pos: 3, points: 15 }),
      res({ driverId: 3, round: 2, pos: 1, points: 25 }),
      res({ driverId: 2, round: 2, pos: 2, points: 18 }),
      res({ driverId: 1, round: 2, pos: null, points: 0 }),
      res({ driverId: 4, round: 2, pos: 3, points: 15 }),
    ];
    // After round 2: 2 → 36, 3 → 40, 1 → 25, 4 → 15.
    const m = standingsMovement(results, driverStandings);
    expect(m.get(3)).toBe(2); // P3 → P1
    expect(m.get(2)).toBe(0); // P2 → P2
    expect(m.get(1)).toBe(-2); // P1 → P3
    expect(m.get(4)).toBe("new");
  });
  it("has nothing to compare after one round", () => {
    expect(standingsMovement([res({ driverId: 1, round: 1, pos: 1, points: 25 })], driverStandings).size).toBe(0);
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
    expect(h.asTeammates).toEqual({ races: 3, raceAhead: [1, 1], finishMargins: [-3] });
    expect(h.qualifyingAhead).toEqual([1, 1]);
  });
});

describe("season summary", () => {
  const r = (driverId: number, round: number, pos: number | null, points: number, session: "race" | "sprint" = "race") =>
    res({ driverId, round, pos, points, session });

  it("estimates the points still available from this season's maxima and counts contenders", () => {
    const results = [r(1, 1, 1, 26), r(2, 1, 2, 18), r(3, 1, 3, 15), r(1, 2, 1, 8, "sprint")];
    const standings = [{ points: 34 }, { points: 18 }, { points: 5 }];
    const tf = titleFight(standings, results, [{ hasSprint: false }], false);
    expect(tf).toMatchObject({ maxRace: 26, maxSprint: 8, available: 26, contenders: 2, decided: false });
    const decided = titleFight([{ points: 60 }, { points: 18 }], results, [{ hasSprint: false }], false);
    expect(decided.decided).toBe(true);
  });

  it("returns null availability when a remaining sprint has no observed maximum", () => {
    const tf = titleFight([{ points: 25 }, { points: 18 }], [r(1, 1, 1, 25), r(2, 1, 2, 18)], [{ hasSprint: true }], false);
    expect(tf.available).toBeNull();
    expect(tf.contenders).toBe(2);
    expect(tf.decided).toBe(false);
  });

  it("treats a completed season as decided", () => {
    expect(titleFight([{ points: 25 }, { points: 18 }], [r(1, 1, 1, 25)], [], true)).toMatchObject({ available: 0, contenders: 1, decided: true });
  });

  it("counts wins from pole and keeps recent form in round order", () => {
    const results = [r(1, 1, 1, 25), r(2, 2, 1, 25), r(1, 2, 2, 18), r(1, 3, null, 0)];
    const quali = [
      { raceId: 1, seasonId: 1, round: 1, driverId: 1, teamId: 1, position: 1 },
      { raceId: 2, seasonId: 1, round: 2, driverId: 1, teamId: 1, position: 1 },
    ];
    expect(poleConversion(results, quali)).toEqual({ races: 2, converted: 1 });
    expect(recentForm(1, results, 2).map((x) => x.round)).toEqual([2, 3]);
  });

  it("places changed sums |grid − finish| over classified finishers only", () => {
    expect(
      placesChanged([
        { gridPosition: 3, finishPosition: 1 },
        { gridPosition: 1, finishPosition: 4 },
        { gridPosition: 2, finishPosition: null },
        { gridPosition: null, finishPosition: 2 },
      ]),
    ).toBe(5);
    expect(placesChanged([{ gridPosition: 1, finishPosition: null }])).toBeNull();
  });
});
