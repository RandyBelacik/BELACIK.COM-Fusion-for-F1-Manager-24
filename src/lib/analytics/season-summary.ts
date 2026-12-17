import type { QualifyingFact, ResultFact } from "./types";

export type TitleFight = {
  /** Most points one driver scored in a single main race / sprint this season (null = none run yet). */
  maxRace: number | null;
  maxSprint: number | null;
  /** Upper bound of points still available to one driver; null when it cannot be estimated. */
  available: number | null;
  /** Drivers who can still reach the leader's total. */
  contenders: number;
  decided: boolean;
};

/**
 * Whether the drivers' title is still open. The points a driver can still win are estimated from
 * this season's own results: remaining main races × the most points any driver scored in one main
 * race, plus remaining sprints × the most scored in one sprint. Using observed maxima keeps the
 * estimate correct for whatever points system (fastest-lap point or not) the save uses.
 * A driver is a contender while their points + available >= the leader's points.
 */
export function titleFight(standings: { points: number }[], results: ResultFact[], remaining: { hasSprint: boolean }[], seasonCompleted: boolean): TitleFight {
  const max = (session: ResultFact["session"]) => {
    const pts = results.filter((r) => r.session === session).map((r) => r.points);
    return pts.length ? Math.max(...pts) : null;
  };
  const maxRace = max("race");
  const maxSprint = max("sprint");
  const sprintsLeft = remaining.filter((r) => r.hasSprint).length;
  const available =
    seasonCompleted || !remaining.length
      ? 0
      : maxRace == null || (sprintsLeft > 0 && maxSprint == null)
        ? null
        : remaining.length * maxRace + sprintsLeft * (maxSprint ?? 0);
  const leader = standings[0]?.points;
  if (leader == null) return { maxRace, maxSprint, available, contenders: 0, decided: false };
  const contenders = available == null ? standings.length : standings.filter((s) => s.points + available >= leader).length;
  return { maxRace, maxSprint, available, contenders, decided: available != null && contenders === 1 };
}

/** Main races won from pole: races with both a pole sitter and a winner, and how many matched. */
export function poleConversion(results: ResultFact[], qualifying: QualifyingFact[]) {
  const pole = new Map(qualifying.filter((q) => q.position === 1).map((q) => [q.raceId, q.driverId]));
  let races = 0;
  let converted = 0;
  for (const r of results) {
    if (r.session !== "race" || r.finishPosition !== 1 || !pole.has(r.raceId)) continue;
    races += 1;
    if (pole.get(r.raceId) === r.driverId) converted += 1;
  }
  return { races, converted };
}

/** Last `n` main-race results of a driver in round order (oldest first). */
export function recentForm(driverId: number, results: ResultFact[], n = 5): ResultFact[] {
  return results
    .filter((r) => r.session === "race" && r.driverId === driverId)
    .sort((a, b) => a.seasonId - b.seasonId || a.round - b.round)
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
