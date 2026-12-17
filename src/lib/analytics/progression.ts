/**
 * Cumulative points after each completed round, per entrant (driver or team).
 * Rounds come from the results themselves, so only rounds with results appear. An entrant that did
 * not take part in a round carries its previous total forward (points do not reset).
 */
import { round1 } from "./driver-stats";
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

/** Championship position after each round (1 = leader), using the same ordering as standings. */
export function positionProgression(results: ResultFact[], keyOf: (r: ResultFact) => number, keys: number[]): Progression {
  const p = pointsProgression(results, keyOf);
  const series = keys.map((key) => ({
    key,
    cumulative: p.rounds.map((_, i) => {
      const own = p.series.find((s) => s.key === key)?.cumulative[i] ?? 0;
      return 1 + p.series.filter((s) => s.cumulative[i] > own).length;
    }),
  }));
  return { rounds: p.rounds, series };
}
