/**
 * Cumulative points after each completed round, per entrant (driver or team).
 * Rounds come from the results themselves, so only rounds with results appear. An entrant that did
 * not take part in a round carries its previous total forward (points do not reset).
 */
import { round1 } from "./statistics";
import type { StandingRow } from "./standings";
import type { ResultFact } from "./types";

export type ProgressionSeries = { key: number; cumulative: number[] };
export type Progression = { rounds: number[]; series: ProgressionSeries[] };

export function pointsProgression(results: ResultFact[], keyOf: (r: ResultFact) => number, keys?: number[]): Progression {
  const rounds = [...new Set(results.map((r) => r.round))].sort((a, b) => a - b);
  const wanted = keys ?? [...new Set(results.map(keyOf))];
  const series = wanted.map((key) => {
    let total = 0;
    const cumulative = rounds.map((round) => {
      total += results.filter((r) => r.round === round && keyOf(r) === key).reduce((a, r) => a + r.points, 0);
      return round1(total);
    });
    return { key, cumulative };
  });
  return { rounds, series };
}

/** Championship position after each round (1 = leader) by the full standings rules; null before the first result. */
export function positionProgression(results: ResultFact[], standings: (results: ResultFact[]) => StandingRow[], keys: number[]): { rounds: number[]; series: { key: number; positions: (number | null)[] }[] } {
  const rounds = [...new Set(results.map((r) => r.round))].sort((a, b) => a - b);
  const tables = rounds.map((round) => new Map(standings(results.filter((r) => r.round <= round)).map((s) => [s.key, s.position])));
  return { rounds, series: keys.map((key) => ({ key, positions: tables.map((t) => t.get(key) ?? null) })) };
}
