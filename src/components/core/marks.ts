import type { Core } from "@/lib/core/model";
import { isoDay } from "@/lib/core/model";
import { FAMILY_ORDER, orbit, type FormationId, type Layout } from "@/lib/core/layout";
import { onDark, onLight } from "@/lib/color";
import { axis, GROUND, PLAIN_AXES, RIDGE_FLOOR, SPACE_HALF, type Axes, type SpaceFrame } from "@/lib/core/shapes";
import { results } from "@/lib/core/facts";
import type { Line } from "@/lib/core/captions";
import type { Family } from "@/lib/core/types";
import { SERIES_COLORS } from "@/components/charts/palette";
import type { createRenderer } from "./gl";

/** Colours of the four families of records, for light and dark. The canvas cannot read CSS variables; the values equal --fam-* in core.css. */
export const FAMILY_COLOR: Record<"dark" | "light", Record<Family, string>> = {
  dark: { track: "#ff3d85", people: "#a378ff", money: "#ffae57", factory: "#e9dfe6", archive: "#6d7cff", before: "#6fb8a4" },
  light: { track: "#c2185b", people: "#6235c9", money: "#a65300", factory: "#3c3440", archive: "#3949c6", before: "#1c6f5b" },
};
/** The other side of a comparison; the values equal --color-second in globals.css. */
export const SECOND_COLOR = { dark: "#6fd0ff", light: "#0b5f8f" };
type Renderer = NonNullable<ReturnType<typeof createRenderer>>;
export type ColorBy = "family" | "team" | "finish" | "season";
export const COLOR_BY: { id: ColorBy; label: string; says: string }[] = [
  { id: "family", label: "By family", says: "Kinds of records" },
  { id: "team", label: "By constructor", says: "Colours of the constructors" },
  { id: "finish", label: "By result", says: "Place in the race to which a record belongs" },
  { id: "season", label: "By year", says: "Year of the record" },
];
/** Colours of a finishing place: win, podium, points, the rest, retired. */
export const PLACE_COLOR: Record<"dark" | "light", [string, string][]> = {
  dark: [["Win", "#ffc94d"], ["Podium", "#ff8a5c"], ["Points", "#ff3d85"], ["No points", "#7a5fd0"], ["Retired", "#5d5666"]],
  light: [["Win", "#a87600"], ["Podium", "#b5531f"], ["Points", "#c2185b"], ["No points", "#6235c9"], ["Retired", "#8d8593"]],
};
const placeOf = (r: { finishPosition: number | null; points: number }) => (r.finishPosition == null ? 4 : r.finishPosition === 1 ? 0 : r.finishPosition <= 3 ? 1 : r.points > 0 ? 2 : 3);
export const yearColor = (i: number) => SERIES_COLORS[i % SERIES_COLORS.length];
/** The years a career has dated records of, for the colours and their legend. */
export const yearsOf = (core: Core) => { const [a, z] = core.span.map((d) => Number(isoDay(d).slice(0, 4))); return Array.from({ length: z - a + 1 }, (_, i) => a + i); };

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];

export function paint(core: Core, l: Layout, by: ColorBy, light: boolean) {
  const color = new Float32Array(l.count * 3);
  const size = new Float32Array(l.count);
  const thread = new Float32Array(l.threads.count * 3);
  const fam = FAMILY_ORDER.map((f) => rgb(FAMILY_COLOR[light ? "light" : "dark"][f]));
  const team = new Map(core.nodes.flatMap((n, i) => (n.k === "team" ? [[i, rgb(light ? onLight(n.c) : onDark(n.c))] as const] : [])));
  // By result: a record of a weekend takes the place its driver reached there.
  const place = new Map<string, number>();
  if (by === "finish") for (const r of results(core)) if (r.session === "race") place.set(`${r.driverId} ${r.raceId}`, placeOf(r));
  const places = PLACE_COLOR[light ? "light" : "dark"].map(([, c]) => rgb(c));
  const years = yearsOf(core);
  const hues = years.map((_, i) => rgb((light ? onLight : onDark)(yearColor(i))));
  const yearAt = (t: number) => Math.max(0, years.indexOf(Number(isoDay(Math.min(core.span[1], core.span[0] + t * (core.span[1] - core.span[0]))).slice(0, 4))));
  const dim = (c: number[], k = 0.4) => c.map((x) => x * k);
  const own = (i: number): number[] => {
    const quiet = fam[4];
    if (by === "team") return team.get(l.team[i]) ?? dim(quiet, 0.35);
    if (by === "season") return i < l.nodeCount || l.time[i] < 0 ? dim(quiet, i < l.nodeCount ? 0.8 : 0.35) : hues[yearAt(l.time[i])];
    if (i < l.nodeCount) return dim(quiet, 0.8);
    const s = core.sets[l.set[i]];
    const [d, r] = [s.links.indexOf("driver"), s.links.indexOf("race")];
    const p = d >= 0 && r >= 0 && s.family !== "before" ? place.get(`${s.rows[l.row[i]][d]} ${s.rows[l.row[i]][r]}`) : undefined;
    return p == null ? dim(quiet, 0.3) : places[p];
  };
  for (let i = 0; i < l.count; i++) {
    const node = i < l.nodeCount;
    const h = l.heat[i];
    // A field of the save that Fusion reads takes the colour of the plasma.
    const read = !node && l.family[i] === 4 && h > 0.5;
    const base = by === "family" ? fam[read ? 0 : l.family[i]] : own(i);
    // A record glows by its value; the strongest burn towards white.
    const level = node ? 0.95 : l.family[i] >= 4 ? 0.45 + 0.5 * h : 0.2 + 0.75 * h;
    const white = node ? 0.35 : read ? 0.1 : Math.max(0, h - 0.8) * 1.6;
    for (let k = 0; k < 3; k++) color[i * 3 + k] = (base[k] + (1 - base[k]) * white) * level;
    if (node) {
      const kind = core.nodes[i].k;
      size[i] = kind === "team" ? 15 : kind === "season" ? 13 : kind === "driver" ? 9 : kind === "race" ? 8 : kind === "table" ? 3.2 : kind === "past" ? 10 : 5.5;
      if (kind === "table") for (let k = 0; k < 3; k++) color[i * 3 + k] *= 0.6;
    } else size[i] = l.family[i] >= 4 ? 4.2 + 2.6 * h : 2.5 + 3.4 * h;
  }
  const rowPlace = new Map<number, number>();
  if (by === "finish") for (const r of results(core)) rowPlace.set(l.first[r.ref[0]] + r.ref[1], placeOf(r));
  for (let i = 0; i < l.threads.count; i++) {
    const c = team.get(l.threads.team[i]) ?? fam[0];
    if (l.threads.driver[i] < 0) {
      // Field lines: from the violet of a cold line over plasma to nearly white.
      const h = l.threads.heat[i];
      const cold = by === "team" ? c : fam[1].map((x, k) => x + (fam[0][k] - x) * Math.min(1, h * 2.6));
      const white = Math.max(0, h - 0.6) * 1.2;
      thread.set(cold.map((x) => (x + (1 - x) * white) * (0.34 + 2.4 * h)), i * 3);
      continue;
    }
    const t = by === "team" ? c : by === "season" ? hues[yearAt(l.threads.time[i])] : by === "finish" ? places[rowPlace.get(l.threads.to[i]) ?? 3] : fam[0].map((x, k) => x * 0.75 + fam[1][k] * 0.25 * ((l.threads.driver[i] % 5) / 4) * 2);
    thread.set(t, i * 3);
  }
  return { color, size, thread };
}

/** The race a record belongs to, or -1. */
export const raceAt = (core: Core, l: Layout, i: number): number => { if (i < l.nodeCount) return -1; const s = core.sets[l.set[i]]; const k = s.links.indexOf("race"); return k < 0 ? -1 : (s.rows[l.row[i]][k] as number); };
/** Two groups of races in two colours, with everything recorded at them: the sides of a comparison. */
export function tint(core: Core, l: Layout, p: { color: Float32Array; thread: Float32Array }, sides: [ReadonlySet<number>, ReadonlySet<number>], light: boolean): { color: Float32Array; thread: Float32Array } {
  const out = p.color.slice();
  const thread = p.thread.slice();
  const tone = light ? "light" : "dark";
  const hues = [FAMILY_COLOR[tone].track, SECOND_COLOR[tone]].map(rgb);
  const put = (i: number, side: number, h: number) => { const white = Math.max(0, h - 0.8) * 1.2; for (let k = 0; k < 3; k++) out[i * 3 + k] = (hues[side][k] + (1 - hues[side][k]) * white) * (0.35 + 0.6 * h); };
  core.sets.forEach((s, si) => {
    const at = s.links.indexOf("race");
    if (at >= 0) s.rows.forEach((r, i) => { const side = sides.findIndex((x) => x.has(r[at] as number)); if (side >= 0) put(l.first[si] + i, side, l.heat[l.first[si] + i]); });
  });
  sides.forEach((x, side) => x.forEach((i) => put(i, side, 0.9)));
  for (let i = 0; i < l.threads.count; i++) {
    const side = l.threads.driver[i] < 0 ? -1 : sides.findIndex((x) => x.has(raceAt(core, l, l.threads.to[i])));
    if (side >= 0) thread.set(hues[side], i * 3);
  }
  return { color: out, thread };
}

/** Two rivals in two colours, drivers or constructors: their points, their results and their lines through the races. */
export function rivals(core: Core, l: Layout, p: { color: Float32Array; thread: Float32Array }, sides: [number, number], light: boolean, tones: readonly [string, string] = [FAMILY_COLOR[light ? "light" : "dark"].track, SECOND_COLOR[light ? "light" : "dark"]]): { color: Float32Array; thread: Float32Array } {
  const out = p.color.slice();
  const thread = p.thread.slice();
  const kind = core.nodes[sides[0]].k === "team" ? "team" : "driver";
  const hues = tones.map(rgb);
  const put = (i: number, side: number) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = hues[side][k]; };
  core.sets.forEach((s, si) => {
    const at = s.links.indexOf(kind);
    if (at >= 0) s.rows.forEach((r, i) => { const side = sides.indexOf(r[at] as number); if (side >= 0) put(l.first[si] + i, side); });
  });
  sides.forEach(put);
  for (let i = 0; i < l.threads.count; i++) { const side = sides.indexOf(l.threads[kind][i]); if (side < 0) continue;
    // What belongs to a constructor alone, such as its payments, steps back behind the races of its drivers.
    thread.set(l.threads.driver[i] < 0 ? hues[side].map((v) => (light ? 1 - (1 - v) * 0.1 : v * 0.07)) : hues[side], i * 3);
  }
  return { color: out, thread };
}

type P3 = [number, number, number];
export type Guide = {
  lines: P3[][];
  labels: { p: P3; text: string; /** Written stronger: the name of an axis. */ head?: boolean }[];
  /** A ball stands in the middle, which hides the names behind it. */
  ball?: boolean;
  /** Names of the rows of the wall, written to the left of it. */
  rows?: { p: P3; text: string }[];
  /** The seasons before the career, drawn only while they are shown. */
  old?: { lines: P3[][]; labels: { p: P3; text: string; head?: boolean }[] };
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const square = (x: number, z: number, h: number, y: number): P3[] => [[x - h, y, z - h], [x + h, y, z - h], [x + h, y, z + h], [x - h, y, z + h], [x - h, y, z - h]];
const short = (core: Core, node: number) => { const n = core.nodes[node].k === "driver" ? (core.nodes[node].a?.[0] ?? core.nodes[node].n) : core.nodes[node].n; return n.length > 15 ? `${n.slice(0, 14).trimEnd()}…` : n; };
/** What a circuit is called for short: the place, without the words that all of them share. */
const circuitName = (core: Core, node: number) => { const n = core.nodes[node].n.replace(/\b(International|Autodromo|Autódromo|Internazionale|Internacional|Nazionale|Circuit|Circuito|Street|Racing|Course|Track|Grand Prix|de la|del|de|the|of|du)\b/gi, " ").replace(/\s+/g, " ").trim() || core.nodes[node].n; return n.length > 16 ? `${n.slice(0, 15).trimEnd()}…` : n; };
/** The box of the space with the values of its three axes. */
export function spaceGuide(core: Core, f: SpaceFrame, axes: Axes): Guide {
  const h = SPACE_HALF;
  const edge = (a: P3, b: P3) => [a, b];
  const lines = [
    square(0, 0, h, -h),
    edge([-h, -h, -h], [-h, h, -h]), edge([-h, h, -h], [h, h, -h]), edge([h, -h, -h], [h, h, -h]), edge([-h, h, -h], [-h, h, h]), edge([-h, -h, h], [-h, h, h]),
    ...f.ticks[0].map(({ at }) => edge([at, -h, -h], [at, -h, h])),
    ...f.ticks[2].map(({ at }) => edge([-h, -h, at], [h, -h, at])),
    ...f.ticks[1].map(({ at }) => edge([-h, at, -h], [h, at, -h])),
  ];
  const labels: Guide["labels"] = [
    ...f.ticks[0].map(({ at, text }) => ({ p: [at, -h - 0.04, h + 0.1] as P3, text })),
    ...f.ticks[1].map(({ at, text }) => ({ p: [-h - 0.08, at, h + 0.04] as P3, text })),
    ...f.ticks[2].map(({ at, text }) => ({ p: [h + 0.14, -h - 0.04, at] as P3, text })),
    { p: [0, -h - 0.16, h + 0.24], text: axis(axes[0]).label, head: true },
    { p: [-h - 0.1, h + 0.1, h + 0.04], text: axis(axes[1]).label, head: true },
    { p: [h + 0.36, -h - 0.12, 0], text: axis(axes[2]).label, head: true },
  ];
  return { lines, labels };
}
/** Each guide is worked out when its shape is first shown, and kept. */
function kept(g: Record<FormationId, Guide>): Record<FormationId, Guide> {
  for (const [id, d] of Object.entries(Object.getOwnPropertyDescriptors(g))) if (d.get) Object.defineProperty(g, id, { configurable: true, enumerable: true, get() { const value = d.get!.call(g) as Guide; Object.defineProperty(g, id, { enumerable: true, value }); return value; } });
  return g;
}
/** What the shape is read against: years around the ring, places up the funnel, years down the helix. */
export function guides(core: Core, layout: Layout): Record<FormationId, Guide> {
  const [lo, hi] = core.span;
  const first = Number(isoDay(lo).slice(0, 4));
  const last = Number(isoDay(hi).slice(0, 4));
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i).map((y) => ({ y, t: Math.max(0, (Date.UTC(y, 0, 1) / 86_400_000 - lo) / (hi - lo)) })).filter((x, i, a) => i === a.length - 1 || a[i + 1].t > 0.01);
  const TAU = Math.PI * 2;
  const circle = (r: number, y: number, from = 0, to = 1): [number, number, number][] => Array.from({ length: 73 }, (_, i) => { const a = TAU * (from + ((to - from) * i) / 72); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const turn = (t: number) => TAU * (0.02 + 0.96 * t);
  const row = (place: number) => ((place - 1) / 21) ** 0.85;
  const pasts = core.nodes.flatMap((n, i) => (n.k === "past" ? [i] : []));
  const old = (id: FormationId, lines: P3[][] = []): Guide["old"] => (pasts.length ? { lines, labels: pasts.map((i) => ({ p: [...layout.positions[id].subarray(i * 3, i * 3 + 3)] as P3, text: core.nodes[i].a![0] })) } : undefined);
  const arc = (r: number): P3[] => Array.from({ length: 97 }, (_, i) => orbit(TAU * (0.02 + (0.96 * i) / 96), r));
  return withOld(kept({
    reactor: {
      lines: [circle(1.92, 0, 0.02, 0.98), ...years.map(({ t }): [number, number, number][] => [[Math.cos(turn(t)) * 1.84, 0, Math.sin(turn(t)) * 1.84], [Math.cos(turn(t)) * 2.0, 0, Math.sin(turn(t)) * 2.0]])],
      labels: years.map(({ y, t }) => ({ p: [Math.cos(turn(t)) * 2.1, 0, Math.sin(turn(t)) * 2.1], text: String(y) })),
    },
    vortex: {
      lines: [circle(1.42, -1.12), ...[10, 22].map((p) => circle(0.03 + 1.05 * row(p) ** 1.7, -1.05 + 2.15 * row(p)))],
      labels: [...[1, 3, 10, 20].map((p) => ({ p: [0.1 + 1.12 * row(p) ** 1.7, -1.05 + 2.15 * row(p), 0] as [number, number, number], text: `P${p}` })), ...years.map(({ y, t }) => ({ p: [Math.cos(TAU * t) * 1.56, -1.12, Math.sin(TAU * t) * 1.56] as [number, number, number], text: String(y) }))],
    },
    cortex: { lines: [], labels: [] },
    helix: { lines: [[[0, 1.25, 0], [0, -1.25, 0]]], labels: years.map(({ y, t }) => ({ p: [0, 1.25 - 2.5 * t, 0], text: String(y) })) },
    globe: { lines: [], labels: [], ball: true },
    wall: {
      lines: layout.wall.years.map(({ x }): P3[] => [[x, layout.wall.height + 0.1, 0], [x, Math.min(...layout.wall.rows.map((r) => r.y), 0) - 0.05, 0]]),
      labels: layout.wall.years.map(({ x, year }) => ({ p: [x + 0.12, layout.wall.height + 0.13, 0], text: String(year) })),
      rows: layout.wall.rows.map(({ node, y }) => ({ p: [-layout.wall.width / 2 - 0.09, y, 0], text: short(core, node) })),
    },
    get city(): Guide { return { lines: layout.shapes.city.map((p) => square(p.x, p.z, p.half, GROUND)).concat([circle(2.02, GROUND)]), labels: years.map(({ y, t }) => ({ p: [Math.sin(TAU * t) * 2.14, GROUND, -Math.cos(TAU * t) * 2.14], text: String(y) })) }; },
    get dial(): Guide { return {
      lines: [
        ...layout.shapes.dial.map((r) => circle(r.r0 + (r.r1 - r.r0) * 0.97, 0)),
        ...MONTHS.map((_, m): P3[] => [[Math.sin((TAU * m) / 12) * 0.72, 0, -Math.cos((TAU * m) / 12) * 0.72], [Math.sin((TAU * m) / 12) * 2.0, 0, -Math.cos((TAU * m) / 12) * 2.0]]),
      ],
      labels: [...MONTHS.map((text, m) => ({ p: [Math.sin((TAU * (m + 0.5)) / 12) * 2.13, 0, -Math.cos((TAU * (m + 0.5)) / 12) * 2.13] as P3, text })), ...layout.shapes.dial.map((r) => ({ p: [0, 0.01, -(r.r0 + r.r1) / 2] as P3, text: String(r.year), head: true }))],
    }; },
    get ridge(): Guide {
      const { rows, years: from, width: w, depth: d, unit } = layout.shapes.ridge;
      const [x0, x1, z0, z1] = [-w / 2, w / 2, -d / 2, d / 2];
      return {
        lines: [[[x0, RIDGE_FLOOR, z0], [x1, RIDGE_FLOOR, z0], [x1, RIDGE_FLOOR, z1], [x0, RIDGE_FLOOR, z1], [x0, RIDGE_FLOOR, z0]], ...from.map(({ x }): P3[] => [[x, RIDGE_FLOOR, z0], [x, RIDGE_FLOOR, z1]]), ...[10, 25].map((p): P3[] => [[x0, RIDGE_FLOOR + p * unit, z0], [x1, RIDGE_FLOOR + p * unit, z0]]), [[x1, RIDGE_FLOOR, z0], [x1, RIDGE_FLOOR + 25 * unit, z0]]],
        labels: [...from.map(({ x, year }) => ({ p: [x + 0.1, RIDGE_FLOOR, z1 + 0.06] as P3, text: String(year) })), ...[10, 25].map((p) => ({ p: [x1 + 0.12, RIDGE_FLOOR + p * unit, z0] as P3, text: `${p} pts` }))],
        rows: rows.map(({ node, z }) => ({ p: [x0 - 0.06, RIDGE_FLOOR, z] as P3, text: short(core, node) })),
      };
    },
    get collider(): Guide {
      const { discs, radius } = layout.shapes.collider;
      const hoop = (x: number, r: number): P3[] => Array.from({ length: 73 }, (_, i) => [x, Math.cos((TAU * i) / 72) * r, Math.sin((TAU * i) / 72) * r]);
      const x = discs.at(-1)?.x ?? 0;
      return {
        lines: [...discs.flatMap((d) => [hoop(d.x, 1.13), ...(discs.length < 5 ? [hoop(d.x, radius(10))] : [])]), ...(discs.length > 1 ? [[[discs[0].x, 0, 0], [x, 0, 0]] as P3[]] : [])],
        labels: [
          ...discs.map((d) => ({ p: [d.x, 1.42, 0] as P3, text: String(d.year), head: true })),
          ...[10, 20].map((p) => ({ p: [x, -radius(p), 0] as P3, text: `P${p}` })),
          ...[3, 6, 9].map((m) => ({ p: [x, Math.cos((TAU * m) / 12) * 1.2, -Math.sin((TAU * m) / 12) * 1.2] as P3, text: MONTHS[m] })),
        ],
      };
    },
    get space(): Guide { return spaceGuide(core, layout.space, PLAIN_AXES); },
    get crown(): Guide {
      const { floor, most, at } = layout.forms.crown;
      const step = [500, 200, 100, 50, 25, 10].find((s) => most / s >= 2.4) ?? 5;
      const heights = Array.from({ length: Math.floor(most / step) }, (_, i) => (i + 1) * step);
      return {
        lines: [Array.from({ length: 97 }, (_, i) => at(i / 96, 0)), ...heights.map((h) => Array.from({ length: 97 }, (_, i) => at(i / 96, h))), ...years.map(({ t }): P3[] => [at(t, 0), [at(t, 0)[0] * 1.1, floor, at(t, 0)[2] * 1.1]])],
        labels: [...years.map(({ y, t }) => ({ p: [at(t, 0)[0] * 1.2, floor, at(t, 0)[2] * 1.2] as P3, text: String(y), head: true })), ...heights.map((h) => ({ p: at(1.02, h), text: `${h} pts` }))],
      };
    },
    get tree(): Guide { return {
      lines: [circle(1.3, layout.forms.tree.ground), [[0, layout.forms.tree.ground, 0], [0, layout.forms.tree.top, 0]]],
      labels: [...layout.forms.tree.seasons.map(({ y, year }) => ({ p: [0.13, y + 0.02, 0] as P3, text: String(year), head: true }))],
    }; },
    get orbits(): Guide { return {
      lines: [circle(layout.forms.orbits.rim, 0, 0.02, 0.98), ...years.map(({ t }): P3[] => [[Math.cos(turn(t)) * (layout.forms.orbits.rim - 0.06), 0, Math.sin(turn(t)) * (layout.forms.orbits.rim - 0.06)], [Math.cos(turn(t)) * (layout.forms.orbits.rim + 0.08), 0, Math.sin(turn(t)) * (layout.forms.orbits.rim + 0.08)]])],
      labels: [...years.map(({ y, t }) => ({ p: [Math.cos(turn(t)) * (layout.forms.orbits.rim + 0.17), 0, Math.sin(turn(t)) * (layout.forms.orbits.rim + 0.17)] as P3, text: String(y) }))],
    }; },
    get hourglass(): Guide {
      const { half, radius } = layout.forms.hourglass;
      return {
        lines: [half, -half].flatMap((y) => [1, 10, 22].map((p) => circle(radius(p), y))).concat([circle(0.95, 0, 0.02, 0.98)]),
        labels: [
          { p: [0, half + 0.16, 0] as P3, text: "Grid", head: true }, { p: [0, -half - 0.16, 0] as P3, text: "Flag", head: true },
          ...[half, -half].flatMap((y) => [10, 20].map((p) => ({ p: [radius(p), y, 0] as P3, text: `P${p}` }))),
          ...years.map(({ y, t }) => ({ p: [Math.cos(turn(t)) * 1.08, 0, Math.sin(turn(t)) * 1.08] as P3, text: String(y) })),
        ],
      };
    },
    get tracks(): Guide { return { lines: layout.forms.tracks.spots.map((s) => s.line), labels: layout.forms.tracks.spots.map((s) => ({ p: [s.x, s.y, s.z + s.size * 0.62] as P3, text: circuitName(core, s.node) })) }; },
    get galaxy(): Guide { return layout.figures.galaxy; },
    get tunnel(): Guide { return layout.figures.tunnel; },
    get bloom(): Guide { return layout.figures.bloom; },
    get aurora(): Guide { return layout.figures.aurora; },
    get nova(): Guide { return layout.figures.nova; },
    get knot(): Guide { return layout.figures.knot; },
    get fountain(): Guide { return layout.figures.fountain; },
    get pyramid(): Guide { return layout.logic.pyramid; },
    get ladder(): Guide { return layout.logic.ladder; },
    get web(): Guide { return layout.logic.web; },
    get sun(): Guide { return layout.logic.sun; },
    get funnel(): Guide { return layout.logic.funnel; },
    get balance(): Guide { return layout.logic.balance; },
    get lattice(): Guide { return layout.logic.lattice; },
    get pulse(): Guide { return layout.logic.pulse; },
    get shell(): Guide { return layout.halls.shell; },
    get wings(): Guide { return layout.halls.wings; },
    get colosseum(): Guide { return layout.halls.colosseum; },
    get eight(): Guide { return layout.halls.eight; },
    get medusa(): Guide { return layout.halls.medusa; },
    get rosette(): Guide { return layout.halls.rosette; },
    get hive(): Guide { return layout.halls.hive; },
    get cascade(): Guide { return layout.halls.cascade; },
    get abacus(): Guide { return layout.ways.abacus; },
    get sheets(): Guide { return layout.ways.sheets; },
    get comets(): Guide { return layout.ways.comets; },
    get river(): Guide { return layout.ways.river; },
    get ropes(): Guide { return layout.ways.ropes; },
    get arch(): Guide { return layout.ways.arch; },
    get fan(): Guide { return layout.ways.fan; },
    get harp(): Guide { return layout.ways.harp; },
    get tide(): Guide { return layout.ways.tide; },
    get atom(): Guide { return layout.ways.atom; },
    archive: { lines: [circle(1.3, 0)], labels: [] },
  }));

  function withOld(g: Record<FormationId, Guide>): Record<FormationId, Guide> {
    for (const id of ["reactor", "vortex", "helix", "wall"] as const) g[id].old = old(id, id === "reactor" ? [arc(1.98), arc(2.18)] : []);
    return g;
  }
}

export type Marked = { /** Things that are written at a record of what is told instead of at their own place (`lib/core/stands.ts`). */ stands?: ReadonlyMap<number, number>; selected: number; hovered: number; lit: number[]; labels: number[]; /** Names only, when nothing is chosen. */ brief: boolean; /** The time before the career is shown. */ old: boolean; links: number[]; /** Areas of the window that panels cover: no label goes there. */ covered: [number, number, number, number][]; /** How close the camera is, 0 to 3; from 1 on one thing is in focus, and only it, some names and the values of its nearest records are written. */ level: number; focus: number; names: number[]; values: number[]; /** Since when the pointer is on what it is on. */ hoveredAt: number; /** Colours of their own for a few names: the two sides of a duel. */ tones?: ReadonlyMap<number, string>; /** When the chosen thing was chosen, for the frame that closes in on it. */ since: number; /** A line that runs from a place on the window, the search, to the thing it means. */ beam: { x: number; y: number; /** Runs across first, not up. */ flat: boolean; /** From a name that is only pointed at. */ quiet?: boolean; to: number; since: number } | null };
export const UNMARKED: Marked = { selected: -1, hovered: -1, lit: [], labels: [], brief: true, old: false, links: [], covered: [], level: 0, focus: -1, names: [], values: [], hoveredAt: 0, since: 0, beam: null };
/** What was written in the frame before: labels keep their place and come and go softly. */
export type Memory = { shown: Map<number, { a: number; draw: () => void }>; place: Map<number, number>; at: number; live: boolean };
/** What is written beside a point: its name and a line, the fewest characters, a card. */
export type Words = { tag: (i: number) => [string, string?]; /** Who or where, and the value, while a thing (-1: none) is in focus. */ beside: (i: number, focus: number) => [string, string]; lines: (i: number) => Line[]; /** The last races of a driver or constructor, 0 to 1 each; null for a retirement. */ last?: (i: number) => (number | null)[] | null };

/** Labels, leader lines and guides on the plain canvas above the Core. True while something is still coming or going. */
const hues = new WeakMap<Core, Map<number, string | undefined>[]>();
/** The colour of the car a thing belongs to, readable on the ground of the look. */
function hueOf(core: Core, l: Layout, i: number, light = false): string | undefined {
  const own = hues.get(core) ?? hues.set(core, [new Map(), new Map()]).get(core)!;
  const known = own[Number(light)];
  if (!known.has(i)) { const c = core.nodes[l.team[i]]?.c; known.set(i, c ? (light ? onLight : onDark)(c) : undefined); }
  return known.get(i);
}

export function drawMarks(ctx: CanvasRenderingContext2D, r: Renderer, core: Core, l: Layout, g: Guide, m: Marked, ink: { fg: string; mute: string; line: string; plate: string; plateInk: string; box: string; light?: boolean }, words: Words, font: string, at = performance.now(), memory?: Memory): boolean {
  const { width, height } = r.size();
  const dpr = ctx.canvas.width / width;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const quiet = r.morphing();
  const stand = (i: number) => m.stands?.get(i) ?? i;
  ctx.lineWidth = 1;
  if (!quiet) {
    ctx.strokeStyle = ink.line;
    for (const line of m.old && g.old ? [...g.lines, ...g.old.lines] : g.lines) {
      ctx.beginPath();
      let pen = false;
      for (const p of line) {
        const s = r.projectAt(...p);
        if (!s) pen = false;
        else if (pen) ctx.lineTo(s[0], s[1]);
        else {
          ctx.moveTo(s[0], s[1]);
          pen = true;
        }
      }
      ctx.stroke();
    }
    ctx.font = `11px ${font}`;
    ctx.textBaseline = "middle";
    // Beside two rivals the names of the other rows would be read as theirs.
    if (g.rows && !m.tones) {
      ctx.textAlign = "right";
      ctx.fillStyle = ink.mute;
      let last = -Infinity;
      for (const x of g.rows) {
        const s = r.projectAt(...x.p);
        if (!s || Math.abs(s[1] - last) < 11 || s[0] - ctx.measureText(x.text).width < 2 || m.covered.some((c) => s[0] > c[0] && s[0] - 60 < c[0] + c[2] && s[1] > c[1] && s[1] < c[1] + c[3])) continue;
        last = s[1];
        ctx.fillText(x.text, s[0], s[1]);
      }
    }
    ctx.textAlign = "center";
    ctx.fillStyle = ink.mute;
    const put: [number, number, number, number][] = [];
    // The names of the axes first; a value that would touch one that is written already is left out.
    for (const x of [...g.labels.filter((y) => y.head), ...g.labels.filter((y) => !y.head), ...(m.old && g.old ? (g.old.labels as Guide["labels"]) : [])]) {
      const s = r.projectAt(...x.p);
      ctx.font = `${x.head ? "600 " : ""}11px ${font}`;
      ctx.fillStyle = x.head ? ink.fg : ink.mute;
      const half = ctx.measureText(x.text).width / 2 + 3;
      // A label that a panel or the edge would cut is left out.
      if (s && s[0] > half && s[0] < width - half && !m.covered.some((c) => s[0] + half > c[0] && s[0] - half < c[0] + c[2] && s[1] + 8 > c[1] && s[1] - 8 < c[1] + c[3])) {
        if (put.some((b) => s[0] + half > b[0] && s[0] - half < b[0] + b[2] && s[1] + 6 > b[1] && s[1] - 6 < b[1] + b[3])) continue;
        put.push([s[0] - half, s[1] - 6, half * 2, 12]);
        ctx.fillText(x.text, s[0], s[1]);
      }
    }
  }
  ctx.textAlign = "left";
  // Ties of the chosen thing, as straight lines to what it touches.
  if (m.selected >= 0) {
    const a = r.project(m.selected);
    if (a) {
      for (const n of m.links) {
        const s = r.project(n);
        if (!s) continue;
        const f = ctx.createLinearGradient(a[0], a[1], s[0], s[1]);
        f.addColorStop(0, ink.plate);
        f.addColorStop(1, "transparent");
        ctx.strokeStyle = f;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(s[0], s[1]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // A bracket that closes in on the chosen point, with a cross that has found it.
      const far = Math.exp(-Math.max(0, at - m.since) / 130);
      ctx.strokeStyle = ink.fg;
      ctx.lineWidth = 1.5;
      const d = 13 + 90 * far;
      if (far > 0.02) {
        ctx.globalAlpha = Math.min(0.5, far * 1.5);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, a[1]); ctx.lineTo(a[0] - d, a[1]); ctx.moveTo(a[0] + d, a[1]); ctx.lineTo(width, a[1]);
        ctx.moveTo(a[0], 0); ctx.lineTo(a[0], a[1] - d); ctx.moveTo(a[0], a[1] + d); ctx.lineTo(a[0], height);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.5;
      }
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(a[0] + x * d, a[1] + y * (d - 6));
        ctx.lineTo(a[0] + x * d, a[1] + y * d);
        ctx.lineTo(a[0] + x * (d - 6), a[1] + y * d);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
    }
  }
  if (m.beam) {
    // From the search to what it means: the line is drawn towards the thing, then dots keep running along it.
    const s = r.project(stand(m.beam.to));
    if (s) {
      const [x0, y0] = [m.beam.x, m.beam.y];
      const age = Math.max(0, at - m.beam.since) / 1000;
      const u = 1 - Math.exp(-age * 7);
      // Laid like a track on a circuit board: up, across with cut corners, up.
      const [side, up] = [s[0] < x0 ? -1 : 1, s[1] < y0 ? -1 : 1];
      const knee = y0 + up * Math.min(38, Math.abs(s[1] - y0) / 2);
      const cut = Math.min(14, Math.abs(s[0] - x0) / 2, Math.abs(knee - y0));
      const turn = Math.min(14, Math.abs(s[0] - x0), Math.abs(s[1] - y0));
      const path: [number, number][] = m.beam.flat
        ? [[x0, y0], [s[0] - side * turn, y0], [s[0], y0 + up * turn], [s[0], s[1] - up * 9]]
        : [[x0, y0], [x0, knee - up * cut], [x0 + side * cut, knee], [s[0] - side * cut, knee], [s[0], knee + up * cut], [s[0], s[1] - up * 9]];
      const lengths = path.slice(1).map((p, k) => Math.hypot(p[0] - path[k][0], p[1] - path[k][1]));
      const whole = lengths.reduce((a, x) => a + x, 0);
      const along = (d: number): [number, number] => {
        let k = 0;
        while (k < lengths.length - 1 && d > lengths[k]) d -= lengths[k++];
        const t = lengths[k] ? Math.min(1, d / lengths[k]) : 1;
        return [path[k][0] + (path[k + 1][0] - path[k][0]) * t, path[k][1] + (path[k + 1][1] - path[k][1]) * t];
      };
      ctx.strokeStyle = ink.plate;
      ctx.globalAlpha = m.beam.quiet ? 0.5 : 0.75;
      ctx.setLineDash([whole * u, whole]);
      ctx.beginPath();
      path.forEach((p, k) => (k ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = ink.fg;
      for (let k = 0; k < (m.beam.quiet ? 2 : 4); k++) {
        const p = along(((age * 0.55 + k / 4) % 1) * whole);
        if (((age * 0.55 + k / 4) % 1) < u) ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3);
      }
      ctx.strokeStyle = ink.fg;
      ctx.beginPath();
      ctx.arc(s[0], s[1], 9 + 34 * (1 - u) + 1.5 * Math.sin(age * 6), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const taken: [number, number, number, number][] = [...m.covered];
  const room = 18 + taken.length;
  const free = (b: [number, number, number, number]) => b[0] > 4 && b[1] > 4 && b[0] + b[2] < width - 4 && b[1] + b[3] < height - 4 && !taken.some((t) => b[0] < t[0] + t[2] + 4 && b[0] + b[2] + 4 > t[0] && b[1] < t[1] + t[3] + 3 && b[1] + b[3] + 3 > t[1]);
  /** The first free place around a point. A label that has a place keeps it for as long as it is free, so that it does not jump from side to side. */
  const spot = (i: number, places: [number, number][], s: [number, number, number], w: number, h: number) => {
    const had = memory?.place.get(i);
    const order = had != null && had < places.length ? [had, ...places.keys()] : [...places.keys()];
    for (const k of order) {
      const b: [number, number, number, number] = [Math.round(s[0] + places[k][0]), Math.round(s[1] + places[k][1]), w, h];
      if (!free(b)) continue;
      memory?.place.set(i, k);
      taken.push(b);
      return { b, dx: places[k][0], dy: places[k][1] };
    }
    return null;
  };
  /** How far a label has come in: 0 to 1. */
  let shown = 1;
  const dim = (x: number) => { ctx.globalAlpha = x * shown; };
  const tag = (i: number, strong: boolean, brief = false, mark = false) => {
    const s = r.project(stand(i));
    if (!s || s[0] < 0 || s[1] < 0 || s[0] > width || s[1] > height) return;
    // On the globe a name on the far side would seem to belong to the near one.
    if (g.ball && !strong && s[2] > (r.projectAt(0, 0, 0)?.[2] ?? 0) + 0.1) return;
    const [name, more] = words.tag(i);
    const sub = brief ? undefined : more;
    ctx.font = `600 11px ${font}`;
    const w1 = ctx.measureText(name).width;
    ctx.font = `11px ${font}`;
    const last = strong && !brief ? (words.last?.(i) ?? null) : null;
    const w = Math.max(w1, sub ? ctx.measureText(sub).width : 0, last ? last.length * 6 : 0) + 14;
    const h = (sub ? 33 : 19) + (last ? 21 : 0);
    const at = spot(i, [[26, -22], [-26 - w, -22], [26, 14], [-26 - w, 14], [40, -46], [-40 - w, 38], [-w / 2, -52], [-w / 2, 34]], s, w, h);
    if (!at) return;
    const { b, dx, dy } = at;
    const hue = strong || mark ? undefined : hueOf(core, l, i, ink.light);
    ctx.strokeStyle = strong || mark ? ink.fg : (hue ?? ink.mute);
    ctx.beginPath();
    ctx.moveTo(s[0], s[1]);
    ctx.lineTo(dx >= 0 ? b[0] : dx < -w ? b[0] + w : b[0] + w / 2, dy < 0 ? b[1] + h - 0.5 : b[1] + 0.5);
    dim(strong || mark ? 0.9 : 0.55);
    ctx.stroke();
    // A name in passing is written on smoked glass with the colour of its car at the edge; what is meant has a frame.
    dim(strong || mark ? 1 : 0.62);
    ctx.fillStyle = strong ? ink.plate : ink.box;
    ctx.fillRect(...b);
    dim(1);
    if (mark) {
      ctx.strokeStyle = ink.mute;
      ctx.strokeRect(b[0] + 0.5, b[1] + 0.5, w - 1, h - 1);
    } else if (!strong) {
      ctx.fillStyle = hue ?? ink.mute;
      ctx.fillRect(dx < 0 && dx <= -w ? b[0] + w - 2 : b[0], b[1], 2, h);
    }
    const tone = m.tones?.get(i);
    if (tone && !strong) {
      ctx.fillStyle = tone;
      ctx.fillRect(b[0], b[1], 3, h);
      ctx.strokeStyle = tone;
      ctx.beginPath();
      ctx.arc(s[0], s[1], 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (mark) {
      // The thing in focus: a bar in the accent on its label, and a ring around its point.
      ctx.fillStyle = ink.plate;
      ctx.fillRect(b[0], b[1], 2, h);
      ctx.strokeStyle = ink.plate;
      ctx.beginPath();
      ctx.arc(s[0], s[1], 13, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = strong ? ink.plateInk : ink.fg;
    ctx.font = `600 11px ${font}`;
    ctx.fillText(name, b[0] + 7, b[1] + 10);
    if (sub) {
      ctx.fillStyle = strong ? ink.plateInk : ink.mute;
      ctx.font = `11px ${font}`;
      ctx.fillText(sub, b[0] + 7, b[1] + 23);
    }
    // The last races as bars: the higher, the better; a gap with a dot is a race that was not finished.
    last?.forEach((v, k) => {
      const [x, y] = [b[0] + 7 + k * 6, b[1] + h - 5];
      ctx.fillStyle = ink.plateInk;
      dim(v == null ? 0.6 : 0.45 + 0.55 * v);
      if (v == null) ctx.fillRect(x + 1, y - 2, 2, 2);
      else ctx.fillRect(x, y - 1 - 14 * v, 4, 1 + 14 * v);
    });
    ctx.globalAlpha = 1;
  };
  /** A card with the fields of a point: for the one under the pointer, once the pointer rests on it. */
  const card = (i: number) => {
    const s = r.project(i);
    if (!s) return false;
    const lines = words.lines(i);
    const [name] = words.tag(i);
    ctx.font = `600 11px ${font}`;
    // A long name takes two lines at its comma: "Lando Norris" over "2026 Spanish Grand Prix".
    const comma = name.indexOf(", ");
    const heads = comma > 0 && ctx.measureText(name).width > 170 ? [name.slice(0, comma), name.slice(comma + 2)] : [name];
    const head = Math.max(...heads.map((x) => ctx.measureText(x).width));
    const under = (heads.length - 1) * 14;
    ctx.font = `11px ${font}`;
    const w = Math.min(280, Math.max(head, ...lines.map(([a, b]) => ctx.measureText(a).width + ctx.measureText(b).width + 14)) + 18);
    const h = 23 + under + lines.length * 14 + 5;
    const at = spot(i, [[22, -h / 2], [-22 - w, -h / 2], [22, 12], [-22 - w, 12], [22, -h - 12], [-22 - w, -h - 12]], s, w, h);
    if (!at) return false;
    const { b, dx } = at;
    ctx.strokeStyle = ink.fg;
    ctx.beginPath();
    ctx.moveTo(s[0] + (dx > 0 ? 8 : -8), s[1]);
    ctx.lineTo(dx > 0 ? b[0] : b[0] + w, Math.min(b[1] + h - 1, Math.max(b[1] + 1, s[1])));
    ctx.stroke();
    ctx.fillStyle = ink.box;
    ctx.fillRect(...b);
    ctx.strokeStyle = ink.mute;
    ctx.strokeRect(b[0] + 0.5, b[1] + 0.5, w - 1, h - 1);
    ctx.strokeStyle = ink.plate;
    ctx.beginPath();
    for (const [x, y, ex, ey] of [[b[0], b[1], 1, 1], [b[0] + w, b[1], -1, 1], [b[0] + w, b[1] + h, -1, -1], [b[0], b[1] + h, 1, -1]]) { ctx.moveTo(x + ex * 6, y + ey * 0.5); ctx.lineTo(x + ex * 0.5, y + ey * 0.5); ctx.lineTo(x + ex * 0.5, y + ey * 6); }
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(b[0] + 1, b[1] + 1, w - 2, h - 2);
    ctx.clip();
    ctx.fillStyle = ink.fg;
    ctx.font = `600 11px ${font}`;
    heads.forEach((x, k) => ctx.fillText(x, b[0] + 9, b[1] + 13 + k * 14));
    ctx.font = `11px ${font}`;
    lines.forEach(([a, v], k) => {
      ctx.fillStyle = ink.mute;
      ctx.fillText(a, b[0] + 9, b[1] + 29 + under + k * 14);
      ctx.fillStyle = ink.fg;
      ctx.textAlign = "right";
      ctx.fillText(v, b[0] + w - 9, b[1] + 29 + under + k * 14);
      ctx.textAlign = "left";
    });
    ctx.restore();
    return true;
  };
  /** What a record says, right beside it, without a box: who or where in grey, the value in full. */
  const whisper = (i: number) => {
    const s = r.project(i);
    if (!s) return;
    const [who, value] = words.beside(i, m.focus);
    ctx.font = `600 10px ${font}`;
    const wide = value ? ctx.measureText(value).width : 0;
    ctx.font = `10px ${font}`;
    const lead = ctx.measureText(who).width;
    const w = lead + (value ? 5 + wide : 0) + 6;
    const at = spot(i, [[9, -7], [-9 - w, -7]], s, w, 14);
    if (!at) return;
    const { b } = at;
    dim(0.72);
    ctx.fillStyle = ink.box;
    ctx.fillRect(...b);
    dim(1);
    ctx.fillStyle = ink.mute;
    ctx.fillText(who, b[0] + 3, b[1] + 7);
    ctx.fillStyle = ink.fg;
    ctx.font = `600 10px ${font}`;
    if (value) ctx.fillText(value, b[0] + 3 + lead + 5, b[1] + 7);
    ctx.globalAlpha = 1;
  };
  let busy = false;
  if (m.hovered >= 0) {
    const rested = m.level > 1 && at - m.hoveredAt > 260;
    if (m.level > 1 && !rested) busy = true;
    if (!rested || !card(m.hovered)) tag(m.hovered, true, m.level > 1 && !rested);
  }
  if (m.selected >= 0 && m.selected !== m.hovered) tag(m.selected, true, m.level > 1);
  if (quiet) return busy;
  const told = new Set([m.hovered, m.selected]);
  /** Everything that is written now, in the order of its weight. What was written a moment ago fades out in the place it had. */
  const plan = new Map<number, () => void>();
  const add = (i: number, draw: () => void) => { if (i >= 0 && !told.has(i) && !plan.has(i) && r.visible(i)) plan.set(i, draw); };
  if (m.level > 0) {
    const f = m.focus;
    if (f !== m.selected) add(f, () => tag(f, false, false, true));
    for (const i of m.names) add(i, () => tag(i, false, true));
    for (const i of m.values) add(i, () => (i < l.nodeCount ? tag(i, false, true) : whisper(i)));
  } else for (const i of [...m.lit, ...m.labels]) add(i, () => { if (taken.length < room) tag(i, false, m.brief); });
  if (!memory) for (const draw of plan.values()) draw();
  else {
    const step = memory.live ? Math.min(1, Math.max(0, at - memory.at) / 200) : 1;
    for (const [i, x] of memory.shown) if (!plan.has(i)) {
      x.a -= step * 1.4;
      if (x.a <= 0 || told.has(i)) { memory.shown.delete(i); memory.place.delete(i); }
    }
    for (const [i, draw] of plan) { const x = memory.shown.get(i); memory.shown.set(i, { a: Math.min(1, (x?.a ?? 0) + step), draw }); }
    for (const i of plan.keys()) { shown = memory.shown.get(i)!.a; plan.get(i)!(); if (shown < 1) busy = true; }
    for (const [i, x] of memory.shown) if (!plan.has(i)) { shown = x.a; x.draw(); busy = true; }
    memory.at = at;
  }
  ctx.globalAlpha = 1;
  return busy;
}
