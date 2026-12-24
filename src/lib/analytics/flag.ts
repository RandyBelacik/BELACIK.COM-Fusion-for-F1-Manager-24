import type { ResultFact } from "./types";

const isClassified = (r: ResultFact) => r.status === "finished" && r.finishPosition != null;

/** One car at the moment the winner finished: how far behind, as a share of one lap of its own, and whole laps behind. */
export type AtFlag = { driverId: number; behind: number; laps: number };

/**
 * Where every classified car was when the winner crossed the line. The save holds the time over a car's own laps, so what it still
 * had to drive then is known: (own time − the winner's time) at its own average lap. For a lapped car that is the rest of its last
 * lap. Average pace is used for a part of one lap, so a place is exact to a few hundredths of a lap, not to the metre.
 */
export function atTheFlag(results: ResultFact[]): AtFlag[] {
  const main = results.filter((r) => r.session === "race" && isClassified(r));
  const first = main.find((r) => r.finishPosition === 1);
  if (!first?.totalTimeMs || !first.lapsCompleted) return [];
  return main
    .toSorted((a, b) => a.finishPosition! - b.finishPosition!)
    .flatMap((r) => {
      if (!r.totalTimeMs || !r.lapsCompleted) return [];
      const left = (r.totalTimeMs - first.totalTimeMs!) / (r.totalTimeMs / r.lapsCompleted);
      return left < 0 ? [] : [{ driverId: r.driverId, behind: left, laps: first.lapsCompleted! - r.lapsCompleted }];
    });
}
