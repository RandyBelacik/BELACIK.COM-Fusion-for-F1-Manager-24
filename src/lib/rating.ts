/** The course of a rating, laid out for the opening of Patterns and records. Pure: the picture and its list read the same places. */
export type RatingLine = { id: number; name: string; short: string; color: string | null; /** The rating stands from after this race on; before the first race it is the one everyone begins with. */ from: number; v: number[] };
/** Strongest at the end first. `races`: what stands under the pointer, one for each race. `years`: the race a season begins with. */
export type RatingData = { lines: RatingLine[]; races: string[]; years: { at: number; year: number }[]; zero: number };

/** The rating of a line after race `k` (0: before the first). Null while the driver has not been compared yet. */
export const ratingAt = (l: RatingLine, k: number) => (k < l.from ? null : (l.v[Math.min(l.v.length - 1, k - l.from)] ?? null));
/** The order after race `k`, strongest first; whoever was not compared yet has no place. */
export const orderAt = (d: RatingData, k: number) => d.lines.flatMap((l, i) => { const v = ratingAt(l, k); return v == null || k === l.from ? [] : [{ i, v }]; }).sort((a, b) => b.v - a.v || a.i - b.i);

/** The scale: from step to step, with room for every value. */
export function scaleOf(d: RatingData) {
  const all = d.lines.flatMap((l) => l.v).concat(d.zero);
  const [min, max] = [Math.min(...all), Math.max(...all)];
  const step = [10, 20, 50, 100, 200, 500].find((s) => (max - min) / s <= 6) ?? 1000;
  const [lo, hi] = [Math.floor((min - step * 0.15) / step) * step, Math.ceil((max + step * 0.15) / step) * step];
  return { lo, hi, ticks: Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step), /** 0 at the top, 1 at the foot. */ y: (v: number) => (hi - v) / (hi - lo) };
}
/** A line in a box of 1000 by 1000. */
export function pathOf(d: RatingData, l: RatingLine, y: (v: number) => number) {
  const n = Math.max(1, d.races.length);
  return l.v.map((v, i) => `${i ? "L" : "M"}${(((l.from + i) / n) * 1000).toFixed(1)} ${(y(v) * 1000).toFixed(1)}`).join("");
}
