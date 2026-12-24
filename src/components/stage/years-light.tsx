"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, turn, type Ink, type Pen } from "./light";

/** A season: the colours of its winners in the order of the rounds, a gap where a winner is not known, and how many rounds it has. */
export type Year = { id: number; year: number; note: string; rounds: number; wins: (string | null)[] };
export type YearsData = { /** Oldest first. */ years: Year[] };

/** Pixels of the sheets the years are drawn on once. */
const TALL = 420;
type Sheet = { el: HTMLCanvasElement; w: number };
const sheets = new WeakMap<YearsData, { key: string; all: Sheet[] }>();

/** Every year drawn once, flat: blades from the bottom to the top, one per round, each in the colour of the car that won it. */
function drawn(d: YearsData, ink: Ink): Sheet[] {
  const key = `${ink.paper} ${ink.accent}`;
  const had = sheets.get(d);
  if (had?.key === key) return had.all;
  const all = d.years.map(({ year, rounds, wins }) => {
    const el = document.createElement("canvas");
    const c = el.getContext("2d")!;
    const font = `850 ${TALL * 1.36}px ${ink.sans}`;
    const set = () => { c.font = font; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded"; if ("letterSpacing" in c) (c as unknown as { letterSpacing: string }).letterSpacing = "-14px"; c.textBaseline = "alphabetic"; c.lineJoin = "round"; };
    set();
    const m = c.measureText(String(year));
    const high = m.actualBoundingBoxAscent;
    el.width = Math.ceil(m.width + 30);
    el.height = TALL + 12;
    set();
    const k = TALL / high;
    c.setTransform(1, 0, 0, k, 0, 0);
    c.fillStyle = "#000";
    c.fillText(String(year), 8, (TALL + 5) / k);
    // The blades take the shape of the figures.
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "source-in";
    const blades = document.createElement("canvas");
    [blades.width, blades.height] = [el.width, el.height];
    const b = blades.getContext("2d")!;
    const each = TALL / Math.max(1, rounds);
    for (let i = 0; i < rounds; i++) {
      const y = TALL + 6 - (i + 1) * each;
      if (i < wins.length) {
        const col = tint(wins[i], ink, ink.mute);
        const g = b.createLinearGradient(0, y, 0, y + each);
        // A hot upper edge, the colour under it, and the dark between two blades.
        if (!ink.paper) { g.addColorStop(0, "#ffffff"); g.addColorStop(0.06, "#ffffff"); }
        g.addColorStop(ink.paper ? 0 : 0.13, col); g.addColorStop(0.8, alpha(col, ink.paper ? 0.75 : 0.5)); g.addColorStop(0.81, alpha(col, 0)); g.addColorStop(1, alpha(col, 0));
        b.fillStyle = g;
        b.fillRect(0, y, blades.width, each);
      } else { b.fillStyle = alpha(ink.mute, ink.paper ? 0.4 : 0.3); b.fillRect(0, y, blades.width, 1.5); }
    }
    c.drawImage(blades, 0, 0);
    // The outline carries what has not been run yet.
    c.globalCompositeOperation = "source-over";
    c.setTransform(1, 0, 0, k, 0, 0);
    c.strokeStyle = alpha(ink.fg, wins.length < rounds ? 0.5 : 0.22); c.lineWidth = 2.5;
    c.strokeText(String(year), 8, (TALL + 5) / k);
    return { el, w: el.width / TALL };
  });
  sheets.set(d, { key, all });
  return all;
}

type Wall = { /** Distance along the wall, place across the picture, height of the wall there. */ s: number[]; x: number[]; k: number[]; from: number[]; wide: number[]; floor: number };
/** Room between two years, in heights of the wall. */
const GAP = 0.3;
const STEPS = 90;
/** How far the near end of the wall is from the eye. */
const NEAR = 4;
type Bend = { at: [number, number, number][]; f: number; ex: number; vx: number; from: number[] };
const bends = new Map<string, Bend>();

/** A long career is written in lines, the oldest at the top: more than four years in one would leave each too narrow to be read. */
const linesOf = (n: number) => (n <= 4 ? 1 : n <= 8 ? 2 : n <= 15 ? 3 : 4);
/** The line and the place in it of a year; lines end at the near end of the wall together. */
const spot = (i: number, n: number): [number, number] => {
  const rows = linesOf(n);
  const cols = Math.ceil(n / rows);
  const back = n - 1 - i;
  return [rows - 1 - Math.floor(back / cols), cols - 1 - (back % cols)];
};

/**
 * How the wall the years are written on bends, seen from above. It runs from the middle of the picture to its right edge and comes nearer
 * on the way; of all bends that keep it open to the eye the one is taken that gives every year more room than the year before it.
 */
function bendOf(w: number, h: number, narrow: boolean, wide: number[]): Bend {
  const key = [w, h, ...wide].join(" ");
  const had = bends.get(key);
  if (had) return had;
  const from: number[] = [];
  let long = -GAP;
  for (const x of wide) { from.push(long + GAP); long += x + GAP; }
  const [left, right] = [w * (narrow ? 0.04 : 0.43), w * (narrow ? 0.98 : 0.985)];
  const f = (narrow ? 0.6 : 0.69) * h * NEAR;
  const grows = 1.55;
  let [best, least]: [Bend | null, number] = [null, Infinity];
  for (let q = 0; q <= 13; q++) for (let r = 0; r <= 13; r++) {
    const [a, b] = [mix(0.05, 1.4, q / 13), mix(0.05, 1.4, r / 13)];
    const at: [number, number, number][] = [[0, 0, 0]];
    for (let i = 1; i <= STEPS; i++) { const [s, x, z] = at[i - 1]; const turn = mix(a, b, i / STEPS); const d = long / STEPS; at.push([s + d, x + Math.cos(turn) * d, z + Math.sin(turn) * d]); }
    const [, xe, ze] = at[STEPS];
    // The eye is put where both ends come to stand at the edges they are meant for.
    const ex = (right - left - (f * xe) / NEAR) / (f * (1 / (NEAR + ze) - 1 / NEAR));
    const vx = left + (ex * f) / (NEAR + ze);
    const x = at.map(([, px, pz]) => vx + ((px - ex) * f) / (NEAR + ze - pz));
    if (x.some((v, i) => i > 0 && v <= x[i - 1])) continue;
    const runs = at.map((o) => o[0]);
    const rooms = from.map((s, i) => read(runs, x, s + wide[i]) - read(runs, x, s));
    // A single year has nothing to grow over: it is only set at an angle.
    const off = rooms.length > 1 ? rooms.slice(1).reduce((sum, v, i) => sum + Math.log(v / rooms[i] / grows) ** 2, 0) : (a - 0.55) ** 2 + (b - 0.75) ** 2;
    if (off < least) [best, least] = [{ at, f, ex, vx, from }, off];
  }
  const bend = best ?? { at: Array.from({ length: STEPS + 1 }, (_, i): [number, number, number] => [(i / STEPS) * long, (i / STEPS) * long, 0]), f: ((right - left) / long) * NEAR, ex: 0, vx: left, from };
  if (bends.size > 40) bends.clear();
  bends.set(key, bend);
  return bend;
}
function wallOf(p: Pick<Pen, "w" | "h" | "grow" | "t" | "look" | "narrow">, all: Sheet[]): Wall {
  const n = all.length;
  const rows = linesOf(n);
  const wide: number[] = [];
  all.forEach((s, i) => { const [, col] = spot(i, n); wide[col] = Math.max(wide[col] ?? 0, s.w / rows); });
  const { at, f, ex, vx, from } = bendOf(p.w, p.h, p.narrow, wide);
  const back = NEAR + at[STEPS][2] + (1 - out(p.grow)) * 6;
  const sway = Math.sin(p.t * 0.21) * 0.05 + p.look[0] * 0.09;
  return { s: at.map((o) => o[0]), x: at.map(([, x, z]) => vx + ((x - ex + sway) * f) / (back - z)), k: at.map(([, , z]) => f / (back - z)), from, wide, floor: p.h * (p.narrow ? (rows > 1 ? 0.44 : 0.5) : 0.47) - p.look[1] * p.h * 0.012 };
}
/** How much of the wall is under the eye. */
const UNDER = 0.46;
/** The value of `to` where `by` has come to `v`; `by` rises. */
function read(by: number[], to: number[], v: number) {
  let [lo, hi] = [0, by.length - 1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (by[m] <= v) lo = m; else hi = m; }
  return mix(to[lo], to[hi], clamp((v - by[lo]) / Math.max(1e-6, by[hi] - by[lo])));
}

function paint(p: Pen, d: YearsData) {
  const { c, ink } = p;
  const all = drawn(d, ink);
  const v = wallOf(p, all);
  const rows = linesOf(all.length);
  shine(p);
  halo(p, v.x[STEPS], v.floor, p.h * 0.9, tint(d.years.at(-1)!.wins.at(-1), ink, ink.accent), 0.12 * smooth(p.grow * 2));
  // Column by column in the pixels of the screen, each as high as the wall is there: overlapping ones would show as stripes.
  const dpr = c.getTransform().a;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  const step = dpr > 1.4 ? 2 : 1;
  all.forEach((s, i) => {
    const come = smooth(turn(p.grow, i, all.length, 0.6) * 1.5);
    const [row, col] = spot(i, all.length);
    const start = v.from[col];
    const [x0, x1] = [read(v.s, v.x, start), read(v.s, v.x, start + s.w / rows)];
    const dim = come * (p.at >= 0 && p.at !== i ? 0.35 : 1);
    if (dim <= 0) return;
    for (let x = Math.round(x0 * dpr); x < Math.min(x1 * dpr, c.canvas.width); x += step) {
      const [s0, s1] = [read(v.x, v.s, x / dpr) - start, read(v.x, v.s, (x + step) / dpr) - start];
      const k = read(v.x, v.k, x / dpr);
      const sx = clamp(s0 * rows * TALL, 0, s.el.width - 1);
      const sw = clamp((s1 - s0) * rows * TALL, 0.5, s.el.width - sx);
      const base = (v.floor + UNDER * k - ((rows - 1 - row) / rows) * k) * dpr;
      // Between two lines a tenth of their height stays free.
      const size = (k * dpr * (rows > 1 ? 0.88 : 1)) / rows;
      const a = clamp(0.45 + (0.8 * k) / p.h) * dim;
      c.globalAlpha = a;
      c.drawImage(s.el, sx, 0, sw, s.el.height, x, base - size, step, size * (s.el.height / TALL));
      // The floor gives the lowest rounds back.
      if (!ink.paper && row === rows - 1 && x % (step * 2) === 0) { c.globalAlpha = a * 0.11; c.save(); c.translate(0, 2 * base + size * 0.04); c.scale(1, -1); c.drawImage(s.el, sx, s.el.height * 0.6, Math.min(sw * 2, s.el.width - sx), s.el.height * 0.4, x, base - size * 0.36, step * 2, size * 0.4); c.restore(); }
    }
  });
  c.restore();
  plain(p);
}

function hit(x: number, y: number, w: number, h: number, d: YearsData) {
  const all = sheets.get(d)?.all;
  if (!all) return -1;
  const v = wallOf({ w, h, grow: 1, t: 0, look: [0, 0], narrow: w < 720 }, all);
  const rows = linesOf(all.length);
  const k = read(v.x, v.k, x);
  const row = Math.floor(((y - (v.floor + UNDER * k - k)) / k) * rows);
  return all.findIndex((s, i) => { const [r, col] = spot(i, all.length); return r === row && x >= read(v.s, v.x, v.from[col]) && x <= read(v.s, v.x, v.from[col] + s.w / rows); });
}

const art: Art<YearsData> = { paint, hit, alive: true, takes: 2.6, rest: 0, bloom: 0.36 };

/** The years of a career written along one wall, each filled from the ground up with its rounds in the colours of their winners. */
export function YearsLight({ data, label }: { data: YearsData; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => `${data.years[i].year}: ${data.years[i].note}`} href={(i) => `/seasons/${data.years[i].id}`} />;
}
