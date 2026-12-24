import type { Block } from "./screens/types";

/**
 * The same numbers in another drawing. Which drawings a block can take follows from what its numbers mean: only amounts that
 * can be added up may be drawn as parts of a whole, and nothing is drawn as a course through a value that is missing.
 */
export const DRAWINGS = {
  lines: { label: "Lines", says: "A line for each" },
  heat: { label: "Heat", says: "A row for each, brighter where the value is better or higher" },
  small: { label: "Small multiples", says: "A small chart for each, all on one scale" },
  ranks: { label: "Ranks", says: "The order by points among those shown, race by race" },
  stream: { label: "Stream", says: "The points of all of them on top of each other" },
  bars: { label: "Bars", says: "A bar for each" },
  area: { label: "Shares", says: "An area for each, as large as its share of the whole" },
  fan: { label: "Fan", says: "A ray for each, as long as its value" },
  matrix: { label: "Table", says: "A cell for each way from a row to a column" },
  flow: { label: "Flow", says: "A band for each way, as wide as it was often taken" },
} as const;
export type Drawing = keyof typeof DRAWINGS;
type Lines = Extract<Block, { is: "lines" }>;
type Bars = Extract<Block, { is: "bars" }>;
type Matrix = Extract<Block, { is: "matrix" }>;

export const sumOf = (v: number[]) => v.reduce((a, x) => a + x, 0);

/** The drawings a block can take, its usual one first. */
export function drawingsOf(b: Block): Drawing[] {
  if (b.is === "lines") {
    if (b.series.length < 2 || b.x.length < 2) return ["lines"];
    // A thing that stands there twice is compared with itself, in two seasons or two saves; that is no sum.
    const twice = new Set(b.series.map((s) => s.node ?? s.name)).size < b.series.length || b.series.some((s) => s.color === "second");
    const adds = b.y.f === "points" && !b.y.places && !b.y.signed && !b.steps && !twice && !b.series.some((s) => s.v.some((v) => v != null && v < 0));
    return ["lines", "heat", "small", ...(adds && b.series.length > 2 ? (["ranks", "stream"] as const) : [])];
  }
  if (b.is === "bars") {
    if (b.items.length < 3 || b.signed || b.items.some((i) => i.v.some((v) => v < 0)) || !b.items.some((i) => sumOf(i.v) > 0)) return ["bars"];
    return ["bars", ...(["int", "points", "money"].includes(b.f) && !b.unit ? (["area"] as const) : []), "fan"];
  }
  if (b.is === "matrix") return b.cells.some((r) => r.some((x) => x?.n)) ? ["matrix", "flow"] : ["matrix"];
  return [];
}

export type Box = { i: number; x: number; y: number; w: number; h: number };
/** Rectangles as large as their values, as close to squares as they go: rows are filled along the shorter side. */
export function treemap(values: number[], w: number, h: number): Box[] {
  const total = sumOf(values);
  if (!(total > 0) || w <= 0 || h <= 0) return [];
  const k = (w * h) / total;
  const left = values.map((v, i) => ({ i, a: v * k })).filter((x) => x.a > 0).sort((p, q) => q.a - p.a);
  const out: Box[] = [];
  let [x, y] = [0, 0];
  const worst = (row: { a: number }[], side: number) => { const s = row.reduce((a, r) => a + r.a, 0); return Math.max(...row.map((r) => Math.max((side * side * r.a) / (s * s), (s * s) / (side * side * r.a)))); };
  while (left.length) {
    const side = Math.max(1e-6, Math.min(w, h));
    const row = [left.shift()!];
    while (left.length && worst([...row, left[0]], side) <= worst(row, side)) row.push(left.shift()!);
    const thick = row.reduce((a, r) => a + r.a, 0) / side;
    let at = 0;
    for (const r of row) {
      const long = r.a / thick;
      out.push(w >= h ? { i: r.i, x, y: y + at, w: thick, h: long } : { i: r.i, x: x + at, y, w: long, h: thick });
      at += long;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
  }
  return out;
}

/** Bands on top of each other, around the middle. A value that is missing has no band, not one of nothing. */
export function streamOf(b: Lines): { bands: ([number, number] | null)[][]; most: number } {
  const bands: ([number, number] | null)[][] = b.series.map(() => []);
  let most = 0;
  b.x.forEach((_, i) => {
    const total = b.series.reduce((a, s) => a + (s.v[i] ?? 0), 0);
    most = Math.max(most, total);
    let at = -total / 2;
    b.series.forEach((s, k) => { const v = s.v[i]; bands[k].push(v == null ? null : [at, (at += v)]); });
  });
  return { bands, most };
}

/** Places by the value among those shown; whoever is level shares one. */
export const ranksOf = (b: Lines): (number | null)[][] => b.series.map((s) => s.v.map((v, i) => (v == null ? null : 1 + b.series.filter((o) => (o.v[i] ?? -Infinity) > v).length)));

/** Lowest and highest value of a set of lines. */
export function rangeOf(b: Lines): [number, number] {
  let [lo, hi] = [Infinity, -Infinity];
  for (const s of b.series) for (const v of s.v) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return [lo, hi];
}

export type Way = { from: number; to: number; n: number; a: number; b: number };
/** Ways from the rows to the columns of a matrix that counts them: where each band leaves and arrives, counted from the top. */
export function flowOf(m: Matrix): { ways: Way[]; out: number[]; into: number[]; total: number } {
  const out = m.rows.map((_, i) => sumOf(m.cells[i].map((c) => c?.n ?? 0)));
  const into = m.cols.map((_, j) => sumOf(m.cells.map((r) => r[j]?.n ?? 0)));
  const left = out.map(() => 0);
  const right = into.map(() => 0);
  const ways: Way[] = [];
  m.rows.forEach((_, from) => m.cols.forEach((__, to) => {
    const n = m.cells[from][to]?.n ?? 0;
    if (!n) return;
    ways.push({ from, to, n, a: left[from], b: right[to] });
    left[from] += n;
    right[to] += n;
  }));
  return { ways, out, into, total: sumOf(out) };
}
export type { Bars, Lines, Matrix };
