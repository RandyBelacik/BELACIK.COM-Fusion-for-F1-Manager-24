/** Patterns of the results and the figures by which seasons are compared, each against numbers worked out by hand. */
import { describe, expect, it } from "vitest";
import { ageOn, ahead, duels, ELO_MIN, ELO_START, eloOrder, eloRatings, eloSwing, firstRounds, gridSlots, gridToFinish, orderChange, raceOrderChange, rollingPoints, runs, SCALES, seasonProfile, sharedPodiums, splitBy, standingsUnder, tableChange } from "@/lib/analytics";
import { res } from "./helpers/facts";

const order = (round: number, drivers: number[], extra: Partial<Parameters<typeof res>[0]> = {}) => drivers.map((driverId, i) => res({ driverId, teamId: Math.ceil(driverId / 2), round, pos: i + 1, ...extra }));

describe("order changes", () => {
  it("are 0 for the same order, 1 for the reverse, and the share of turned pairs between", () => {
    const pairs = (to: number[]) => to.map((t, i) => ({ from: i + 1, to: t }));
    expect(orderChange(pairs([1, 2, 3, 4, 5]))).toBe(0);
    expect(orderChange(pairs([5, 4, 3, 2, 1]))).toBe(1);
    // One neighbour swap turns one of ten pairs.
    expect(orderChange(pairs([2, 1, 3, 4, 5]))).toBeCloseTo(0.1);
    expect(orderChange(pairs([1, 2, 3, 4]))).toBeNull();
  });
  it("leave out cars that were not classified or have no grid place", () => {
    const race = [1, 2, 3, 4, 5].map((d) => res({ driverId: d, round: 1, pos: d, gridPosition: d }));
    expect(raceOrderChange([...race, res({ driverId: 6, round: 1, pos: null, gridPosition: 6 }), res({ driverId: 7, round: 1, pos: 6, gridPosition: null })])).toBe(0);
    expect(raceOrderChange(race.slice(0, 4))).toBeNull();
  });
});

describe("Elo rating", () => {
  it("moves half the step for the first win between equals, and gives what it takes", () => {
    const e = eloRatings(order(1, [1, 2]), "mates");
    expect(e.table.get(1)!.rating).toBe(ELO_START + 16);
    expect(e.table.get(2)!.rating).toBe(ELO_START - 16);
  });
  it("compares teammates alone or everyone, by the ratings before the race", () => {
    const list = order(1, [1, 3, 2, 4]);
    const mates = eloRatings(list, "mates");
    expect([1, 2, 3, 4].map((d) => mates.table.get(d)!.rating)).toEqual([1516, 1484, 1516, 1484]);
    const field = eloRatings(list, "field");
    expect(field.table.get(1)).toMatchObject({ won: 3, compared: 3, rating: 1516 });
    expect(field.table.get(3)!.rating).toBeCloseTo(1500 + (32 * 0.5) / 3);
    const sum = [...field.table.values()].reduce((a, v) => a + v.rating, 0);
    expect(sum).toBeCloseTo(4 * ELO_START);
  });
  it("does not count a retirement, for it may be the car", () => {
    const e = eloRatings([res({ driverId: 1, teamId: 1, round: 1, pos: 1 }), res({ driverId: 2, teamId: 1, round: 1, pos: null })], "mates");
    expect(e.table.size).toBe(0);
    expect(e.steps).toEqual([]);
  });
  it("ranks only from the smallest sample on and says how far the order rests on the step", () => {
    const many = Array.from({ length: ELO_MIN }, (_, i) => order(i + 1, [1, 2])).flat();
    expect(eloOrder(eloRatings(many.slice(0, -2), "mates"))).toEqual([]);
    expect(eloOrder(eloRatings(many, "mates")).map(([d]) => d)).toEqual([1, 2]);
    expect(eloSwing(many, "mates")).toEqual([null, null]);
    const six = Array.from({ length: ELO_MIN }, (_, i) => order(i + 1, [1, 2, 3, 4, 5, 6])).flat();
    expect(eloSwing(six, "field")).toEqual([0, 0]);
  });
});

describe("grid places", () => {
  const list = [res({ driverId: 1, round: 1, pos: 1, points: 25, gridPosition: 1 }), res({ driverId: 2, round: 2, pos: 3, points: 15, gridPosition: 1 }), res({ driverId: 1, round: 3, pos: null, gridPosition: 1 }), res({ driverId: 3, round: 3, pos: 1, points: 25, gridPosition: 4 }), res({ driverId: 3, round: 3, pos: 1, points: 8, gridPosition: 1, session: "sprint" })];
  it("count what was reached from each, a retirement as a start", () => {
    const [first, fourth] = gridSlots(list);
    expect(first).toEqual({ slot: 1, starts: 3, wins: 1, podiums: 2, scored: 2, retired: 1, points: 40 / 3, finish: 2 });
    expect(fourth).toMatchObject({ slot: 4, starts: 1, wins: 1 });
  });
  it("lead to finishing places, retirements apart", () => {
    const m = gridToFinish(list);
    expect([...m.get(1)!.keys()].sort()).toEqual([0, 1, 3]);
    expect(m.get(1)!.get(0)).toHaveLength(1);
  });
});

describe("duels and runs", () => {
  it("count a finish as ahead of a retirement, and two retirements for nobody", () => {
    const [a, b, out, gone] = [res({ driverId: 1, round: 1, pos: 2 }), res({ driverId: 2, round: 1, pos: 5 }), res({ driverId: 3, round: 1, pos: null }), res({ driverId: 4, round: 1, pos: null })];
    expect([ahead(a, b), ahead(b, a), ahead(a, out), ahead(out, a), ahead(out, gone)]).toEqual([true, false, true, false, null]);
    const d = duels([a, b, out, gone], [1, 2, 3, 4]);
    expect(d.get(1)!.get(2)).toEqual({ ahead: 1, of: 1 });
    expect(d.get(2)!.get(1)).toEqual({ ahead: 0, of: 1 });
    expect(d.get(3)!.get(4)).toBeUndefined();
  });
  it("find podiums that were shared", () => {
    const p = sharedPodiums([...order(1, [1, 2, 3, 4]), ...order(2, [1, 4, 2, 3])]);
    expect(p.get(1)!.get(2)).toBe(2);
    expect(p.get(1)!.get(3)).toBe(1);
    expect(p.get(4)!.get(3)).toBeUndefined();
  });
  it("tell the longest run from the one that goes on", () => {
    expect(runs([1, 1, 1, 0, 1, 1], (x) => x === 1)).toEqual({ longest: [1, 1, 1], now: [1, 1] });
    expect(runs([1, 0], (x) => x === 1).now).toEqual([]);
    expect(runs([] as number[], () => true)).toEqual({ longest: [], now: [] });
  });
});

describe("other points", () => {
  it("count the same finishes again, without sprints, and can turn the order", () => {
    // Driver 1: a win and an eighth place. Driver 2: two third places.
    const list = [res({ driverId: 1, round: 1, pos: 1, points: 25 }), res({ driverId: 2, round: 1, pos: 3, points: 15 }), res({ driverId: 1, round: 2, pos: 8, points: 4 }), res({ driverId: 2, round: 2, pos: 3, points: 15 }), res({ driverId: 2, round: 2, pos: 1, points: 8, session: "sprint" })];
    const under = (id: string) => standingsUnder(list, SCALES.find((s) => s.id === id)!).map((r) => [r.key, r.points]);
    expect(under("2010")).toEqual([[2, 30], [1, 29]]);
    expect(under("2003")).toEqual([[2, 12], [1, 11]]);
    expect(under("1991")).toEqual([[1, 10], [2, 8]]);
    expect(under("wins")).toEqual([[1, 1], [2, 0]]);
  });
});

describe("two kinds of races, form and ages", () => {
  it("compare only from three starts of each kind on", () => {
    const list = [1, 2, 3, 4, 5, 6].map((round) => res({ driverId: 1, round, pos: round, points: round <= 3 ? 10 : 4 }));
    const wet = (n: number) => new Set(list.slice(0, n).map((r) => r.raceId));
    const at = (n: number) => { const s = wet(n); return splitBy(list, (r) => s.has(r)); };
    expect(at(3)[0]).toMatchObject({ driverId: 1, diff: 6, yes: { n: 3, points: 10, finish: 2 }, no: { n: 3, points: 4, finish: 5 } });
    expect(at(2)).toEqual([]);
    expect(splitBy(list, () => null)).toEqual([]);
  });
  it("roll over the last starts and say nothing before", () => {
    expect(rollingPoints([25, 18, 0, 12].map((points, i) => res({ driverId: 1, round: i + 1, pos: 1, points })), 3)).toEqual([null, null, 43 / 3, 10]);
  });
  it("count full years and days, over leap days too", () => {
    expect(ageOn("2000-02-29", "2024-02-28")).toMatchObject({ years: 23 });
    expect(ageOn("1997-09-30", "2028-07-02")).toMatchObject({ years: 30, days: 276 });
    expect(ageOn("1997-09-30", "2028-09-30")).toMatchObject({ years: 31, days: 0, exact: 31 });
    expect(ageOn(null, "2028-09-30")).toBeNull();
    expect(ageOn("2028-01-02", "2028-01-01")).toBeNull();
  });
});

describe("seasons side by side", () => {
  const season = [...order(1, [1, 2, 3, 4]), ...order(2, [1, 2, 3, 4]), ...order(3, [2, 1, 3, 4])].map((r) => ({ ...r, points: [25, 18, 15, 12][r.finishPosition! - 1], gridPosition: r.driverId, totalTimeMs: 1000 * r.finishPosition!, lapsCompleted: 50 }));
  const calendar = [1, 2, 3].map((round) => ({ round, completed: true, sprint: false }));
  it("are put into figures that do not depend on the number of rounds", () => {
    const p = seasonProfile(season, calendar, () => 2)!;
    expect(p).toMatchObject({ rounds: 3, sprints: 0, champion: { key: 1, points: 68, wins: 2, rate: 2 / 3 }, margin: 7, winners: 2, winningTeams: 1, podiums: 3, scorers: 4, fromFirst: { hit: 2, of: 3 }, retired: 0, winMargin: 1000, overtakes: 8 });
    expect(p.marginInWins).toBeCloseTo(7 / 25);
    // Two of three and one of three wins: 1 ÷ (4/9 + 1/9).
    expect(p.effectiveWinners).toBeCloseTo(1.8);
    // Four cars are too few to speak of a changed order.
    expect(p.orderChange).toBeNull();
    expect(seasonProfile([], calendar)).toBeNull();
    expect(seasonProfile(season, calendar)!.overtakes).toBeNull();
  });
  it("can be cut to the same first rounds, and their tables compared", () => {
    expect(firstRounds(season, 2)).toHaveLength(8);
    const t = (keys: number[]) => keys.map((key, i) => ({ key, position: i + 1 }));
    expect(tableChange(t([1, 2, 3, 4, 5]), t([5, 4, 3, 2, 1]))).toBe(1);
    expect(tableChange(t([1, 2, 3, 4, 5, 9]), t([1, 2, 3, 4, 5, 8]))).toBe(0);
    expect(tableChange(t([1, 2]), t([1, 2]))).toBeNull();
  });
});
