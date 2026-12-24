import { describe, expect, it } from "vitest";
import { outline, tint, turn, type Ink } from "@/components/stage/light";
import { driverDuel, fieldOf, ropeOf, spanText, spectraOf, teamDuel, wheelOf } from "@/components/stage/people";
import { headToHead, type ResultFact } from "@/lib/analytics";

/** Teams: 1 has the drivers 7 and 8, 2 has 9; 10 takes the seat of 8 in the second season. */
const r = (seasonId: number, round: number, driverId: number, finishPosition: number | null, points: number, more: Partial<ResultFact> = {}): ResultFact => ({
  raceId: seasonId * 100 + round, seasonId, round, session: "race", driverId, teamId: driverId === 9 ? 2 : 1, gridPosition: finishPosition, finishPosition,
  status: finishPosition == null ? "dnf" : "finished", points, fastestLap: false, ...more,
});
const FACTS: ResultFact[] = [
  r(1, 1, 7, 1, 25), r(1, 1, 8, 2, 18), r(1, 1, 9, 3, 15),
  r(1, 2, 9, 1, 25), r(1, 2, 7, 1, 8, { session: "sprint" }), r(1, 2, 7, null, 0), r(1, 2, 8, 12, 0),
  r(2, 1, 7, 2, 18), r(2, 1, 10, 4, 12), r(2, 1, 9, null, 0),
  r(2, 2, 7, null, 0), r(2, 2, 10, 5, 10), r(2, 2, 9, null, 0),
];
const years = new Map([[1, 2024], [2, 2025]]);
const race = (id: number) => `Race ${id}`;
const side = (id: number) => ({ id, name: `D${id}`, color: "#336699" });

describe("pictures of drivers and constructors", () => {
  it("moves the front between two drivers by the rule of the comparison", () => {
    const duel = driverDuel(FACTS, side(7), side(9), race, years)!;
    const table = headToHead(7, 9, FACTS, []);
    expect(duel.rows).toHaveLength(table.sharedRaces);
    expect([duel.rows.filter((x) => x.push > 0).length, duel.rows.filter((x) => x.push < 0).length]).toEqual(table.raceAhead);
    expect(duel.rows.filter((x) => !x.push)).toHaveLength(table.neitherClassified);
    expect(duel.seasons).toEqual([{ year: 2024, at: 0 }, { year: 2025, at: 2 }]);
    expect(driverDuel(FACTS, side(8), side(10), race, years), "never met").toBeNull();
  });

  it("moves the front between two constructors by their points, sprints included", () => {
    const duel = teamDuel(FACTS, side(1), side(2), race, years)!;
    expect(duel.rows.map((x) => x.push)).toEqual([28, -17, 30, 10]);
    const points = (t: number) => FACTS.filter((x) => x.teamId === t).reduce((n, x) => n + x.points, 0);
    expect(duel.rows.reduce((n, x) => n + x.push, 0)).toBe(points(1) - points(2));
  });

  it("adds up the points of a constructor weekend by weekend", () => {
    const field = fieldOf(FACTS, [{ id: 1, name: "One", color: null }, { id: 2, name: "Two", color: null }, { id: 3, name: "Never raced", color: null }], years)!;
    expect(field.teams.map((t) => [t.id, t.points, t.sums, t.won])).toEqual([[1, 91, [43, 51, 81, 91], [0]], [2, 40, [15, 40, 40, 40], [1]]]);
    expect(field.seasons).toEqual([{ year: 2024, at: 0 }, { year: 2025, at: 2 }]);
    expect(fieldOf([], [], years)).toBeNull();
  });

  it("marks a race without a classified finish as such and never as a last place", () => {
    const all = spectraOf(FACTS, [7, 8, 9, 10, 11].map((id) => ({ id, name: `D${id}`, short: `D${id}` })), () => null)!;
    expect(all.drivers.map((d) => d.id), "the most points first, nobody without a start").toEqual([7, 9, 10, 8]);
    expect(all.drivers[0].marks.map((m) => m[1])).toEqual([1, 0, 2, 0]);
    const wheel = wheelOf(FACTS, 7, race, years, new Map([[1, 1], [2, null]]), () => null)!;
    expect(wheel.rays.map((x) => [x.place, x.q == null])).toEqual([[1, false], [null, true], [2, false], [null, true]]);
    expect(wheel.rays[0].q).toBe(1);
    expect(wheel.arcs.map((a) => [a.year, a.from, a.to, a.champion])).toEqual([[2024, 0, 1, false], [2025, 2, 3, false]].map((a, i) => [...a.slice(0, 3), i === 0]));
    expect(wheelOf(FACTS, 11, race, years, new Map(), () => null)).toBeNull();
  });

  it("keeps a driver on the same strand, and gives the free one to whoever comes in", () => {
    const rope = ropeOf(FACTS, 1, (d) => `D${d}`, race, years, null)!;
    expect(rope.drivers).toEqual(["D7", "D8", "D10"]);
    expect(rope.races.map((x) => x.cars.map((c) => c && rope.drivers[c[0]]))).toEqual([["D7", "D8"], ["D7", "D8"], ["D7", "D10"], ["D7", "D10"]]);
    expect(rope.races[1].cars[0], "not classified, no points in the main race").toEqual([0, 0, 0]);
  });

  it("names the years something spans", () => {
    expect([spanText([]), spanText([2024]), spanText([2026, 2024, 2025])]).toEqual(["", "2024", "2024 to 2026"]);
  });
});

describe("brushes of the stages", () => {
  it("lets every item of an opening begin after the one before it and all of them end with it", () => {
    for (const n of [1, 2, 24, 400]) {
      const at = (i: number, k: number) => turn(k, i, n, 0.5);
      expect(at(0, 0)).toBe(0);
      expect(at(n - 1, 1)).toBeCloseTo(1);
      for (let i = 1; i < n; i++) expect(at(i, 0.4)).toBeLessThanOrEqual(at(i - 1, 0.4));
    }
  });

  it("walks once around a circuit", () => {
    const o = outline("M0 0L10 0L10 10L0 10Z");
    expect(o.at(0)).toEqual(o.at(1));
    expect(o.at(0.25)[0]).toBeCloseTo(10);
    expect(o.at(-0.25)).toEqual(o.at(0.75));
  });

  it("falls back to a readable colour where none is stored", () => {
    const ink = { paper: false, fg: "#ffffff", mute: "#999999", line: "#333333", bg: "#000000", accent: "#ff4a8d" } as Ink;
    expect(tint(null, ink, "#123456")).toBe("#123456");
    expect(tint("not a colour", ink)).toMatch(/^#/);
  });
});
