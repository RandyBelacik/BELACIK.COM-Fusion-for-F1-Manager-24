import { describe, expect, it } from "vitest";
import { buildChannels, countThrough, joinChannels } from "@/lib/analytics";
import type { ResultFact } from "@/lib/analytics/types";

const r = (seasonId: number, round: number, driverId: number, points: number, finishPosition: number | null = 1, session: "race" | "sprint" = "race"): ResultFact => ({
  raceId: seasonId * 100 + round, seasonId, round, session, driverId, teamId: 1, gridPosition: null, finishPosition, status: finishPosition == null ? "dnf" : "finished", points,
  fastestLap: false, lapsCompleted: null, totalTimeMs: null, bestLapMs: null, targetPosition: null, targetMet: null,
} as ResultFact);

describe("a career counted through", () => {
  const list = [r(1, 1, 5, 25), r(1, 1, 5, 8, 1, "sprint"), r(1, 2, 5, 18, 2), r(2, 1, 5, 0, null), r(2, 1, 6, 25)];
  it("gives every race its own number, a sprint that of its weekend", () => {
    const { results, stops } = countThrough(list, new Map([[1, 2026], [2, 2027]]));
    expect(results.map((x) => x.round)).toEqual([1, 1, 2, 3, 3]);
    expect(stops).toEqual([{ year: 2026, label: "2026 round 1" }, { year: 2026, label: "2026 round 2" }, { year: 2027, label: "2027 round 1" }]);
  });
  it("puts the measures of the seasons behind one another without mixing them", () => {
    const of = (s: number) => buildChannels(list.filter((x) => x.seasonId === s), [], []);
    const all = joinChannels([of(1), of(2)]);
    expect(all.rounds).toEqual([1, 2, 3]);
    // Points begin again with a season, and who did not race yet has no value.
    expect(all.channels.points_cum[5]).toEqual([33, 51, 0]);
    expect(all.channels.points_cum[6]).toEqual([null, null, 25]);
  });
});
