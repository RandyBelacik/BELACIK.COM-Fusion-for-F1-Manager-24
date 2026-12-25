import { day, isoDay, ofKind, recordDay, type Core } from "./model";
import { nowAt, once, results, seasonOf, weekendOf, type CoreResult } from "./facts";
import type { Layout } from "./layout";
import { placer } from "./placer";

/**
 * Five shapes that are built from the results of the drivers: the city, the dial, the ridge, the collider and the space
 * with three axes of the user's choice. Like the others they are deterministic and every place in them has a written meaning.
 */
type V3 = [number, number, number];
type Placed = Pick<Layout, "count" | "nodeCount" | "positions" | "time" | "team" | "set" | "row" | "first" | "threads" | "family"> & { /** The places are known already: only what they are read against is worked out. */ filled?: boolean };
const TAU = Math.PI * 2;

/** The points a driver had in the championship of the season after each result, by record. */
const running = (c: Core) => once(c, "running", () => {
  const sum = new Map<string, number>();
  const after = new Map<CoreResult, number>();
  for (const r of results(c)) {
    const k = `${r.seasonId} ${r.driverId}`;
    sum.set(k, (sum.get(k) ?? 0) + r.points);
    after.set(r, sum.get(k)!);
  }
  return after;
});
/** Drivers or constructors by the points they scored in the whole career. */
export const ranks = (c: Core, of: "driverId" | "teamId") => once(c, `ranks ${of}`, () => {
  const sum = new Map<number, number>();
  for (const r of results(c)) sum.set(r[of], (sum.get(r[of]) ?? 0) + r.points + 1e-3);
  return new Map([...sum].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([n], i) => [n, i]));
});
/** The circuits of the career in the order in which they were first raced. */
export const circuits = (c: Core) => once(c, "circuits by round", () => {
  const out = new Map<number, number>();
  for (const r of results(c)) { const n = c.nodes[r.raceId].up?.find((u) => c.nodes[u].k === "circuit"); if (n != null && !out.has(n)) out.set(n, out.size); }
  return out;
});

// ------------------------------------------------------------------------------------------------ axes of the space
export type AxisId = "date" | "round" | "season" | "finish" | "grid" | "gained" | "points" | "title" | "overtakes" | "driver" | "team" | "circuit";
type Axis = { id: AxisId; label: string; says: string; words: string[]; /** Null: the save does not hold it for this result. */ of: (c: Core, r: CoreResult) => number | null; tick?: (c: Core, v: number) => string; /** The best value is the smallest. */ down?: boolean };
const name = (c: Core, i: number | undefined) => (i == null ? "" : (c.nodes[i].a?.[0] ?? c.nodes[i].n));
const nth = (m: Map<number, number>, v: number) => [...m].find(([, i]) => i === v)?.[0];
export const AXES: Axis[] = [
  { id: "date", label: "Date", says: "Day of the race", words: ["date", "time", "day"], of: (_, r) => r.day, tick: (_, v) => isoDay(v).slice(0, 7) },
  { id: "round", label: "Round", says: "Number of the race in its season", words: ["round"], of: (_, r) => r.round },
  { id: "season", label: "Season", says: "Year of the season", words: ["season", "year"], of: (c, r) => Number(c.nodes[r.seasonId]?.n.match(/\d{4}/)?.[0] ?? NaN) || null },
  { id: "finish", label: "Finish", says: "Place at the flag. Retirements have none", words: ["finish", "place", "position", "result"], of: (_, r) => r.finishPosition, down: true },
  { id: "grid", label: "Grid", says: "Place at the start", words: ["grid", "start"], of: (_, r) => r.gridPosition, down: true },
  { id: "gained", label: "Places gained", says: "Grid minus finish", words: ["gained", "gain"], of: (_, r) => (r.gridPosition != null && r.finishPosition != null ? r.gridPosition - r.finishPosition : null) },
  { id: "points", label: "Points", says: "Points of the race", words: ["points", "score"], of: (_, r) => r.points },
  { id: "title", label: "Championship", says: "Points of the driver in the season after the race", words: ["title", "championship", "standing", "standings"], of: (c, r) => running(c).get(r) ?? null },
  { id: "overtakes", label: "Overtakes", says: "Overtakes of the driver in the race", words: ["overtakes", "passes"], of: (_, r) => r.overtakes },
  { id: "driver", label: "Driver", says: "Drivers by the points of the career, the best at the far end", words: ["driver", "drivers"], of: (c, r) => ranks(c, "driverId").get(r.driverId) ?? null, tick: (c, v) => name(c, nth(ranks(c, "driverId"), v)), down: true },
  { id: "team", label: "Constructor", says: "Constructors by the points of the career, the best at the far end", words: ["constructor", "constructors", "team", "teams"], of: (c, r) => ranks(c, "teamId").get(r.teamId) ?? null, tick: (c, v) => name(c, nth(ranks(c, "teamId"), v)), down: true },
  { id: "circuit", label: "Circuit", says: "Circuits in the order in which they were first raced", words: ["circuit", "circuits", "track"], of: (c, r) => circuits(c).get(c.nodes[r.raceId].up?.find((u) => c.nodes[u].k === "circuit") ?? -1) ?? null, tick: (c, v) => { const i = nth(circuits(c), v); return i == null ? "" : (c.nodes[i].a?.[0] ?? c.nodes[i].n).split(" ").slice(-1)[0]; } },
];
export type Axes = [AxisId, AxisId, AxisId];
export const PLAIN_AXES: Axes = ["date", "title", "team"];
export const axis = (id: AxisId) => AXES.find((a) => a.id === id)!;
/** Reads three different axes from words, or gives null. Fewer than three keep the others that are set. */
export function readAxes(words: string[], now: Axes = PLAIN_AXES): Axes | null {
  const hit = words.map((w) => AXES.find((a) => a.words.includes(w) || a.id === w)?.id);
  if (!hit.length || hit.length > 3 || hit.some((h) => !h) || new Set(hit).size !== hit.length) return null;
  const rest = [...now, ...PLAIN_AXES, ...AXES.map((a) => a.id)].filter((a) => !hit.includes(a));
  return [...hit, ...new Set(rest)].slice(0, 3) as Axes;
}
export type SpaceFrame = {
  points: Float32Array;
  threads: Float32Array;
  /** Per axis: where its values stand and what they are called. */
  ticks: { at: number; text: string }[][];
  /** Results with all three values, and all results. */
  shown: number;
  of: number;
};
const HALF = 1.15;
export { HALF as SPACE_HALF };

/** How many results have a value on all three axes, and how many there are. */
export function spaceSample(c: Core, axes: Axes): [shown: number, of: number] {
  const list = results(c);
  return [list.filter((r) => axes.every((a) => axis(a).of(c, r) != null)).length, list.length];
}

/** Places every result between three axes. What belongs to the same weekend of a driver stands beside the result. */
export function layoutSpace(c: Core, l: Placed, axes: Axes): SpaceFrame {
  const list = results(c);
  const uses = axes.map(axis);
  const value = list.map((r) => uses.map((a) => a.of(c, r)));
  const range = uses.map((_, k) => value.reduce<[number, number]>(([a, z], v) => (v[k] == null ? [a, z] : [Math.min(a, v[k]!), Math.max(z, v[k]!)]), [Infinity, -Infinity]));
  const scale = (k: number, v: number) => {
    const [a, z] = range[k];
    const u = z > a ? (v - a) / (z - a) : 0.5;
    return (uses[k].down ? 1 - u : u) * 2 * HALF - HALF;
  };
  const points = new Float32Array(l.count * 3);
  // Everything that has no place between these axes stays far outside of the box, all around it.
  for (let i = 0; i < l.count; i++) {
    const [a, y, d] = [i * 2.399963, 1 - (2 * (i + 0.5)) / l.count, 3.1 + 0.9 * (((i * 7919) % 1009) / 1009)];
    const s = Math.sqrt(1 - y * y);
    points.set([Math.cos(a) * s * d, y * d, Math.sin(a) * s * d], i * 3);
  }
  const at = new Map<string, V3>();
  let shown = 0;
  list.forEach((r, i) => {
    const v = value[i];
    if (v.some((x) => x == null)) return;
    shown++;
    const p = v.map((x, k) => scale(k, x!)) as V3;
    points.set(p, (l.first[r.ref[0]] + r.ref[1]) * 3);
    if (r.session === "race" || !at.has(`${r.driverId} ${r.raceId}`)) at.set(`${r.driverId} ${r.raceId}`, p);
  });
  c.sets.forEach((s, si) => {
    const [who, race] = [s.links.indexOf("driver"), s.links.indexOf("race")];
    if (s.id === "results" || s.family === "before" || who < 0 || race < 0) return;
    s.rows.forEach((r, ri) => {
      const p = at.get(`${r[who]} ${r[race]}`);
      if (!p) return;
      const i = l.first[si] + ri;
      const [a, b] = [i * 2.4, ((i * 13) % 97) / 97];
      points.set([p[0] + Math.cos(a) * 0.028 * b, p[1] + Math.sin(a * 1.7) * 0.028 * b, p[2] + Math.sin(a) * 0.028 * b], i * 3);
    });
  });
  // Names stand where their results are: on the wall behind the first or the last of the axes that sorts by them.
  const middle = (key: (r: CoreResult) => number | null | undefined) => {
    const sum = new Map<number, [V3, number]>();
    list.forEach((r) => { const n = key(r); const p = at.get(`${r.driverId} ${r.raceId}`); if (n == null || n < 0 || !p) return; const x = sum.get(n) ?? sum.set(n, [[0, 0, 0], 0]).get(n)!; for (const k of [0, 1, 2]) x[0][k] += p[k]; x[1]++; });
    return sum;
  };
  for (const key of [(r: CoreResult) => r.driverId, (r: CoreResult) => r.teamId, (r: CoreResult) => r.raceId, (r: CoreResult) => r.seasonId, (r: CoreResult) => c.nodes[r.raceId].up?.find((u) => c.nodes[u].k === "circuit")]) for (const [n, [p, k]] of middle(key)) points.set(p.map((x) => x / k), n * 3);
  const { from, to, part, driver, count } = l.threads;
  const threads = new Float32Array(count * 3);
  const has = new Set<number>();
  list.forEach((r, i) => { if (value[i].every((x) => x != null)) has.add(l.first[r.ref[0]] + r.ref[1]); });
  for (let i = 0; i < count; i++) {
    if (driver[i] < 0) continue;
    // A line rests on two results; if one has no place, nothing is drawn between them.
    const [a, b] = has.has(from[i]) && has.has(to[i]) ? [from[i], to[i]] : has.has(from[i]) ? [from[i], from[i]] : [to[i], to[i]];
    if (!has.has(a)) continue;
    for (const k of [0, 1, 2]) threads[i * 3 + k] = points[a * 3 + k] + (points[b * 3 + k] - points[a * 3 + k]) * part[i];
  }
  const ticks = uses.map((a, k) => {
    const [lo, hi] = range[k];
    if (!(hi >= lo)) return [];
    if (a.id === "date") {
      const [y0, y1] = [lo, hi].map((d) => Number(isoDay(d).slice(0, 4)));
      return Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).map((y) => ({ at: scale(k, Math.max(lo, day(`${y}-01-01`))), text: String(y) }));
    }
    const whole = [...new Set(value.flatMap((v) => (v[k] == null ? [] : [v[k]!])))].sort((x, y) => x - y);
    // Round steps: 1, 2, 5, 10, 20, 50 and so on.
    const rough = (hi - lo) / 6;
    const ten = 10 ** Math.floor(Math.log10(rough || 1));
    const step = [1, 2, 5, 10].map((k) => k * ten).find((k) => k >= rough) ?? 1;
    const some = whole.length <= 12 ? whole : a.tick ? Array.from({ length: 6 }, (_, i) => Math.round(lo + ((hi - lo) * i) / 5)) : [lo, ...Array.from({ length: 12 }, (_, i) => (Math.floor(lo / step) + 1 + i) * step).filter((v) => v <= hi && v - lo > step * 0.4)];
    return [...new Set(some)].map((v) => ({ at: scale(k, v), text: a.tick ? a.tick(c, v) : `${a.id === "finish" || a.id === "grid" ? "P" : a.id === "gained" && v > 0 ? "+" : ""}${Math.round(v * 10) / 10}` }));
  });
  return { points, threads, ticks, shown, of: list.length };
}

// -------------------------------------------------------------------------------------- city, dial, ridge, collider
export type Plot = { node: number; x: number; z: number; half: number; top: number };
export type Shapes = {
  /** The districts of the city, one per constructor. */
  city: Plot[];
  /** The rings of the dial: season, inner and outer radius. */
  dial: { node: number; year: number; r0: number; r1: number }[];
  /** The rows of the ridge, one per driver, and its width, depth and height per point. */
  ridge: { rows: { node: number; z: number }[]; years: { year: number; x: number }[]; width: number; depth: number; unit: number };
  /** The discs of the collider: season and place on the axis; how far a place at the flag is from it. */
  collider: { discs: { node: number; year: number; x: number }[]; radius: (place: number) => number };
};
export const GROUND = -0.92;

/** Turns of a square: 0 to 1 once around, corners on the quarters. */
const square = (u: number, half: number): [number, number] => {
  const v = ((u % 1) + 1) % 1;
  const [side, k] = [Math.floor(v * 4), (v * 4) % 1];
  const a = -half + 2 * half * k;
  return side === 0 ? [a, -half] : side === 1 ? [half, a] : side === 2 ? [-a, half] : [-half, -a];
};
/** Ten steps along a line fall on the corners of the square. */
const STEPS = [0, 0.09, 0.17, 0.25, 0.38, 0.5, 0.59, 0.67, 0.75, 0.88, 1];

export function layoutShapes(c: Core, l: Placed, noise: (n: number) => number): Shapes {
  const list = results(c).filter((r) => r.session === "race");
  const own5 = ["city", "dial", "ridge", "collider", "space"] as const;
  const put = placer(l.positions, own5);
  const teams = ofKind(c, "team");
  const pasts = ofKind(c, "past");
  const [lo, hi] = c.span;
  const point = (r: CoreResult) => l.first[r.ref[0]] + r.ref[1];
  const teamRank = ranks(c, "teamId");
  const driverRank = ranks(c, "driverId");

  // --- City: a district per constructor, the best scorer in the middle, a tower per driver who raced there ---------
  const ordered = [...teams].sort((a, b) => (teamRank.get(a) ?? 99) - (teamRank.get(b) ?? 99) || a - b);
  const side = Math.max(1, Math.ceil(Math.sqrt(teams.length)));
  const size = 3 / side;
  const lots = Array.from({ length: side * side }, (_, i) => [(i % side) - (side - 1) / 2, Math.floor(i / side) - (side - 1) / 2] as const).sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[0] - b[0] || a[1] - b[1]);
  const towers = new Map<string, { x: number; z: number; half: number; floors: number[]; races: Map<number, number>; points: number; last: number }>();
  for (const r of list) {
    const k = `${r.teamId} ${r.driverId}`;
    const t = towers.get(k) ?? towers.set(k, { x: 0, z: 0, half: 0, floors: [0], races: new Map(), points: 0, last: 0 }).get(k)!;
    t.points += r.points;
    t.last = r.day;
  }
  // Every race is a floor. The points it scored make it thicker; without any it is as thin as a slab.
  const slab = Math.max(1, ...[...towers.values()].map((t) => t.points)) / 170;
  for (const r of list) {
    const t = towers.get(`${r.teamId} ${r.driverId}`)!;
    t.races.set(r.raceId, t.floors.length - 1);
    t.floors.push(t.floors.at(-1)! + slab + r.points);
  }
  const tallest = Math.max(1, ...[...towers.values()].map((t) => t.floors.at(-1)!));
  const up = (v: number) => GROUND + (v / tallest) * 1.7;
  const city: Plot[] = ordered.map((node, i) => {
    const [x, z] = [lots[i][0] * size, lots[i][1] * size];
    const own = [...towers].filter(([k]) => k.startsWith(`${node} `)).map(([, t]) => t).sort((a, b) => b.points - a.points);
    const n = Math.max(2, Math.ceil(Math.sqrt(own.length)));
    const cell = (size * 0.8) / n;
    const spots = Array.from({ length: n * n }, (_, k) => [(k % n) - (n - 1) / 2, Math.floor(k / n) - (n - 1) / 2] as const).sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[1] - b[1] || a[0] - b[0]);
    own.forEach((t, k) => Object.assign(t, { x: x + spots[k][0] * cell, z: z + spots[k][1] * cell, half: Math.min(0.085, cell * 0.32) }));
    return { node, x, z, half: size * 0.45, top: Math.max(GROUND + 0.1, ...own.map((t) => up(t.floors.at(-1)!))) };
  });
  const plot = new Map(city.map((p) => [p.node, p]));
  const lastTower = new Map<number, string>();
  for (const [k, t] of towers) { const d = Number(k.split(" ")[1]); const was = lastTower.get(d); if (!was || towers.get(was)!.last < t.last) lastTower.set(d, k); }
  const around = (u: number, r: number, y: number): V3 => [Math.sin(TAU * u) * r, y, -Math.cos(TAU * u) * r];

  // --- Dial: one ring per season, all on the same clock ------------------------------------------------------------
  const seasons = ofKind(c, "season").filter((s) => list.some((r) => r.seasonId === s)).sort((a, b) => c.nodes[a].n.localeCompare(c.nodes[b].n));
  const [R0, R1] = [0.72, 1.95];
  const wide = (R1 - R0) / Math.max(1, seasons.length);
  const ringOf = new Map(seasons.map((s, i) => [s, i]));
  const years = seasons.map((s) => Number(c.nodes[s].n.match(/\d{4}/)?.[0] ?? 0));
  const perDay = <T,>(f: (d: number) => T) => { const m = new Map<number, T>(); return (d: number): T => { if (!m.has(d)) m.set(d, f(d)); return m.get(d)!; }; };
  const clock = perDay((d) => { const iso = isoDay(d); return (d - day(`${iso.slice(0, 4)}-01-01`)) / 366; });
  const ring = perDay((d) => { const y = Number(isoDay(d).slice(0, 4)); const i = years.indexOf(y); return i >= 0 ? i : y < (years[0] ?? y) ? 0 : Math.max(0, seasons.length - 1); });
  const dialAt = (s: number, u: number, q: number, y = 0): V3 => around(u, R0 + wide * (s + 0.1 + 0.74 * (1 - Math.min(1.06, q))), y);
  const rankOf = (r: CoreResult) => (r.finishPosition != null ? Math.min(1, (r.finishPosition - 1) / 21) : 1.05);

  // --- Ridge: a row per driver, a column per race weekend, as high as the points -----------------------------------
  const W = 3.3;
  const D = 2.3;
  const calendar = [...new Set(list.map((r) => r.raceId))];
  const column = new Map(calendar.map((n, i) => [n, ((i + 0.5) / Math.max(1, calendar.length) - 0.5) * W]));
  const raceDays = calendar.map((n) => list.find((r) => r.raceId === n)!.day);
  const across = (d: number) => {
    if (!calendar.length) return ((d - lo) / Math.max(1, hi - lo) - 0.5) * W;
    const i = raceDays.findIndex((x) => x >= d);
    if (i <= 0) return column.get(calendar[i < 0 ? calendar.length - 1 : 0])!;
    const u = (d - raceDays[i - 1]) / Math.max(1, raceDays[i] - raceDays[i - 1]);
    return column.get(calendar[i - 1])! + (column.get(calendar[i])! - column.get(calendar[i - 1])!) * u;
  };
  const rows = [...driverRank].filter(([n]) => list.some((r) => r.driverId === n)).map(([n]) => n);
  // The best stand at the back, so that the low hills in front hide nobody.
  const depth = (i: number) => -D / 2 + (D * (i + 0.5)) / Math.max(1, rows.length);
  const rowOf = new Map(rows.map((n, i) => [n, depth(i)]));
  const top = Math.max(1, ...list.map((r) => r.points));
  const unit = 0.9 / top;
  const floor = -0.42;
  const yard = (n: number) => D / 2 + 0.1 + 0.3 * ((teamRank.get(n) ?? teams.length) / Math.max(1, teams.length));

  // --- Collider: a disc per season on one axis, around it a coil of everything else, one turn per year -------------
  const gap = Math.min(1.5, 3 / Math.max(1, seasons.length));
  const disc = (s: number) => (s - (seasons.length - 1) / 2) * gap;
  const away = (q: number) => 0.09 + 0.98 * Math.min(1.06, q);
  const spin = (x: number, u: number, r: number): V3 => [x, Math.cos(TAU * u) * r, -Math.sin(TAU * u) * r];
  const hub = seasons.length ? Math.floor(years[0]) : 0;
  /** The coil runs on through the winter: from one disc to the next in a year. */
  const coil = (d: number, r: number, off = 0): V3 => { const y = Number(isoDay(d).slice(0, 4)); const u = clock(d); return spin(Math.max(-1, Math.min(seasons.length, y - hub + u - 0.5)) * gap + disc(0) + off, u, r); };
  const front = disc(Math.max(0, seasons.length - 1)) + Math.min(0.55, gap * 0.6);
  const behind = disc(0) - Math.min(0.55, gap * 0.6);

  // --- Things ------------------------------------------------------------------------------------------------------
  const kinds = new Map<string, number[]>();
  c.nodes.forEach((n, i) => (kinds.get(n.k) ?? kinds.set(n.k, []).get(n.k)!).push(i));
  if (!l.filled) c.nodes.forEach((n, i) => {
    if (n.k === "table") return;
    const mine = kinds.get(n.k)!;
    const u = (mine.indexOf(i) + 0.5) / mine.length;
    const home = plot.get(l.team[i]);
    const d = n.t ? day(n.t) : null;
    if (n.k === "past" || n.k === "former") {
      put("city", i, around(u, n.k === "past" ? 1.62 : 1.5, GROUND - 0.5));
      put("dial", i, around(n.k === "past" ? 0 : u, n.k === "past" ? 0.3 + 0.34 * u : 0.26, 0));
      put("ridge", i, [(u - 0.5) * W, floor - 0.34, D / 2 + 0.55]);
      put("collider", i, n.k === "past" ? spin(behind - 0.9 + 0.8 * u, 0.5, 0.5) : spin(behind - 0.06, u, 0.62));
      return;
    }
    const tower = n.k === "driver" ? towers.get(lastTower.get(i) ?? "") : undefined;
    const when = d == null ? u : Math.min(1, Math.max(0, (d - lo) / Math.max(1, hi - lo)));
    put("city", i, n.k === "team" ? [home!.x, home!.top + 0.12, home!.z]
      : tower ? [tower.x, up(tower.floors.at(-1)!) + 0.035, tower.z]
      : n.k === "race" ? around(when, 2.02, GROUND)
      : n.k === "season" ? around(when, 2.14, GROUND)
      : n.k === "circuit" ? around(u, 2.3, GROUND)
      : home ? (() => { const [a, b] = square(noise(i), home.half * (0.72 + 0.2 * noise(i + 3))); return [home.x + a, GROUND + 0.02, home.z + b]; })()
      : around(u, 2.42 + 0.14 * noise(i), GROUND));
    const s = d == null ? 0 : ring(d);
    put("dial", i, n.k === "season" ? around(0, R0 + wide * ((ringOf.get(i) ?? ring(day(`${n.n.match(/\d{4}/)?.[0] ?? "2024"}-06-01`))) + 0.5), 0.02)
      : n.k === "race" && d != null ? around(clock(d), R0 + wide * (s + 0.88), 0)
      : n.k === "circuit" ? around(u, 2.12, 0)
      : n.k === "team" ? around(u, 0.44, 0.16)
      : n.k === "design" && d != null ? around(clock(d), R0 + wide * (s + 0.94), -0.05)
      : around(noise(i), 0.12 + 0.24 * noise(i + 2), 0.16 + 0.1 * (noise(i + 5) - 0.5)));
    put("ridge", i, n.k === "driver" && rowOf.has(i) ? [-W / 2 - 0.05, floor, rowOf.get(i)!]
      : n.k === "race" && column.has(i) ? [column.get(i)!, floor, -D / 2 - 0.06]
      : n.k === "race" && d != null ? [across(d), floor, -D / 2 - 0.06]
      : n.k === "season" ? [across(day(`${n.n.match(/\d{4}/)?.[0] ?? "2024"}-01-01`)), floor, -D / 2 - 0.2]
      : n.k === "circuit" ? [(u - 0.5) * W, floor, -D / 2 - 0.34]
      : n.k === "team" ? [-W / 2 - 0.05, floor, yard(i)]
      : [W / 2 + 0.1 + 0.3 * noise(i), floor, l.team[i] >= 0 ? yard(l.team[i]) : (noise(i + 4) - 0.5) * D]);
  });

  if (!l.filled) c.nodes.forEach((n, i) => {
    if (n.k === "table" || n.k === "past" || n.k === "former") return;
    const mine = kinds.get(n.k)!;
    const u = (mine.indexOf(i) + 0.5) / mine.length;
    const d = n.t ? day(n.t) : null;
    put("collider", i, n.k === "season" ? spin(disc(ringOf.get(i) ?? ring(day(`${n.n.match(/\d{4}/)?.[0] ?? "2024"}-06-01`))), 0, 1.3)
      : n.k === "race" && d != null ? spin(disc(ring(d)), clock(d), 1.13)
      : n.k === "design" && d != null ? coil(d, 1.42)
      : n.k === "team" ? spin(front, u, 0.3)
      : n.k === "driver" ? spin(front, (driverRank.get(i) ?? mine.indexOf(i)) / Math.max(mine.length, driverRank.size), driverRank.has(i) ? 0.62 : 0.74)
      : n.k === "circuit" ? spin(front, u, 0.95)
      : spin(front + 0.1 * noise(i), noise(i + 2), 0.12 + 0.7 * noise(i + 4)));
  });

  const held = weekendOf(c);
  // --- Records -----------------------------------------------------------------------------------------------------
  if (!l.filled) c.sets.forEach((s, si) => {
    if (s.family === "archive") return;
    const link = (k: string) => s.links.indexOf(k as never);
    const [T, P, R, Y] = [link("team"), link("driver") >= 0 ? link("driver") : link("staff"), link("race"), link("past")];
    s.rows.forEach((r, ri) => {
      const i = l.first[si] + ri;
      const [n1, n2, n3] = [noise(i + 41), noise(i + 43), noise(i + 47)];
      const get = (k: number) => (k >= 0 && typeof r[k] === "number" && (r[k] as number) >= 0 ? (r[k] as number) : -1);
      const [who, race] = [get(P), get(R)];
      const team = get(T) >= 0 ? get(T) : l.team[i];
      if (s.family === "before") {
        // Under the city, inside the rings, before the first row: outside the career in every shape.
        const k = pasts.indexOf(get(Y));
        const u = k < 0 ? n1 : (k + n1) / Math.max(1, pasts.length);
        put("city", i, around(n2, 0.2 + 1.35 * Math.sqrt(n3), GROUND - 0.28 - 0.5 * u));
        put("dial", i, around(n2, k < 0 ? 0.24 + 0.03 * n3 : 0.3 + (0.34 * (k + 0.15 + 0.7 * n3)) / Math.max(1, pasts.length), 0));
        put("ridge", i, [(u - 0.5) * W, floor - 0.3 - 0.2 * n2, D / 2 + 0.45 + 0.3 * n3]);
        put("collider", i, spin(behind - 0.9 + 0.8 * u, n2, 0.12 + 0.34 * Math.sqrt(n3)));
        return;
      }
      const result = held(who, team, race);
      const own = result?.ref[0] === si && result.ref[1] === ri;
      const d = recordDay(c, s, r);
      const when = d == null ? null : Math.min(1, Math.max(0, (d - lo) / Math.max(1, hi - lo)));

      // City: on the floor of the weekend; what has no weekend lies in the streets of the constructor, by its date.
      const stay = result ? towers.get(`${result.teamId} ${result.driverId}`) : undefined;
      const lot = plot.get(team);
      if (stay && result) {
        const f = stay.races.get(race)!;
        const [a, b] = own ? [-stay.half, -stay.half] : square(n1, stay.half);
        put("city", i, [stay.x + a, up(stay.floors[f] + (own ? 0 : n2 * (stay.floors[f + 1] - stay.floors[f]))), stay.z + b]);
      } else if (lot) {
        const [a, b] = when == null ? [(n1 - 0.5) * 2 * lot.half * 0.86, (nowAt(-1, 1, s.family === "people" ? 0 : s.family === "money" ? 1 : 2, 0, n2)[1] - 0.5) * 2 * lot.half * 0.86] : square(when, lot.half * (0.93 + 0.07 * n2));
        put("city", i, [lot.x + a, GROUND + (when == null ? 0 : 0.012 * n3), lot.z + b]);
      } else put("city", i, around(when ?? n1, when == null ? 2.42 + 0.2 * n2 : 1.9 + 0.08 * n2, GROUND));

      // Dial: results by place, everything else on the edge of its ring; without a date in the hub.
      if (d == null) put("dial", i, ((v) => around(v[0], 0.05 + 0.32 * Math.sqrt(v[1]), 0.16 + 0.16 * (n3 - 0.5)))(nowAt(teams.indexOf(team), teams.length, s.family === "people" ? 0 : s.family === "money" ? 1 : 2, n1, n2)));
      else {
        const [at, u] = [ring(d), clock(d)];
        const layer = s.family === "people" ? 0.05 : s.family === "money" ? 0.1 : -0.05;
        put("dial", i, result ? dialAt(at, u + (own ? 0 : (n1 - 0.5) * 0.008), rankOf(result) + (own ? 0 : (n2 - 0.5) * 0.03), own ? 0 : (n3 - 0.5) * 0.02) : around(u, R0 + wide * (at + 0.92 + 0.05 * n2), layer * (0.4 + 0.6 * n3)));
      }

      // Collider: results on the disc of their season, the rest on the coil, undated in the rod.
      const wire = s.family === "people" ? 1.24 : s.family === "money" ? 1.32 : 1.4;
      put("collider", i, d == null ? spin(behind + (front - behind) * n1, ...((v): [number, number] => [v[0], 0.05 * Math.sqrt(v[1])])(nowAt(teams.indexOf(team), teams.length, s.family === "people" ? 0 : s.family === "money" ? 1 : 2, n2, n3)))
        : result ? spin(disc(ring(d)) + (own ? 0 : (n3 - 0.5) * 0.05), clock(d) + (own ? 0 : (n1 - 0.5) * 0.008), away(rankOf(result)) + (own ? 0 : (n2 - 0.5) * 0.03))
        : coil(d, wire + 0.03 * n2, (n3 - 0.5) * 0.03));

      // Ridge: the weekend fills the hill below its result.
      const z = rowOf.get(result?.driverId ?? who);
      if (result && z != null) put("ridge", i, [column.get(race)! + (own ? 0 : (n1 - 0.5) * (W / calendar.length) * 0.5), floor + result.points * unit * (own ? 1 : n2), z + (own ? 0 : (n3 - 0.5) * 0.012)]);
      else if (d != null) put("ridge", i, [across(d) + (n1 - 0.5) * 0.012, floor + 0.01 * n3, z ?? yard(team) + (n2 - 0.5) * 0.02]);
      else put("ridge", i, [W / 2 + 0.08 + 0.34 * n1, floor + 0.02 * n3, z ?? yard(team) + (n2 - 0.5) * 0.05]);
    });
  });
  // The archive stays the wide shell around these shapes too.
  if (!l.filled) c.sets.forEach((s, si) => {
    if (s.family !== "archive") return;
    for (const id of own5) {
      const [a, z] = [l.first[si] * 3, (l.first[si] + s.rows.length) * 3];
      l.positions[id].set(l.positions.reactor.subarray(a, z), a);
      for (const n of ofKind(c, "table")) put(id, n, [...l.positions.reactor.subarray(n * 3, n * 3 + 3)] as V3);
    }
  });

  // --- Lines -------------------------------------------------------------------------------------------------------
  const { from, to, part, driver, team } = l.threads;
  const count = l.filled ? 0 : l.threads.count;
  const byPoint = new Map(list.map((r) => [point(r), r]));
  let strand = 0;
  const draw = placer(l.threads.positions, own5);
  for (let i = 0; i < count; i++) {
    const u = part[i];
    const line = (id: (typeof own5)[number], p: V3) => draw(id, i, p);
    if (driver[i] < 0) {
      // The street around the district, as hot as the points of the constructor.
      const p = plot.get(team[i]);
      if (i % 2 === 0 && l.threads.time[i] < (l.threads.time[i - 1] ?? 0)) strand++;
      if (!p) continue;
      const [a, b] = square(l.threads.time[i], p.half * (0.94 + 0.03 * (strand % 3)));
      line("city", [p.x + a, GROUND, p.z + b]);
      line("dial", [0, 0, 0]);
      line("ridge", [across(lo + l.threads.time[i] * (hi - lo)), floor, yard(team[i])]);
      line("collider", coil(lo + l.threads.time[i] * (hi - lo), 1.2 + 0.26 * ((teamRank.get(team[i]) ?? 0) / Math.max(1, teams.length)) + 0.012 * (strand % 3)));
      continue;
    }
    const [a, b] = [byPoint.get(from[i]), byPoint.get(to[i])];
    if (!a || !b) continue;
    const [ta, tb] = [towers.get(`${a.teamId} ${a.driverId}`)!, towers.get(`${b.teamId} ${b.driverId}`)!];
    const e = u * u * (3 - 2 * u);
    const ya = up(ta.floors[ta.races.get(a.raceId)!]);
    const yb = up(tb.floors[tb.races.get(b.raceId)!]);
    if (ta === tb) {
      const [x, z] = square(STEPS[Math.round(u * 10)], ta.half);
      line("city", [ta.x + x, u > 0.99 ? yb : ya, ta.z + z]);
    } else line("city", [ta.x - ta.half + (tb.x - tb.half - ta.x + ta.half) * e, ya + (yb - ya) * u + Math.sin(Math.PI * u) * 0.35, ta.z - ta.half + (tb.z - tb.half - ta.z + ta.half) * e]);
    const [sa, sb] = [ring(a.day), ring(b.day)];
    const [qa, qb] = [rankOf(a), rankOf(b)];
    // Over a winter the line would cross the rings: it stops at the end of its own.
    line("dial", sa === sb ? dialAt(sa, clock(a.day) + (clock(b.day) - clock(a.day)) * u, qa + (qb - qa) * e) : dialAt(sa, clock(a.day), qa));
    // From one season to the next the line leaves its disc and goes on around the axis.
    const [ua, ub] = [clock(a.day), clock(b.day) + (sb - sa)];
    line("collider", spin(disc(sa) + (disc(sb) - disc(sa)) * e, ua + (ub - ua) * u, away(qa + (qb - qa) * e)));
    line("ridge", [column.get(a.raceId)! + (column.get(b.raceId)! - column.get(a.raceId)!) * u, floor + (a.points + (b.points - a.points) * e) * unit, rowOf.get(a.driverId)!]);
  }

  const starts = [...Map.groupBy(calendar, (n) => c.nodes[seasonOf(c, n)]?.n.match(/\d{4}/)?.[0] ?? "")].flatMap(([y, l2]) => (y ? [{ year: Number(y), x: column.get(l2[0])! - W / calendar.length / 2 }] : []));
  return { city, dial: seasons.map((node, i) => ({ node, year: years[i], r0: R0 + wide * i, r1: R0 + wide * (i + 1) })), ridge: { rows: rows.map((node) => ({ node, z: rowOf.get(node)! })), years: starts, width: W, depth: D, unit }, collider: { discs: seasons.map((node, i) => ({ node, year: years[i], x: disc(i) })), radius: (p) => away((p - 1) / 21) } };
}
export const RIDGE_FLOOR = -0.42;
