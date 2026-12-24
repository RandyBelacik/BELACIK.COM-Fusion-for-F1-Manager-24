"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, tube, word, type Pen } from "./light";

export type FilmCar = { from: number | null; to: number | null; points: number; /** Not classified. */ out: boolean };
/** A weekend on the film, the oldest first. One that has not been run is a frame without a picture. */
export type FilmFrame = { no: number; code: string; name: string; date: string | null; href: string | null; run: boolean; points: number; cars: FilmCar[] };
export type FilmData = { frames: FilmFrame[]; color: string | null; /** Cars in the largest field. */ field: number; most: number };

type Place = { i: number; facing: number; deep: number; q: (u: number, v: number) => [number, number, number] };

/** The film stands upright on a coil that rises towards the past. What is still to come runs off to the right. */
function lay(p: Pick<Pen, "w" | "h" | "narrow" | "look" | "t" | "grow">, d: FilmData): Place[] {
  const run = d.frames.filter((f) => f.run).length;
  const back = Math.max(1, run);
  const turns = Math.min((back * 0.5) / TAU, 2.6 + back / 90);
  const slim = (k: number) => 1 - 0.085 * k; // radius after k turns
  const wide = Math.min(0.5, (turns * TAU * slim(turns / 2)) / back);
  const tall = wide * 0.84;
  const rise = tall * 1.16;
  const all = rise * Math.max(0, turns - 0.5) + tall;
  const open = out(p.grow);
  const zoom = (p.narrow ? Math.min(p.w * 0.33, p.h * 0.52) : Math.min(p.h * 0.48, p.w * 0.225)) * Math.min(1, 1.02 / all);
  const see = eyeOf({ yaw: p.look[0] * 0.09, pitch: 0.24 + p.look[1] * 0.05, far: 3.6, zoom, x: p.narrow ? p.w * 0.47 : p.w * 0.71, y: p.narrow ? p.h * 0.5 : p.h * 0.41 });
  const newest = 0.62 + (1 - open) * 2.4 + Math.sin(p.t * 0.11) * 0.05;
  const step = wide; // radians at radius 1
  /** `s` frames before the newest edge of the exposed film; negative is still to come. */
  const spot = (s: number): [number, number, number] => {
    if (s < 0) { const x = -s * wide; return [Math.sin(newest) + Math.cos(newest) * x + 0.05 * x * x, -all / 2 + tall / 2 - 0.045 * x, Math.cos(newest) - Math.sin(newest) * x + 0.2 * x * x]; }
    let a = 0;
    // The radius shrinks with every turn, so the angle of a frame grows a little.
    const k = (s * step) / TAU;
    a = (s * step) / slim(k / 2);
    const r = slim(a / TAU);
    return [r * Math.sin(newest - a), -all / 2 + tall / 2 + (rise * a) / TAU, r * Math.cos(newest - a)];
  };
  return d.frames.map((f, i): Place => {
    const s = run - 1 - i; // frames after it that have been run
    const q = (u: number, v: number) => { const [x, y, z] = spot(s + 1 - u); return see(x, y + tall * (0.5 - v), z); };
    const [l, r] = [spot(s + 1), spot(s)];
    return { i, q, facing: Math.sin(Math.atan2(r[0] - l[0], 0.0001)) * clamp(Math.abs(r[0] - l[0]) / wide), deep: (l[2] + r[2]) / 2 };
  });
}
const corners = (q: Place["q"], u0: number, u1: number, v0: number, v1: number, n = 4) => {
  const pts: [number, number][] = [];
  for (let k = 0; k <= n; k++) { const [x, y] = q(mix(u0, u1, k / n), v0); pts.push([x, y]); }
  for (let k = n; k >= 0; k--) { const [x, y] = q(mix(u0, u1, k / n), v1); pts.push([x, y]); }
  return pts;
};
const trace = (c: CanvasRenderingContext2D, pts: [number, number][]) => { pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

function paint(p: Pen, d: FilmData) {
  const { c, ink, grow } = p;
  const col = tint(d.color, ink, ink.accent);
  const run = d.frames.filter((f) => f.run).length;
  const places = lay(p, d).sort((a, b) => a.deep - b.deep);
  // The light behind the film goes from the first weekend to the newest, then rests there.
  const lamp = grow < 1 ? run * smooth(grow) : ((p.t / Math.max(9, run * 0.45)) % 1.3) * run;
  const gate = lamp >= run ? run - 1 : lamp;
  shine(p);
  halo(p, p.narrow ? p.w * 0.47 : p.w * 0.69, p.narrow ? p.h * 0.5 : p.h * 0.42, Math.min(p.w, p.h) * 0.75, col, 0.15 * smooth(grow * 2));
  for (const { i, q, facing, deep } of places) {
    const f = d.frames[i];
    const mid = q(0.5, 0.5);
    if (mid[0] < -160 || mid[0] > p.w + 200) continue;
    const near = clamp((deep + 1.1) / 2.1);
    const lit = mix(0.26, 1, near ** 1.2) * smooth(grow * 3 - (1 - i / Math.max(1, d.frames.length)));
    if (lit <= 0.01) continue;
    const there = f.run ? Math.max(0, 1 - Math.abs(i - gate) * 0.7) : 0;
    const chosen = p.at === i;
    const film = corners(q, 0, 1, 0, 1);
    plain(p);
    c.fillStyle = ink.paper ? alpha(ink.bg, 0.86) : `rgba(9, 6, 14, ${mix(0.62, 0.9, near)})`;
    c.beginPath(); trace(c, film); c.fill();
    shine(p);
    // Edges and perforation.
    c.strokeStyle = ink.paper ? ink.fg : "#cbbfe0";
    c.lineWidth = 0.9; c.globalAlpha = lit * (ink.paper ? 0.55 : 0.4);
    c.beginPath();
    for (const v of [0, 1]) for (let k = 0; k <= 4; k++) { const [x, y] = q(k / 4, v); if (k) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke();
    c.fillStyle = ink.paper ? ink.fg : f.run ? "#efe6ff" : "#a79bbd";
    c.globalAlpha = lit * (ink.paper ? 0.5 : f.run ? 0.42 + 0.4 * there : 0.2);
    c.beginPath();
    for (let k = 0; k < 6; k++) for (const v of [0.035, 0.895]) trace(c, corners(q, (k + 0.28) / 6, (k + 0.72) / 6, v, v + 0.07, 1));
    c.fill();
    // The picture: as bright as the weekend was good.
    const win = corners(q, 0.045, 0.955, 0.275, 0.855);
    c.beginPath(); trace(c, win);
    if (f.run) {
      const good = d.most > 0 ? f.points / d.most : 0;
      const [a, b] = [q(0.045, 0.5), q(0.955, 0.5)];
      const g = c.createLinearGradient(a[0], a[1], b[0] === a[0] ? a[0] + 1 : b[0], b[1]);
      g.addColorStop(0, alpha(col, 0.05 + good * 0.26)); g.addColorStop(1, alpha(col, 0.1 + good * 0.72));
      c.globalAlpha = lit * (1 + there * 0.6) * (ink.paper ? 0.75 : 0.62);
      c.fillStyle = g; c.fill();
    }
    c.strokeStyle = chosen ? ink.fg : ink.paper ? ink.mute : "#8d80a6"; c.lineWidth = chosen ? 2 : 0.7; c.globalAlpha = lit * (chosen ? 1 : f.run ? 0.5 : 0.35);
    c.stroke();
    if (!f.run) continue;
    const at = (place: number) => 0.335 + 0.46 * ((place - 1) / Math.max(1, d.field - 1));
    const thick = Math.max(0.7, 2 * mid[2] * clamp(facing < 0 ? 0.55 : 1));
    for (const car of f.cars) {
      const good = car.points > 0;
      const heat = (good ? 1 : 0.42) * lit * (1 + there * 0.4);
      const v0 = car.from ?? car.to;
      if (v0 == null) continue;
      const v1 = car.out ? v0 : (car.to ?? v0);
      const [u0, u1] = car.from == null ? [0.74, 0.9] : [0.1, car.out ? 0.52 : 0.9];
      const path = () => { for (let k = 0; k <= 9; k++) { const [x, y] = q(mix(u0, u1, k / 9), mix(at(v0), at(v1), smooth(k / 9))); if (k) c.lineTo(x, y); else c.moveTo(x, y); } };
      tube(p, path, car.out ? (ink.paper ? "#b8391a" : "#ff6a3c") : good && !ink.paper ? "#ffffff" : col, thick * (good ? 1.25 : 0.9), clamp(heat, 0, 1));
      const [x, y] = q(u1, at(v1));
      if (good || car.out) halo(p, x, y, thick * (good ? 7 : 5), car.out ? "#ff6a3c" : ink.paper ? col : "#ffffff", 0.75 * clamp(heat, 0, 1));
    }
  }
  c.globalAlpha = 1;
  plain(p);
}

function words(p: Pen, d: FilmData) {
  const { c, ink } = p;
  const a0 = smooth(p.grow * 3 - 2);
  if (a0 <= 0) return;
  for (const { i, q, facing } of lay(p, d)) {
    if (facing < 0.5) continue;
    const f = d.frames[i];
    // The plane of the frame: one unit is a pixel at the middle of the scene.
    const [o, r, b] = [q(0.09, 0.27), q(0.2, 0.27), q(0.09, 0.38)];
    const [w, h] = [Math.hypot(r[0] - o[0], r[1] - o[1]) / 0.11, Math.hypot(b[0] - o[0], b[1] - o[1]) / 0.11];
    if (w < 58 || h < 50 || o[0] > p.w - 20) continue;
    const size = Math.max(11, h * 0.088);
    const put = (text: string, u: number, v: number, big: number, align: CanvasTextAlign, face: "mono" | "sans", weight: number, color: string) => {
      const [x, y] = q(u, v);
      const [x1, y1] = q(u + 0.06, v);
      const [x2, y2] = q(u, v + 0.06);
      c.save();
      c.transform((x1 - x) / (0.06 * w), (y1 - y) / (0.06 * w), (x2 - x) / (0.06 * h), (y2 - y) / (0.06 * h), x, y);
      word(p, text, 0, 0, { size: big, align, face, weight, a: a0 * clamp((facing - 0.5) * 4), color });
      c.restore();
    };
    const color = p.at < 0 || p.at === i ? ink.fg : ink.mute;
    put(w > 84 ? `${f.no} ${f.code}` : f.code, 0.05, 0.2, size, "left", "mono", 700, f.run ? color : ink.mute);
    if (f.run && w > 74) put(String(f.points), 0.95, 0.2, Math.max(12, h * 0.105), "right", "sans", 850, color);
  }
}

const inside = (pts: [number, number][], x: number, y: number) => {
  let yes = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if (pts[i][1] > y !== pts[j][1] > y && x < ((pts[j][0] - pts[i][0]) * (y - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) yes = !yes;
  return yes;
};
function hit(x: number, y: number, w: number, h: number, d: FilmData) {
  const list = lay({ w, h, narrow: w < 720, look: [0, 0], t: 0, grow: 1 }, d).sort((a, b) => b.deep - a.deep);
  return list.find((f) => inside(corners(f.q, 0, 1, 0, 1, 2), x, y))?.i ?? -1;
}

const art: Art<FilmData> = { paint, words, hit, alive: true, takes: 2.8, rest: 400, bloom: 0.5 };

/** The weekends of one constructor as a film: both cars from their place on the grid to the place at the flag, lit by the points. */
export function FilmLight({ data, label }: { data: FilmData; label: string }) {
  return <Light data={data} art={art} label={label} href={(i) => data.frames[i]?.href ?? null} says={(i) => {
    const f = data.frames[i];
    if (!f) return "";
    if (!f.run) return `${f.name}, still to come`;
    const cars = f.cars.map((c) => `${c.from == null ? "" : `P${c.from} to `}${c.out ? "out" : c.to == null ? "—" : `P${c.to}`}`).join(", ");
    return `${f.name}${cars ? `: ${cars}` : ""}, ${f.points} ${f.points === 1 ? "point" : "points"}`;
  }} />;
}
