import { describe, expect, it } from "vitest";
import { driverStandings, leadByRound, raceMarks, raceMoment, type RaceRun } from "@/lib/analytics";
import { res } from "./helpers/facts";

const car = (id: number, grid: number, place: number | null, laps: number, ms: number | null, stops: [number, number][] = [], out: string | null = null) => ({ id, name: `Driver ${id}`, short: `${id}`, color: null, grid, place, laps, ms, gap: "", out, stops });
const race = (cars: RaceRun["cars"]): RaceRun => ({ path: "", laps: 50, ms: 5_000_000, slot: 0.002, cars });

describe("a race between the grid and the flag", () => {
  it("starts in the order of the grid and ends in the stored one", () => {
    const r = race([car(1, 2, 1, 50, 5_000_000), car(2, 1, 2, 50, 5_010_000), car(3, 3, 3, 49, 5_040_000)]);
    expect(raceMoment(r, 0).order).toEqual([1, 0, 2]);
    const end = raceMoment(r, 1);
    expect(end.order).toEqual([0, 1, 2]);
    expect(end.lead).toBeCloseTo(50, 6);
    // Ten seconds behind at its own pace, which is a tenth of a lap.
    expect(50 - end.cars[1].d!).toBeCloseTo(0.1, 2);
  });
  it("lets a car stand for the time of its stop, and still brings it home in its own time", () => {
    const r = race([car(1, 1, 1, 50, 5_000_000, [[25, 20_000]]), car(2, 2, 2, 50, 5_001_000)]);
    const at = raceMarks(r).stops[0].at;
    const [before, during] = [raceMoment(r, at).cars[0].d!, raceMoment(r, at + 10_000 / r.ms).cars[0]];
    expect(before).toBeCloseTo(25, 6);
    expect(during.d).toBeCloseTo(25, 6);
    expect(during.stop).toBe(20_000);
    expect(raceMoment(r, 1).cars[0].d).toBeCloseTo(50, 6);
  });
  it("puts who went out last, and gives no distance to a car without a time", () => {
    const r = race([car(1, 1, 1, 50, 5_000_000), car(2, 2, null, 20, 2_100_000, [], "Retired"), car(3, 3, 2, 50, null)]);
    const m = raceMoment(r, 0.9);
    expect(m.cars[1].out).toBe(true);
    expect(m.cars[2].d).toBeNull();
    expect(m.order).toEqual([0, 2, 1]);
  });
});

describe("lead by round", () => {
  it("is the distance to the best of the others, below zero while behind", () => {
    const results = [res({ driverId: 1, round: 1, pos: 2, points: 18 }), res({ driverId: 2, round: 1, pos: 1, points: 25 }), res({ driverId: 1, round: 2, pos: 1, points: 25 }), res({ driverId: 2, round: 2, pos: null })];
    expect(leadByRound(1, results)).toEqual([-7, 18]);
    expect(driverStandings(results)[0].key).toBe(1);
  });
});
