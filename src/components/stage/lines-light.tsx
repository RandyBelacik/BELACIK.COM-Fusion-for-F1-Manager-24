"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, tint, tube, word, type Pen } from "./light";
import { ribbon, type Spot } from "./ribbon";
import { clear } from "./words";

export type Line = { id: number; code: string; color: string | null; /** One value for each race; null where there is none. */ values: (number | null)[]; wins: number[]; outs: number[] };
export type LinesData = {
  /** The measure shown; a new one lets the lines flow into their new places. */
  measure: string;
  lines: Line[];
  /** Everybody else, for the thin lines behind. */
  rest: (number | null)[][];
  races: number;
  /** The race pointed at. */
  at: number;
  /** The part of the time chosen in the chart below. */
  range: [number, number];
  /** Small values stand at the top, as with places. */
  down: boolean;
  lo: number;
  hi: number;
  /** The ends of the scale and the race pointed at, as they are written. */
  says: { top: string; foot: string; at: string };
};

const FAR = 2.5;
const YAW = 0.46;
const [COS, SIN] = [Math.cos(YAW), Math.sin(YAW)];
/** Where a place between the first race (-1) and the last (1) stands from left to right, before it is sized. */
const run = (x: number) => (COS * x * FAR) / (FAR - SIN * x);

type Room = { left: number; zoom: number; top: number; foot: number; mid: number; y: number; tall: number };
/** The wall of lines goes from the edge of the text to the right edge and comes nearer towards the newest race. */
function room(w: number, h: number): Room {
  const narrow = w < 720;
  const [left, right] = narrow ? [20, w - 20] : [Math.max(24, w * 0.035), w - Math.max(28, w * 0.035)];
  const [top, foot] = narrow ? [h * 0.4, h * 0.86] : [Math.max(192, h * 0.29), h * 0.69];
  const zoom = (right - left) / (run(1) - run(-1));
  const near = FAR / (FAR - SIN);
  return { left, zoom, top, foot, mid: left - run(-1) * zoom, y: mix(top, foot, 0.56), tall: (foot - top) / near / zoom };
}
const share = (i: number, n: number) => (n < 2 ? 0 : (i / (n - 1)) * 2 - 1);

/** The race that stands under a place of the picture. */
export function raceAt(x: number, w: number, n: number): number {
  const r = room(w, 600);
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < n; i++) { const d = Math.abs(r.mid + run(share(i, n)) * r.zoom - x); if (d < least) [least, best] = [d, i]; }
  return best;
}

type Moving = { born: number; up: (number | null)[] };
type Memory = { t: number; measure: string; lines: Map<number, Moving>; at: number };
const memory = new WeakMap<CanvasRenderingContext2D, Memory>();

/** Lines flow from where they were to where they are, unless nothing may move. */
function follow(p: Pen, d: LinesData, up: (v: number) => number): Memory {
  let m = memory.get(p.c);
  if (!m) memory.set(p.c, (m = { t: p.t, measure: d.measure, lines: new Map(), at: d.at }));
  const dt = p.t - m.t;
  const step = dt <= 0 || dt > 0.5 ? 1 : 1 - Math.exp(-dt * 7);
  m.t = p.t;
  m.at = Math.abs(d.at - m.at) > 0.004 ? mix(m.at, d.at, dt <= 0 || dt > 0.5 ? 1 : 1 - Math.exp(-dt * 16)) : d.at;
  for (const id of m.lines.keys()) if (!d.lines.some((l) => l.id === id)) m.lines.delete(id);
  for (const l of d.lines) {
    const was = m.lines.get(l.id);
    m.lines.set(l.id, {
      born: was?.born ?? p.t,
      up: l.values.map((v, i) => { if (v == null) return null; const [to, from] = [up(v), was?.up[i]]; return from == null ? to : mix(from, to, step); }),
    });
  }
  return m;
}

/** A curve through every value that never goes above or below its neighbours: between two races nothing is made up. */
function curve(v: number[], steps: number): number[] {
  const n = v.length;
  if (n < 2) return v;
  const d = v.slice(1).map((x, i) => x - v[i]);
  const m = v.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  const all: number[] = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < steps; k++) {
    const t = k / steps;
    const [t2, t3] = [t * t, t * t * t];
    all.push((2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * m[i] + (3 * t2 - 2 * t3) * v[i + 1] + (t3 - t2) * m[i + 1]);
  }
  all.push(v[n - 1]);
  return all;
}

/** Stretches of races that follow one another, up to a part of the way. */
function stretches(up: (number | null)[], till: number, steps: number): [number, number][][] {
  const parts: [number, number][][] = [];
  for (let i = 0; i < up.length; i++) {
    if (up[i] == null || i > till) continue;
    const from = i;
    while (i + 1 < up.length && up[i + 1] != null) i++;
    const c = curve(up.slice(from, i + 1) as number[], steps);
    const pts = c.map((y, k): [number, number] => [from + k / steps, y]).filter(([x]) => x <= till);
    if (pts.length) parts.push(pts);
  }
  return parts;
}

function scene(p: Pen, d: LinesData) {
  const r = room(p.w, p.h);
  const see = eyeOf({ yaw: -YAW + p.look[0] * 0.025, pitch: 0.02 + p.look[1] * 0.025, far: FAR, zoom: r.zoom, x: r.mid, y: r.y });
  const base = -(r.foot - r.y) / r.zoom / (FAR / (FAR - SIN));
  const span = d.hi - d.lo || 1;
  const up = (v: number) => (d.down ? d.hi - v : v - d.lo) / span;
  const at = (i: number, u: number): Spot => see(share(i, d.races), base + u * r.tall, 0);
  return { r, at, up };
}

function paint(p: Pen, d: LinesData) {
  const { c, ink, grow } = p;
  const { at, up } = scene(p, d);
  const m = follow(p, d, up);
  const n = d.races;
  const steps = n > 120 ? 3 : n > 40 ? 6 : 12;
  const thick = clamp((p.narrow ? 3 : 4.6) * (n > 60 ? 0.62 : 1), 2, 6);
  const inside = (i: number) => (i >= d.range[0] - 0.01 && i <= d.range[1] + 0.01 ? 1 : 0.22);
  shine(p);
  // The races as posts, so that the depth can be seen.
  const every = Math.ceil(n / 26);
  c.strokeStyle = ink.paper ? ink.mute : "#b9a8d6";
  for (let i = 0; i < n; i += every) {
    const [a, b] = [at(i, 0), at(i, 1.04)];
    c.globalAlpha = (ink.paper ? 0.3 : 0.13) * smooth(grow * 3 - (i / n) * 2) * b[2]; c.lineWidth = 1;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  c.globalAlpha = (ink.paper ? 0.55 : 0.3) * smooth(grow * 2); c.beginPath();
  { const [a, b] = [at(0, 0), at(Math.max(0.001, n - 1), 0)]; c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } c.stroke();
  // Everybody else.
  c.strokeStyle = ink.paper ? ink.mute : "#cdbfe6"; c.lineWidth = 0.8;
  c.save();
  { const [a, b, e, f] = [at(0, 1.05), at(Math.max(0.001, n - 1), 1.05), at(Math.max(0.001, n - 1), 0), at(0, 0)]; c.beginPath(); for (const q of [a, b, e, f]) c.lineTo(q[0], q[1]); c.closePath(); if (n > 1) c.clip(); }
  c.globalAlpha = (ink.paper ? 0.34 : 0.17) * (d.down || p.narrow ? 0.55 : 1) * smooth(grow * 2 - 1);
  for (const line of d.rest) {
    c.beginPath();
    line.forEach((v, i) => { if (v == null) return; const [x, y] = at(i, up(v)); if (line[i - 1] == null) c.moveTo(x, y); else c.lineTo(x, y); });
    c.stroke();
  }
  c.restore();
  const now = d.at;
  // Light falls from every line to the ground.
  d.lines.forEach((l, k) => {
    const mv = m.lines.get(l.id)!;
    const till = (n - 1) * (grow < 1 ? out(grow) : smooth((p.t - mv.born) / 0.9 + (mv.born < 0.2 || p.t === mv.born ? 1 : 0)));
    const col = tint(l.color, ink);
    const parts = stretches(mv.up, till + 1e-6, steps).map((s) => s.map(([i, u]) => ({ i, u, q: at(i, u) })));
    for (const s of parts) {
      if (s.length > 1) {
        const high = Math.min(...s.map((x) => x.q[1]));
        const low = Math.max(...s.map((x) => at(x.i, 0)[1]));
        const g = c.createLinearGradient(0, high, 0, Math.max(high + 1, low));
        const a = (ink.paper ? 0.2 : 0.3) / Math.sqrt(d.lines.length);
        g.addColorStop(0, alpha(col, a)); g.addColorStop(0.55, alpha(col, a * 0.3)); g.addColorStop(1, alpha(col, 0));
        c.fillStyle = g; c.globalAlpha = 1;
        c.beginPath();
        for (const x of s) c.lineTo(x.q[0], x.q[1]);
        for (const x of [s[0], s.at(-1)!].reverse()) { const b = at(x.i, 0); c.lineTo(b[0], b[1]); }
        c.closePath(); c.fill();
      }
      // The part of the time that is not looked at stays dim.
      const cut: Spot[][] = [];
      let dim: boolean | null = null;
      for (const x of s) { const o = inside(x.i) < 1; if (o !== dim) { cut.push(cut.length ? [cut.at(-1)!.at(-1)!] : []); dim = o; } cut.at(-1)!.push(x.q); }
      let odd = inside(s[0].i) < 1;
      for (const pts of cut) { ribbon(p, pts, col, thick, odd ? 0.25 : 0.92); odd = !odd; }
      if (s.length === 1) { const [x, y, q] = s[0].q; halo(p, x, y, 26 * q, col, 0.8); c.globalAlpha = 1; c.fillStyle = ink.paper ? col : "#ffffff"; c.beginPath(); c.arc(x, y, thick * 0.9 * q, 0, 7); c.fill(); }
    }
    // A light runs along each of them, race after race.
    if (!ink.paper && grow >= 1 && n > 2) {
      const lamp = ((p.t * 0.09 + k * 0.17) % 1.15) * (n - 1);
      const s = parts.find((x) => lamp >= x[0].i && lamp <= x.at(-1)!.i);
      const near = s?.reduce((a, b) => (Math.abs(b.i - lamp) < Math.abs(a.i - lamp) ? b : a));
      if (near) halo(p, near.q[0], near.q[1], 46 * near.q[2], col, 0.55);
    }
    const dot = clamp(200 / n, 1.4, thick * 0.75);
    if (n <= 70) for (let i = 0; i <= till; i++) {
      const u = mv.up[i];
      if (u == null) continue;
      const [x, y, q] = at(i, u);
      c.globalAlpha = inside(i) * 0.95; c.fillStyle = ink.paper ? col : "#ffffff"; c.beginPath(); c.arc(x, y, dot * q, 0, 7); c.fill();
    }
    for (const i of l.wins) {
      const u = mv.up[i];
      if (u == null || i > till) continue;
      const [x, y, q] = at(i, u);
      const size = clamp(700 / n, 8, 24) * q;
      halo(p, x, y, size, ink.gold, 0.55 * inside(i));
      c.strokeStyle = ink.gold; c.lineWidth = clamp(24 / n, 1.2, 2.4); c.globalAlpha = inside(i); c.beginPath(); c.arc(x, y, clamp(130 / n, 2.4, 9) * q, 0, 7); c.stroke();
    }
    for (const i of l.outs) {
      const u = mv.up[i];
      if (u == null || i > till) continue;
      const [x, y, q] = at(i, u);
      const o = ink.paper ? "#b8391a" : "#ff6a3c";
      halo(p, x, y, clamp(500 / n, 8, 20) * q, o, 0.7 * inside(i));
      c.strokeStyle = o; c.lineWidth = 2; c.globalAlpha = inside(i); c.beginPath(); c.arc(x, y, clamp(100 / n, 3, 8) * q, 0, 7); c.stroke();
    }
  });
  // The race pointed at: a blade of light through all lines.
  const show = smooth(grow * 3 - 2);
  if (show > 0) {
    const [a, b] = [at(m.at, -0.04), at(m.at, 1.1)];
    const g = c.createLinearGradient(0, b[1], 0, a[1]);
    const white = ink.paper ? ink.fg : "#ffffff";
    g.addColorStop(0, alpha(white, 0.2)); g.addColorStop(0.25, white); g.addColorStop(0.75, white); g.addColorStop(1, alpha(white, 0.15));
    c.save(); c.globalAlpha = show;
    tube(p, () => { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }, g, 1.6, show, g);
    c.restore();
    for (const l of d.lines) {
      const [u0, u1] = [m.lines.get(l.id)!.up[now], tint(l.color, ink)];
      if (u0 == null) continue;
      const [x, y, q] = at(now, u0);
      halo(p, x, y, (p.narrow ? 24 : 44) * q, u1, 0.6 * show);
      c.globalAlpha = show; c.fillStyle = ink.paper ? u1 : "#ffffff"; c.beginPath(); c.arc(x, y, thick * 1.55 * q, 0, 7); c.fill();
      c.strokeStyle = u1; c.lineWidth = 2; c.beginPath(); c.arc(x, y, thick * 2.5 * q, 0, 7); c.stroke();
    }
  }
  plain(p);
}

function words(p: Pen, d: LinesData) {
  const a = smooth(p.grow * 3 - 2);
  if (a <= 0) return;
  const { ink } = p;
  const { at, up } = scene(p, d);
  const n = d.races;
  const [t, f] = [at(0, 1), at(0, 0)];
  word(p, d.says.top, t[0], t[1] - 10, { color: ink.mute, a, size: 12 });
  word(p, d.says.foot, f[0], f[1] + 17, { color: ink.mute, a, size: 12 });
  const top = at(d.at, 1.1);
  const wide = d.says.at.length * 4.4;
  clear(p, d.says.at, clamp(top[0], wide + 14, p.w - wide - 14), top[1] - 13, 15, { face: "sans", weight: 800, align: "center", a });
  // The short names stand beside the points they belong to, on the side with more room.
  const side = n > 1 && d.at > (n - 1) * 0.86 ? -1 : 1;
  const marks = d.lines.flatMap((l) => { const v = l.values[d.at]; if (v == null) return []; const [x, y, q] = at(d.at, up(v)); return [{ l, x: x + side * (p.narrow ? 13 : 21) * q, y }]; }).sort((x, y) => x.y - y.y);
  for (let i = 1; i < marks.length; i++) if (marks[i].y - marks[i - 1].y < 17) marks[i].y = marks[i - 1].y + 17;
  for (const x of marks) clear(p, x.l.code, x.x, x.y, 14, { face: "sans", weight: 850, align: side < 0 ? "right" : "left", a, color: ink.fg });
}

const art: Art<LinesData> = { paint, words, bloom: 0.5, alive: true, takes: 2, rest: 8 };

/** The chosen measure of the chosen drivers as lines of light, the newest race nearest. */
export function LinesLight({ data, label }: { data: LinesData; label: string }) {
  return <Light data={data} art={art} label={label} />;
}
