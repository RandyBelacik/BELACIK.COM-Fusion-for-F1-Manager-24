"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, TAU, tint, word, type Pen } from "./light";
import type { WheelData } from "./people";

/** The middle stays dark: the name stands in it. A win reaches the rim. */
const HOLE = 0.61;
const reach = (q: number) => HOLE + (1 - HOLE) * (0.08 + 0.92 * q);
/** The far side of the wheel stands up, so that it opens towards the reader. */
const rise = (q: number) => 0.16 * q ** 1.4;

const kept = new WeakMap<WheelData, { mid: number[]; half: number; runs: { from: number; to: number; color: string | null }[]; tips: [number, number, number, number][] }>();
/** Angles of the races, clockwise by date, with a gap where a season ends. */
function shapeOf(d: WheelData) {
  let k = kept.get(d);
  if (k) return k;
  const n = d.rays.length;
  const gap = d.arcs.length > 1 ? Math.min(0.1, 0.6 / d.arcs.length) : 0.24;
  const each = (TAU - gap * d.arcs.length) / n;
  const arc = d.rays.map((_, i) => d.arcs.findIndex((a) => i >= a.from && i <= a.to));
  const runs: { from: number; to: number; color: string | null }[] = [];
  d.rays.forEach((r, i) => { const l = runs.at(-1); if (l && arc[i] === arc[l.from] && d.rays[l.to].color === r.color) l.to = i; else runs.push({ from: i, to: i, color: r.color }); });
  kept.set(d, (k = { mid: d.rays.map((_, i) => gap / 2 + arc[i] * gap + (i + 0.5) * each), half: each / 2, runs, tips: [] }));
  return k;
}

/** Where an angle, a distance from the middle and a height stand in the picture. `.person-eye` in the style sheet counts the same. */
function scene(p: Pen) {
  const size = p.narrow ? Math.min(0.46 * p.w, 0.46 * p.h) : Math.min(0.43 * p.w, 0.7 * p.h);
  const flat = (p.narrow ? 0.82 : 0.52) + p.look[1] * 0.03;
  const yaw = p.t * 0.022 + p.look[0] * 0.08 - (1 - out(p.grow)) * 0.6;
  const cy = (p.narrow ? 0.53 : 0.52) * p.h;
  return (a: number, r: number, up = 0): [number, number, number] => {
    const [x, z] = [Math.sin(a + yaw) * r, -Math.cos(a + yaw) * r];
    const k = 7 / (7 - z);
    return [p.w / 2 + x * k * size, cy + z * k * flat * size - up * Math.max(0, 0.35 - 0.65 * z) * size, k];
  };
}

function paint(p: Pen, d: WheelData) {
  const { c, ink, grow } = p;
  const s = shapeOf(d);
  const at = scene(p);
  const n = d.rays.length;
  /** How far a race has come out: they follow each other round. */
  const come = (i: number) => out((grow * 1.3 * n - i * 0.95) / Math.max(1, n * 0.35));
  const main = tint(d.rays.at(-1)!.color, ink);
  shine(p);
  c.lineCap = "round";
  c.lineJoin = "round";
  const mid = at(0, 0);
  halo(p, mid[0], mid[1], p.h * 1.2, main, 0.15 * smooth(grow * 2));
  const ring = (r: number, a: number, b: number, up = 0) => { c.beginPath(); const k = Math.max(4, Math.ceil(((b - a) / TAU) * 120)); for (let i = 0; i <= k; i++) { const [x, y] = at(a + ((b - a) * i) / k, r, up); if (i) c.lineTo(x, y); else c.moveTo(x, y); } };
  // The middle is a dark eye with a lit edge.
  if (!ink.paper) { c.globalCompositeOperation = "source-over"; c.fillStyle = ink.bg; c.globalAlpha = 0.96; ring(HOLE, 0, TAU); c.fill(); shine(p); }
  c.strokeStyle = main; c.lineWidth = 1.2; c.globalAlpha = 0.6 * smooth(grow * 3); ring(HOLE, 0, TAU); c.stroke();
  c.strokeStyle = ink.line; c.lineWidth = 1; c.globalAlpha = 0.5 * smooth(grow * 3); ring(1.02, 0, TAU); c.stroke();
  // The outline through the tips, and the same outline on its way there.
  const q = (i: number) => d.rays[i].q ?? 0;
  const WAVES = p.narrow || n > 120 ? 14 : 26;
  const soft = n > 90 ? 3 : 6;
  for (const { from, to, color } of s.runs) {
    c.strokeStyle = tint(color, ink);
    for (let k = 1; k <= WAVES; k++) {
      const t = (k / WAVES) ** 0.8;
      c.globalAlpha = (ink.paper ? 0.12 : 0.05) + (ink.paper ? 0.3 : 0.3) * t ** 3;
      c.lineWidth = k === WAVES ? 1.6 : 0.9;
      c.beginPath();
      const put = (a: number, v: number, g: number, first: boolean) => { const [x, y] = at(a, HOLE + (reach(v) - HOLE) * t * g, rise(v) * t * g); if (first) c.moveTo(x, y); else c.lineTo(x, y); };
      put(s.mid[from] - s.half, q(from), come(from), true);
      for (let i = from; i <= to; i++) for (let j = 0; j < (i === to ? 1 : soft); j++) {
        const u = j / soft;
        const e = u * u * (3 - 2 * u);
        put(mix(s.mid[i], s.mid[Math.min(to, i + 1)], u), mix(q(i), q(Math.min(to, i + 1)), e), mix(come(i), come(Math.min(to, i + 1)), u), false);
      }
      put(s.mid[to] + s.half, q(to), come(to), false);
      c.stroke();
    }
  }
  // One ray for each race.
  const [cx, cy] = at(-s.half, 0.8);
  const [ex, ey] = at(s.half, 0.8);
  const wide = clamp(Math.hypot(ex - cx, ey - cy) * 0.2, 1.2, p.narrow ? 5 : 11);
  s.tips = d.rays.map((r, i) => {
    const g = come(i);
    const [x0, y0] = at(s.mid[i], HOLE);
    if (r.q == null) {
      if (g > 0) { const [x1, y1] = at(s.mid[i], HOLE - 0.04); c.globalAlpha = g; c.strokeStyle = ink.paper ? "#c23a10" : "#ff7a45"; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
      const [x2, y2] = at(s.mid[i], HOLE - 0.1);
      return [x0, y0, x2, y2] as [number, number, number, number];
    }
    const [x, y, k] = at(s.mid[i], HOLE + (reach(r.q) - HOLE) * g, rise(r.q) * g);
    if (g <= 0) return [x0, y0, x0, y0] as [number, number, number, number];
    const col = tint(r.color, ink);
    const lit = p.at < 0 ? 1 : p.at === i ? 1.25 : 0.3;
    const top = r.place === 1 ? 1 : r.place! <= 3 ? 0.62 : r.place! <= 10 ? 0.34 : 0.2;
    const w = wide * k * (r.place === 1 ? 1 : r.place! <= 3 ? 0.62 : 0.34);
    const line = (color: string, a0: number, a1: number, lw: number) => {
      const f = c.createLinearGradient(x0, y0, x, y);
      f.addColorStop(0, alpha(color, 0)); f.addColorStop(0.45, alpha(color, a0)); f.addColorStop(1, alpha(color, a1));
      c.strokeStyle = f; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
    };
    c.globalAlpha = Math.min(1, lit);
    if (!ink.paper && r.place! <= 3) line(col, 0.02, 0.16, w * 4.5);
    line(col, 0.35 * top + 0.12, 0.45 + 0.55 * top, w);
    if (r.place === 1 && !ink.paper) line("#ffffff", 0, 1, Math.max(1, w * 0.4));
    if (r.place! <= 3) {
      if (!ink.paper) halo(p, x, y, wide * k * (r.place === 1 ? 5 : 2.6), col, (r.place === 1 ? 0.6 : 0.3) * Math.min(1, lit));
      c.globalAlpha = Math.min(1, lit); c.fillStyle = r.place === 1 && !ink.paper ? "#ffffff" : col;
      c.beginPath(); c.arc(x, y, Math.max(1.4, wide * k * (r.place === 1 ? 0.62 : 0.32)), 0, TAU); c.fill();
    }
    return [x0, y0, x, y] as [number, number, number, number];
  });
  // The seasons around it. Gold: champion.
  for (const a of d.arcs) {
    c.globalAlpha = come(a.from) * 0.9; c.strokeStyle = a.champion ? ink.gold : ink.mute; c.lineWidth = a.champion ? 2.4 : 1.2;
    ring(1.05, s.mid[a.from] - s.half * 0.7, mix(s.mid[a.from], s.mid[a.to] + s.half * 0.7, come(a.to)), rise(1));
    c.stroke();
  }
  plain(p);
}

function words(p: Pen, d: WheelData) {
  const s = shapeOf(d);
  const at = scene(p);
  const set: [number, number][] = [];
  const [low, high] = p.narrow ? [56, p.h * 0.965] : [92, p.h * 0.9];
  for (const a of d.arcs) {
    // The place of an arc nearest to its middle that stands clear of the edges and of the other names.
    const m = (s.mid[a.from] + s.mid[a.to]) / 2;
    const half = (s.mid[a.to] - s.mid[a.from]) / 2 + s.half;
    const steps = Array.from({ length: 25 }, (_, k) => ((k % 2 ? -1 : 1) * Math.ceil(k / 2)) / 12);
    const free = steps.map((k) => at(m + half * k, p.narrow ? 1.21 : 1.13, rise(1))).find(([x, y]) => x > (p.narrow ? 22 : 34) && x < p.w - (p.narrow ? 26 : 34) && (!p.narrow || Math.abs(x - p.w / 2) > p.w * 0.27) && (p.narrow || x > p.w * 0.36 || (y > 150 && y < p.h * 0.84)) && y > low && y < high && !set.some((o) => Math.hypot(o[0] - x, (o[1] - y) * 1.6) < 62));
    if (!free) continue;
    set.push([free[0], free[1]]);
    const show = smooth(p.grow * 3 - (a.from / d.rays.length) * 2 - 0.4);
    const col = a.champion ? p.ink.gold : p.ink.fg;
    const under = a.champion ? "Champion" : a.place ? `P${a.place}` : "";
    word(p, String(a.year), free[0], free[1] - (under ? 7 : 0), { face: "sans", weight: 850, size: p.narrow ? 13 : 22, align: "center", color: col, a: show });
    if (under) word(p, under, free[0], free[1] + (p.narrow ? 6 : 11), { size: 11, align: "center", color: a.champion ? col : p.ink.mute, a: show });
  }
}

function hit(x: number, y: number, _w: number, _h: number, d: WheelData) {
  let best = -1;
  let near = 20;
  kept.get(d)?.tips.forEach(([x0, y0, x1, y1], i) => {
    const l = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
    const k = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / l);
    const e = Math.hypot(x - x0 - (x1 - x0) * k, y - y0 - (y1 - y0) * k);
    if (e < near) [best, near] = [i, e];
  });
  return best;
}

const art: Art<WheelData> = { paint, words, hit, alive: true, takes: 2.6, rest: 8, bloom: 0.5 };

/** The races of one driver as a wheel: a ray for each, clockwise by date, as long and as high as the finish was good. */
export function DriverLight({ data, label }: { data: WheelData; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => data.rays[i].says} href={(i) => `/races/${data.rays[i].race}`} />;
}
