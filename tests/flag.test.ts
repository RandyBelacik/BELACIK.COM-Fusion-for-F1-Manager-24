import { describe, expect, it } from "vitest";
import { atTheFlag } from "@/lib/analytics";
import { res } from "./helpers/facts";

const lap = 90_000;
const car = (driverId: number, finishPosition: number, laps: number, ms: number | null) => res({ driverId, round: 1, pos: finishPosition, session: "race", status: "finished", lapsCompleted: laps, totalTimeMs: ms });

describe("where the others were at the flag", () => {
  it("puts the winner on the line, a car that is ten seconds behind that far behind it, and counts laps down", () => {
    const [a, b, c] = atTheFlag([car(2, 2, 50, 50 * lap + 10_000), car(1, 1, 50, 50 * lap), car(3, 3, 49, 49 * lap + 95_000)]);
    expect(a).toEqual({ driverId: 1, behind: 0, laps: 0 });
    expect(b.behind).toBeCloseTo(10_000 / ((50 * lap + 10_000) / 50), 6);
    expect(c.laps).toBe(1);
    expect(c.behind).toBeCloseTo(5_000 / ((49 * lap + 95_000) / 49), 6);
  });
  it("leaves out a car without a time, and says nothing without the time of the winner", () => {
    expect(atTheFlag([car(1, 1, 50, 50 * lap), car(2, 2, 50, null)])).toHaveLength(1);
    expect(atTheFlag([car(1, 1, 50, null), car(2, 2, 50, 50 * lap)])).toEqual([]);
  });
});
