"use client";

import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, tube, word, type Pen } from "./light";
import type { RopeCar, RopeData } from "./people";

/** Threads between the middle of the rope and a strand. */
const WEB = 13;
/** Distance of a strand from the middle: a win is the widest, the last place lies close to it. */
const wide = (q: number) => 0.07 + 0.5 * q;
/** `front`: 1 on the side of the reader, -1 behind the middle. */
type Spot = [x: number, y: number, k: number, front: number];

/** One strand above and one below a line that comes from far on the left towards the reader: one place on it for every race. The band sways a little, so that its depth can be seen. */
function scene(p: Pen, d: RopeData) {
  const n = d.races.length;
  const eye = eyeOf({ yaw: p.look[0] * 0.05, pitch: 0.1 + p.look[1] * 0.05, far: 3.2, zoom: p.narrow ? p.w * 0.37 : Math.min(p.w * 0.245, p.h * 0.58), x: p.narrow ? p.w * 0.5 : p.w * 0.66, y: p.h * (p.narrow ? 0.56 : 0.455) });
  const roll = 0.26 + Math.sin(p.t * 0.23) * 0.2 + p.look[1] * 0.12 - (1 - out(p.grow)) * 1.2;
  /** `u`: 0 for the first race, 1 for the last; `r`: distance from the middle, to one side for one car and to the other for the other. */
  return (u: number, r: number, more = 0): Spot => {
    const a = roll + more + 0.34 * Math.sin(u * 5.2);
    const s = n > 1 ? u : 0.75;
    return [...eye(mix(-2.6, 0.98, s) + Math.sin(a) * r * 0.42, mix(0.2, -0.04, s) + 0.1 * Math.sin(s * 4.2 + 0.4) + Math.cos(a) * r, mix(-3.2, 0.6, s) + Math.sin(a) * r * 0.9), Math.sin(a) * Math.sign(r)];
  };
}
const kept = new WeakMap<RopeData, { q: [(number | null)[], (number | null)[]]; at: Spot[] }>();
function shapeOf(d: RopeData) {
  let k = kept.get(d);
  if (k) return k;
  const share = (car: RopeCar) => (car && car[1] ? 1 - (car[1] - 1) / (d.last - 1) : null);
  kept.set(d, (k = { q: [d.races.map((r) => share(r.cars[0])), d.races.map((r) => share(r.cars[1]))], at: [] }));
  return k;
}

function paint(p: Pen, d: RopeData) {
  const { c, ink, grow } = p;
  const at = scene(p, d);
  const { q } = shapeOf(d);
  const n = d.races.length;
  const u = (i: number) => (n > 1 ? i / (n - 1) : 0.5);
  const col = tint(d.color, ink);
  const lit = out(grow * 1.15) * (n - 1);
  const steps = n > 110 ? 5 : 10;
  shine(p);
  c.lineCap = "round";
  c.lineJoin = "round";
  const near = at(0.85, 0);
  halo(p, near[0], near[1], p.h * 0.9, col, 0.08 * smooth(grow * 2));
  // A hoop where a season begins: as wide as a win.
  for (const s of d.seasons) {
    c.beginPath();
    for (let i = 0; i <= 60; i++) { const [x, y] = at(u(s.at), wide(1), (i / 60) * TAU); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.globalAlpha = 0.75 * smooth(grow * 3 - (s.at / n) * 2); c.strokeStyle = ink.mute; c.lineWidth = Math.max(0.8, 1.3 * near[2] * 0.6); c.stroke();
  }
  const side = [1, -1];
  /** Distance from the middle on the way from race `i` to the next; null where either was not classified. */
  const reach = (m: number, i: number, e: number) => { const [a, b] = [q[m][i], q[m][i + 1]]; return a == null || (e > 0 && b == null) ? null : wide(e ? mix(a, b!, e * e * (3 - 2 * e)) : a); };
  for (const m of [0, 1]) {
    const pieces: { from: number; list: { u: number; r: number }[] }[] = [];
    for (let i = 0; i < Math.max(1, n - 1) && i <= lit; i++) {
      const list: { u: number; r: number }[] = [];
      for (let j = 0; j <= steps && i + j / steps <= lit + 0.001; j++) { const r = reach(m, i, j / steps); if (r != null) list.push({ u: u(i + j / steps), r }); }
      if (list.length) pieces.push({ from: i, list });
    }
    // The threads that hold the strand to the middle.
    for (let w = 1; w < WEB; w += n > 110 ? 2 : 1) {
      const f = w / WEB;
      // What lies behind the middle is dimmer.
      for (const [lo, hi, a] of [[-2, -0.5, 0.36], [-0.5, 0, 0.5], [0, 0.5, 0.74], [0.5, 2, 1]]) {
        c.beginPath();
        for (const { list } of pieces) { let open = false; for (const s of list) { const [x, y, , front] = at(s.u, side[m] * s.r * f); if (front < lo || front >= hi) { if (open) c.lineTo(x, y); open = false; continue; } if (open) c.lineTo(x, y); else { c.moveTo(x, y); open = true; } } }
        c.globalAlpha = (ink.paper ? 0.62 : 0.52) * a * f ** 1.3; c.strokeStyle = col; c.lineWidth = lo < 0 ? 0.7 : 1; c.stroke();
      }
    }
    // A rung for each race, and finer ones between them.
    c.beginPath();
    for (const { list } of pieces) list.forEach((s, j) => { if (j % 2 || j === steps) return; const [a, b] = [at(s.u, side[m] * s.r * 0.1), at(s.u, side[m] * s.r)]; c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); });
    c.globalAlpha = ink.paper ? 0.2 : 0.1; c.strokeStyle = col; c.lineWidth = 1; c.stroke();
    c.beginPath();
    for (let i = 0; i <= lit; i++) { const r = reach(m, i, 0); if (r == null) continue; const [a, b] = [at(u(i), 0), at(u(i), side[m] * r)]; c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    c.globalAlpha = ink.paper ? 0.5 : 0.36; c.lineWidth = 1; c.stroke();
    // The strand itself, thick where both cars scored.
    for (const { from, list } of pieces) {
      if (list.length < 2) continue;
      const both = !!d.races[from].cars[0]?.[2] && !!d.races[from].cars[1]?.[2];
      const pts = list.map((s) => at(s.u, side[m] * s.r));
      const k = pts[0][2];
      // Far away and behind the middle it burns lower.
      const deep = clamp((k - 0.3) / 0.7, 0.3, 1) * mix(0.42, 1, smooth(pts[pts.length >> 1][3] * 0.9 + 0.5));
      tube(p, () => pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))), col, (both ? 4.6 : 2) * k ** 1.2 * mix(0.6, 1, deep), (both ? 1 : 0.75) * mix(0.4, 1, deep));
    }
    for (let i = 0; i <= lit; i++) {
      const car = d.races[i].cars[m];
      if (!car) continue;
      const r = reach(m, i, 0);
      if (r == null) {
        // Not classified: an ember in the middle.
        const [x, y, k] = at(u(i), side[m] * 0.03);
        c.globalAlpha = 1; c.fillStyle = ink.paper ? "#c23a10" : "#ff7a45"; c.beginPath(); c.arc(x, y, 2.4 * k, 0, TAU); c.fill();
        continue;
      }
      if (car[1] > 3) continue;
      const [x, y, k] = at(u(i), side[m] * r);
      const won = car[1] === 1;
      halo(p, x, y, (won ? 24 : 11) * k, col, won ? 0.7 : 0.35);
      c.globalAlpha = 1; c.fillStyle = won ? (ink.paper ? ink.fg : "#ffffff") : col; c.beginPath(); c.arc(x, y, (won ? 5 : 2.6) * k, 0, TAU); c.fill();
    }
  }
  kept.get(d)!.at = d.races.map((_, i) => at(u(i), 0));
  if (p.at >= 0) { const i = p.at; const e = [0, 1].map((m) => at(u(i), side[m] * (reach(m, i, 0) ?? 0))); c.globalAlpha = 1; c.strokeStyle = ink.fg; c.lineWidth = 2; c.beginPath(); c.moveTo(e[0][0], e[0][1]); c.lineTo(e[1][0], e[1][1]); c.stroke(); }
  plain(p);
}

function words(p: Pen, d: RopeData) {
  const at = scene(p, d);
  const { q } = shapeOf(d);
  const n = d.races.length;
  const u = (i: number) => (n > 1 ? i / (n - 1) : 0.5);
  const taken: [number, number, number, number][] = [];
  const free = (x: number, y: number, w: number, h: number) => !taken.some(([a, b, v, g]) => x < a + v && x + w > a && Math.abs(y - b) < (h + g) / 2);
  for (const s of d.seasons) {
    // On the top of its hoop.
    let top: Spot = [0, Infinity, 1, 0];
    for (let i = 0; i < 24; i++) { const x = at(u(s.at), wide(1), (i / 24) * TAU); if (x[1] < top[1]) top = x; }
    const size = clamp(17 * top[2], 11, 28);
    const [x, y] = [top[0], Math.max(p.narrow ? 53 : 58, top[1] - size * 0.8)];
    if (x < 20 || x > p.w - 40 || !free(x - size * 1.4, y, size * 2.8, size)) continue;
    taken.push([x - size * 1.4, y, size * 2.8, size]);
    word(p, String(s.year), x, y, { face: "sans", weight: 850, size, align: "center", a: smooth(p.grow * 3 - (s.at / n) * 2) });
  }
  // A driver is named where the strand becomes theirs.
  for (const m of [0, 1] as const) {
    let who = -1;
    d.races.forEach((r, i) => {
      const car = r.cars[m];
      if (!car || car[0] === who) return;
      who = car[0];
      const j = q[m].findIndex((v, x) => x >= i && v != null);
      const [x, y, k] = at(u(Math.max(i, j)), (m ? -1 : 1) * (j < 0 ? 0 : wide(q[m][j]!)));
      const [, my] = at(u(i), 0);
      const size = clamp(14 * k, 11, 21);
      const w = d.drivers[who].length * size * 0.66;
      const dir = y <= my ? -1 : 1;
      let ty = y + dir * size * 1.2;
      for (let t = 0; t < 6 && !free(x, ty, w, size); t++) ty += dir * size * 1.1;
      if (x < 6 || x + w > p.w - 6 || ty > p.h * 0.86 || ty < (p.narrow ? 52 : 54)) return;
      taken.push([x, ty, w, size]);
      const a = smooth(p.grow * 2.4 - (i / n) * 1.2 - 0.2);
      p.c.globalAlpha = 0.6 * a; p.c.strokeStyle = p.ink.fg; p.c.lineWidth = 1; p.c.beginPath(); p.c.moveTo(x, y); p.c.lineTo(x, ty - dir * size * 0.5); p.c.stroke();
      word(p, d.drivers[who], x + 3, ty, { face: "sans", weight: 750, size, a });
    });
  }
}

const hit = (x: number, y: number, w: number, h: number, d: RopeData) => {
  let [best, near] = [-1, w * 0.03];
  kept.get(d)?.at.forEach(([a, b], i) => { if (Math.abs(y - b) > h * 0.34) return; const e = Math.abs(x - a); if (e < near) [best, near] = [i, e]; });
  return best;
};
const art: Art<RopeData> = { paint, words, hit, alive: true, takes: 2.6, rest: 0, bloom: 0.36 };

const said = (car: RopeCar, names: string[]) => (car ? `${names[car[0]]} ${car[1] ? `P${car[1]}` : "not classified"}` : null);
/** The two cars of a constructor as strands of light, one above and one below the middle, through every race, the last one nearest. */
export function TeamLight({ data, label }: { data: RopeData; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => `${data.races[i].name}: ${data.races[i].cars.map((x) => said(x, data.drivers)).filter(Boolean).join(", ")}`} href={(i) => `/races/${data.races[i].id}`} />;
}
