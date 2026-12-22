/**
 * Driver metrics. Definitions are normative; docs/ANALYTICS_METHODOLOGY.md mirrors them.
 *
 * start          a main-race result whose status is not 'dns'. Sprints are not starts.
 * win / podium   classified main-race finish of 1 / 1–3.
 * pole           qualifying position 1 (qualifying classification, not grid after penalties). Null when any
 *                race the driver took part in has no stored qualifying: the game deletes past seasons.
 * startsFromP1   main races started from grid position 1; covers every season.
 * points         all points scored (main race + sprint).
 * avgFinish      mean of CLASSIFIED main-race finishing positions. DNF/DSQ/DNS are excluded,
 *                not imputed; null when there is no classified finish.
 * avgGrid        mean main-race grid position where a grid position is recorded.
 * avgQualifying  mean qualifying position.
 * dnfs           main-race results with status 'dnf' (disqualifications counted separately).
 * dnfRate        dnfs / starts; null when starts = 0.
 * pointsPerStart main-race points / starts; null when starts = 0. Sprint points are left out, because
 *                seasons differ in the number of sprints.
 * avgPositionsGained mean of (grid − finish) over classified main-race finishes with a grid.
 */
import { mean, round1 } from "./statistics";
import type { QualifyingFact, ResultFact } from "./types";

export type DriverStats = {
  driverId: number;
  entries: number;
  starts: number;
  wins: number;
  podiums: number;
  poles: number | null;
  startsFromP1: number;
  points: number;
  sprintPoints: number;
  classifiedFinishes: number;
  bestFinish: number | null;
  avgFinish: number | null;
  avgGrid: number | null;
  avgQualifying: number | null;
  dnfs: number;
  dsqs: number;
  dnfRate: number | null;
  pointsPerStart: number | null;
  avgPositionsGained: number | null;
  fastestLaps: number;
};

const ratio = (n: number, d: number): number | null => (d > 0 ? n / d : null);

export function computeDriverStats(driverId: number, results: ResultFact[], qualifying: QualifyingFact[]): DriverStats {
  const mine = results.filter((r) => r.driverId === driverId);
  const main = mine.filter((r) => r.session === "race");
  const starts = main.filter((r) => r.status !== "dns");
  const classified = main.filter((r) => r.status === "finished" && r.finishPosition != null);
  const finishes = classified.map((r) => r.finishPosition as number);
  const quali = qualifying.filter((q) => q.driverId === driverId);
  const gained = classified.filter((r) => r.gridPosition != null).map((r) => (r.gridPosition as number) - (r.finishPosition as number));
  const points = round1(mine.reduce((a, r) => a + r.points, 0));
  const racePoints = round1(main.reduce((a, r) => a + r.points, 0));
  const qualified = new Set(qualifying.map((q) => q.raceId));
  const covered = main.length > 0 && main.every((r) => qualified.has(r.raceId));
  const dnfs = main.filter((r) => r.status === "dnf").length;

  return {
    driverId,
    entries: main.length,
    starts: starts.length,
    wins: finishes.filter((p) => p === 1).length,
    podiums: finishes.filter((p) => p <= 3).length,
    poles: covered ? quali.filter((q) => q.position === 1).length : null,
    startsFromP1: starts.filter((r) => r.gridPosition === 1).length,
    points,
    sprintPoints: round1(mine.filter((r) => r.session === "sprint").reduce((a, r) => a + r.points, 0)),
    classifiedFinishes: classified.length,
    bestFinish: finishes.length ? Math.min(...finishes) : null,
    avgFinish: mean(finishes),
    avgGrid: mean(main.filter((r) => r.gridPosition != null).map((r) => r.gridPosition as number)),
    avgQualifying: mean(quali.map((q) => q.position)),
    dnfs,
    dsqs: main.filter((r) => r.status === "dsq").length,
    dnfRate: ratio(dnfs, starts.length),
    pointsPerStart: ratio(racePoints, starts.length),
    avgPositionsGained: mean(gained),
    fastestLaps: main.filter((r) => r.fastestLap).length,
  };
}
