import type { ResultFact } from "./types";

/** Main races won from the first grid position. The grid is stored for every season, qualifying only for the current one. */
export function wonFromP1(results: ResultFact[]) {
  const first = new Map(results.filter((r) => r.session === "race" && r.gridPosition === 1).map((r) => [r.raceId, r.driverId]));
  let races = 0;
  let converted = 0;
  for (const r of results) {
    if (r.session !== "race" || r.finishPosition !== 1 || !first.has(r.raceId)) continue;
    races += 1;
    if (first.get(r.raceId) === r.driverId) converted += 1;
  }
  return { races, converted };
}

/** Last `n` main-race results of a driver, oldest first. Facts arrive in order of season; rounds are sorted here. */
export function recentForm(driverId: number, results: ResultFact[], n = 5): ResultFact[] {
  const order = [...new Set(results.map((r) => r.seasonId))];
  return results
    .filter((r) => r.session === "race" && r.driverId === driverId)
    .sort((a, b) => order.indexOf(a.seasonId) - order.indexOf(b.seasonId) || a.round - b.round)
    .slice(-n);
}

/**
 * How much one race's order moved: sum of |grid − finish| over classified finishers with a recorded
 * grid. Null when no such finisher exists. Not an overtake count.
 */
export function placesChanged(results: { finishPosition: number | null; gridPosition: number | null }[]): number | null {
  const moves = results.filter((r) => r.finishPosition != null && r.gridPosition != null).map((r) => Math.abs(r.gridPosition! - r.finishPosition!));
  return moves.length ? moves.reduce((a, m) => a + m, 0) : null;
}
