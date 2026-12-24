/**
 * Driver metrics beyond totals. Each returns its sample size, and null when the sample is too small to mean
 * anything. Retirements are shown next to a value, never given an invented position.
 */
import { mean, median, quantile, sampleSd, wilson, type Rate } from "./statistics";
import type { ResultFact } from "./types";

const mainRaces = (driverId: number, results: ResultFact[]) => results.filter((r) => r.driverId === driverId && r.session === "race" && r.status !== "dns");
const isClassified = (r: ResultFact) => r.status === "finished" && r.finishPosition != null;

export type FinishDistribution = { starts: number; classified: number; mean: number; median: number; q1: number; q3: number; iqr: number; p10: number; p90: number; sd: number };
export const DISTRIBUTION_MIN = 5;

/** Spread of classified finishes. Read it with `classified` of `starts`: retirements are not in it. */
export function finishDistribution(driverId: number, results: ResultFact[]): FinishDistribution | null {
  const starts = mainRaces(driverId, results);
  const xs = starts.filter(isClassified).map((r) => r.finishPosition!);
  if (xs.length < DISTRIBUTION_MIN) return null;
  const q = (p: number) => quantile(xs, p)!;
  return { starts: starts.length, classified: xs.length, mean: mean(xs)!, median: q(0.5), q1: q(0.25), q3: q(0.75), iqr: q(0.75) - q(0.25), p10: q(0.1), p90: q(0.9), sd: sampleSd(xs)! };
}

export type ScoringRate = { starts: number; racePointsPerStart: number | null; sprints: number; sprintPointsPerStart: number | null; pointsFinishes: number; pointsFinishRate: number | null };

/** Points per start with sprints apart, and how often a start brought points. A retirement counts as a start. */
export function scoringRate(driverId: number, results: ResultFact[]): ScoringRate {
  const starts = mainRaces(driverId, results);
  const sprints = results.filter((r) => r.driverId === driverId && r.session === "sprint" && r.status !== "dns");
  const scoring = starts.filter((r) => r.points > 0).length;
  return {
    starts: starts.length,
    racePointsPerStart: mean(starts.map((r) => r.points)),
    sprints: sprints.length,
    sprintPointsPerStart: mean(sprints.map((r) => r.points)),
    pointsFinishes: scoring,
    pointsFinishRate: starts.length ? scoring / starts.length : null,
  };
}

export type RaceGap = { round: number; raceId: number; gapPct: number; gapPerLapMs: number; leadLap: boolean };

/**
 * Average race lap against the winner's, for classified finishers. A lapped car's time covers its own laps, so
 * its average is valid and it stays in: leaving it out would flatter slow cars. Fuel, tyres, stops and safety
 * cars are inside the value, so it is not clean pace.
 */
export function raceGaps(driverId: number, results: ResultFact[]): RaceGap[] {
  const winners = new Map(results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => [r.raceId, r]));
  return mainRaces(driverId, results).flatMap((r) => {
    const w = winners.get(r.raceId);
    if (!isClassified(r) || !r.totalTimeMs || !r.lapsCompleted || !w?.totalTimeMs || !w.lapsCompleted) return [];
    const mine = r.totalTimeMs / r.lapsCompleted;
    const best = w.totalTimeMs / w.lapsCompleted;
    return [{ round: r.round, raceId: r.raceId, gapPct: (mine / best - 1) * 100, gapPerLapMs: mine - best, leadLap: r.lapsCompleted === w.lapsCompleted }];
  });
}

/** Own best race lap against the best lap of the race, classified finishers only. */
export function bestLapGaps(driverId: number, results: ResultFact[]): { round: number; raceId: number; gapPct: number }[] {
  const best = new Map<number, number>();
  for (const r of results) if (r.session === "race" && r.bestLapMs) best.set(r.raceId, Math.min(best.get(r.raceId) ?? Infinity, r.bestLapMs));
  return mainRaces(driverId, results).flatMap((r) => (isClassified(r) && r.bestLapMs ? [{ round: r.round, raceId: r.raceId, gapPct: (r.bestLapMs / best.get(r.raceId)! - 1) * 100 }] : []));
}

/** Grid bands: places gained depend on where a car starts, so gains are compared within a band. */
export const GRID_BANDS: readonly [number, number][] = [[1, 3], [4, 6], [7, 10], [11, 15], [16, Infinity]];
const GAIN_MIN = 5;
const BAND_MIN = 10;
const bandOf = (grid: number) => GRID_BANDS.findIndex(([lo, hi]) => grid >= lo && grid <= hi);
const withGrid = (results: ResultFact[]) => results.filter((r) => r.session === "race" && isClassified(r) && r.gridPosition != null);

/** Mean places gained per season and grid band. Key: `${seasonId}|${band}`. */
export function bandGains(results: ResultFact[]): Map<string, { mean: number; n: number }> {
  const groups = new Map<string, number[]>();
  for (const r of withGrid(results)) {
    const key = `${r.seasonId}|${bandOf(r.gridPosition!)}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(r.gridPosition! - r.finishPosition!);
  }
  return new Map([...groups].map(([k, xs]) => [k, { mean: mean(xs)!, n: xs.length }]));
}

/** Places gained beyond what drivers starting from the same part of the grid gained that season. */
export function gridAdjustedGain(driverId: number, results: ResultFact[], bands = bandGains(results)): { value: number; raw: number; n: number } | null {
  const mine = withGrid(results).filter((r) => r.driverId === driverId);
  const adjusted = mine.flatMap((r) => {
    const band = bands.get(`${r.seasonId}|${bandOf(r.gridPosition!)}`)!;
    return band.n >= BAND_MIN ? [r.gridPosition! - r.finishPosition! - band.mean] : [];
  });
  if (adjusted.length < GAIN_MIN) return null;
  return { value: mean(adjusted)!, raw: mean(mine.map((r) => r.gridPosition! - r.finishPosition!))!, n: adjusted.length };
}

/** Races with a target and its outcome that a figure needs. */
export const TARGET_MIN = 5;
/** How often the race sponsor's target was met, by the game's own count, and the median places against it. */
export function sponsorTargets(driverId: number, results: ResultFact[]): { rate: Rate; places: number | null } | null {
  const mine = mainRaces(driverId, results).filter((r) => r.targetPosition != null && r.targetMet != null);
  if (mine.length < TARGET_MIN) return null;
  return { rate: wilson(mine.filter((r) => r.targetMet).length, mine.length)!, places: median(mine.filter(isClassified).map((r) => r.targetPosition! - r.finishPosition!)) };
}

export type Conversion = { hit: number; of: number };
/** What grid positions were turned into. A retirement counts as not converted. */
export function startConversion(driverId: number, results: ResultFact[]): { p1ToWin: Conversion; top3ToPodium: Conversion; top10ToPoints: Conversion; outsideTop10ToPoints: Conversion } {
  const starts = mainRaces(driverId, results).filter((r) => r.gridPosition != null);
  const conv = (from: (grid: number) => boolean, to: (r: ResultFact) => boolean): Conversion => {
    const set = starts.filter((r) => from(r.gridPosition!));
    return { hit: set.filter(to).length, of: set.length };
  };
  return {
    p1ToWin: conv((g) => g === 1, (r) => r.finishPosition === 1),
    top3ToPodium: conv((g) => g <= 3, (r) => r.finishPosition != null && r.finishPosition <= 3),
    top10ToPoints: conv((g) => g <= 10, (r) => r.points > 0),
    outsideTop10ToPoints: conv((g) => g > 10, (r) => r.points > 0),
  };
}

/** Retirements per start with a 95 % interval. The save has no cause, so this is not a reliability rating. */
export function retirementRate(starts: ResultFact[]): Rate | null {
  const main = starts.filter((r) => r.session === "race" && r.status !== "dns");
  return wilson(main.filter((r) => r.status === "dnf").length, main.length);
}

/** The longest runs of main-race starts of one driver that all ended in a classified finish. `order` holds the races, oldest first. */
export function longestFinishing(results: ResultFact[], order: number[]): { n: number; runs: { driverId: number; from: number; to: number }[] } | null {
  const at = new Map(order.map((id, i) => [id, i]));
  let n = 0;
  let runs: { driverId: number; from: number; to: number }[] = [];
  for (const [driverId, starts] of Map.groupBy(results.filter((r) => r.session === "race" && r.status !== "dns" && at.has(r.raceId)), (r) => r.driverId)) {
    let run: ResultFact[] = [];
    for (const r of starts.sort((a, b) => at.get(a.raceId)! - at.get(b.raceId)!)) {
      run = r.finishPosition != null ? [...run, r] : [];
      if (!run.length || run.length < n) continue;
      const found = { driverId, from: run[0].raceId, to: r.raceId };
      runs = run.length > n ? [found] : [...runs, found];
      n = run.length;
    }
  }
  return n ? { n, runs } : null;
}

/** Stops sorted into ten equal parts of the race distance, by the share of it that was completed. */
export function stopTenths<T extends { share: number }>(stops: T[]): T[][] {
  const parts: T[][] = Array.from({ length: 10 }, () => []);
  for (const s of stops) parts[Math.min(9, Math.floor(s.share * 10 + 1e-9))].push(s);
  return parts;
}

const FORM_LAST = 5;
const FORM_EARLIER = 3;
/** Mean race points of the last five starts minus the mean of the earlier starts of the season. Not a forecast. */
export function formDelta(driverId: number, results: ResultFact[]): { recent: number; earlier: number; delta: number } | null {
  const pts = mainRaces(driverId, results).sort((a, b) => a.round - b.round).map((r) => r.points);
  if (pts.length < FORM_LAST + FORM_EARLIER) return null;
  const recent = mean(pts.slice(-FORM_LAST))!;
  const earlier = mean(pts.slice(0, -FORM_LAST))!;
  return { recent, earlier, delta: recent - earlier };
}

export const medianOf = (gaps: { gapPct: number }[], minimum = 3): number | null => (gaps.length < minimum ? null : median(gaps.map((g) => g.gapPct)));
