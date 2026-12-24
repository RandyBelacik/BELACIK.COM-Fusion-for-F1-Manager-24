import type { ResultFact } from "./types";

/** One round of a career: the year it belongs to and how it is named. */
export type Stop = { year: number; label: string };
/**
 * The results of several seasons with their rounds counted through, because "round 3" names a race in each of them. The
 * results come in the order they were run; `stops[i]` says which season and round the i-th one was.
 */
export function countThrough<T extends Pick<ResultFact, "raceId" | "seasonId" | "round">>(results: T[], years: Map<number, number>): { results: T[]; stops: Stop[] } {
  const at = new Map<number, number>();
  const stops: Stop[] = [];
  for (const r of results) {
    if (at.has(r.raceId)) continue;
    at.set(r.raceId, stops.length + 1);
    stops.push({ year: years.get(r.seasonId) ?? 0, label: `${years.get(r.seasonId) ?? ""} round ${r.round}`.trim() });
  }
  return { results: results.map((r) => ({ ...r, round: at.get(r.raceId)! })), stops };
}
