/**
 * "Best in column", the timing-screen rule used across the interface (shown in purple):
 * the best value among the present values of one comparable set, by the metric's direction.
 * - Missing values are never best and never count as zero.
 * - Ties: every tied value is best.
 * - No highlight when fewer than two values are present, when all are equal, or when more than three entrants that
 *   make up a third of the set or more share the best value: then it marks nobody out.
 */
export type Better = "high" | "low";

export const standsOut = (ties: number, n: number) => n > 1 && ties < n && (ties <= 3 || ties < n / 3);

export function bestValue(values: readonly (number | null | undefined)[], better: Better): number | null {
  const present = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (present.length < 2) return null;
  const best = better === "high" ? Math.max(...present) : Math.min(...present);
  return standsOut(present.filter((v) => v === best).length, present.length) ? best : null;
}

/** Flags, one per input value: true where the value is the best of the set. */
export function bestFlags(values: readonly (number | null | undefined)[], better: Better): boolean[] {
  const best = bestValue(values, better);
  return values.map((v) => best != null && v === best);
}
