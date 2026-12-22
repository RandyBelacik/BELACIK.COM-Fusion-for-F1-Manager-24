/** Small-sample statistics used by every metric. Null means "not enough values", never zero. */

export function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Quantile by linear interpolation (type 7, the spreadsheet default). */
export function quantile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const h = (s.length - 1) * p;
  const lo = Math.floor(h);
  return s[lo] + (h - lo) * ((s[Math.ceil(h)] ?? s[lo]) - s[lo]);
}

/** Median of a list; null when empty. */
export const median = (values: number[]): number | null => quantile(values, 0.5);

/** Interquartile range (Q3 − Q1); null for fewer than four values. */
export function iqr(values: number[]): number | null {
  return values.length < 4 ? null : quantile(values, 0.75)! - quantile(values, 0.25)!;
}

/** Five-number summary for a box plot: min, lower quartile, median, upper quartile, max. */
export function fiveNumber(values: number[]): [number, number, number, number, number] | null {
  if (!values.length) return null;
  return [0, 0.25, 0.5, 0.75, 1].map((p) => quantile(values, p)!) as [number, number, number, number, number];
}

const squares = (values: number[]) => {
  const m = mean(values)!;
  return values.reduce((a, v) => a + (v - m) ** 2, 0);
};
/** Population standard deviation: the spread of exactly these values. Null for fewer than two. */
export function stdDev(values: number[]): number | null {
  return values.length < 2 ? null : Math.sqrt(squares(values) / values.length);
}
/** Sample standard deviation (n − 1), for comparing people with different numbers of races. */
export function sampleSd(values: number[]): number | null {
  return values.length < 2 ? null : Math.sqrt(squares(values) / (values.length - 1));
}

export type Rate = { k: number; n: number; rate: number; low: number; high: number };
/** Share k/n with its Wilson 95 % interval, which stays sensible for few races. Null when n = 0. */
export function wilson(k: number, n: number): Rate | null {
  if (!n) return null;
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  // At 0 and n the bound is exact; rounding must not leave 2.8e-17 there.
  return { k, n, rate: p, low: k === 0 ? 0 : centre - half, high: k === n ? 1 : centre + half };
}

/** Theil–Sen slope: the median of all pairwise slopes. One outlier does not turn it. */
export function theilSen(points: { x: number; y: number }[], minimum = 5): number | null {
  if (points.length < minimum) return null;
  const slopes: number[] = [];
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) if (points[j].x !== points[i].x) slopes.push((points[j].y - points[i].y) / (points[j].x - points[i].x));
  return median(slopes);
}

/** Effective number of contenders: 1 / Σ share². Seven, three and one wins behave like 2.05 equal winners. */
export function effectiveNumber(values: number[]): number | null {
  const total = values.reduce((a, b) => a + b, 0);
  return total > 0 ? 1 / values.reduce((a, v) => a + (v / total) ** 2, 0) : null;
}

/** Floating-point sums of x.5 points are rounded to one decimal to avoid 0.1 + 0.2 artefacts. */
export function round1(x: number): number {
  return Math.round(x * 10) / 10;
}
