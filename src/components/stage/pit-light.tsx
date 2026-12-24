"use client";

import { fmtSeconds } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, word, type Pen } from "./light";
import { mark, nearest, type Spot } from "./ops";

/** One crew: the median of its usual stops in milliseconds, its fastest, and how many usual stops there are. */
export type PitLane = { id: number; name: string; short: string; color: string | null; own: boolean; median: number; best: number; stops: number };
export type PitLightData = { /** The fastest first. */ lanes: PitLane[] };

/** How much farther away the start is than the finish. */
const FAR = 4.4;
/** Seconds: before the first release, and how long the finished picture stands. */
const [WAIT, HOLD] = [0.9, 3.6];

function strip(p: Pen, d: PitLightData) {
  const { w, h, narrow } = p;
  const n = d.lanes.length;
  const [vx, vy] = [w * (narrow ? -0.12 : 0.13) - p.look[0] * 18, h * (narrow ? 0.42 : 0.33) + Math.sin(p.t * 0.2) * 3 - p.look[1] * 12];
  const x1 = w * (narrow ? 0.6 : 0.785);
  const [y0, y1] = narrow ? [28, h * 0.67] : [h * 0.17, h * 0.79];
  const end = (i: number) => (n > 1 ? mix(y0, y1, i / (n - 1)) : (y0 + y1) / 2);
  /** Where a crew is after a share of its stop, and how near that is. */
  const at = (i: number, u: number): [number, number, number] => { const s = 1 + (1 - u) * (FAR - 1); return [vx + (x1 - vx) / s, vy + (end(i) - vy) / s, 1 / s]; };
  return { at, end, x1, y0, y1, gap: n > 1 ? (y1 - y0) / (n - 1) : 60 };
}
/** Seconds since the crews were let go; a still picture stands at the moment the fastest one is done. */
function clock(p: Pen, d: PitLightData): { run: number; fade: number; first: number; last: number } {
  const times = d.lanes.map((l) => l.median / 1000);
  const [first, last] = [Math.min(...times), Math.max(...times)];
  if (p.t < 0) return { run: first, fade: 1, first, last };
  const round = last + HOLD;
  const t = p.t - WAIT;
  const run = t < 0 ? 0 : t % round;
  return { run, fade: t > round - 0.5 ? 1 - smooth((run - (round - 0.5)) / 0.5) : 1, first, last };
}

/** Light along a lane, thin and dim at its end, drawn out to a point at the head. */
function needle(p: Pen, lane: (u: number) => [number, number, number], from: number, to: number, color: string, wide: number, a: number) {
  if (to - from < 0.002 || a <= 0) return;
  const { c } = p;
  const [x0, y0, k0] = lane(from);
  const [xb, yb, kb] = lane(mix(from, to, 0.93));
  const [x1, y1] = lane(to);
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, alpha(color, 0)); g.addColorStop(0.5, alpha(color, 0.3)); g.addColorStop(0.85, color); g.addColorStop(1, color);
  c.fillStyle = g; c.globalAlpha = a;
  const [w0, w1] = [(wide * k0) / 4, (wide * kb) / 2];
  c.beginPath(); c.moveTo(x0, y0 - w0); c.lineTo(xb, yb - w1); c.quadraticCurveTo(mix(xb, x1, 0.6), mix(yb, y1, 0.6) - w1, x1, y1); c.quadraticCurveTo(mix(xb, x1, 0.6), mix(yb, y1, 0.6) + w1, xb, yb + w1); c.lineTo(x0, y0 + w0); c.closePath(); c.fill();
}

function paint(p: Pen, d: PitLightData) {
  const { c, ink } = p;
  const v = strip(p, d);
  const { run, fade, first } = clock(p, d);
  const come = out(p.grow);
  const spot: Spot[] = [];
  const thick = Math.min(1, v.gap / 36);
  shine(p);
  // The lanes, laid out from the far end, with a cross-line at every tenth of a stop.
  const lines = c.createLinearGradient(v.at(0, 0)[0], 0, v.x1, 0);
  lines.addColorStop(0, alpha(ink.line, 0.2)); lines.addColorStop(1, ink.line);
  c.strokeStyle = lines; c.lineWidth = 1; c.lineCap = "butt";
  d.lanes.forEach((_, i) => { const [a, b] = [v.at(i, 0), v.at(i, come)]; c.globalAlpha = 0.9; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); });
  for (let u = 0; u < come; u += 0.1) { const [a, b] = [v.at(0, u), v.at(d.lanes.length - 1, u)]; c.globalAlpha = 0.35 * a[2]; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
  // The finish: a blade of light across every lane.
  const [t, b] = [v.y0 - v.gap * 0.6, v.y1 + v.gap * 0.6];
  const cut = c.createLinearGradient(0, t, 0, b);
  cut.addColorStop(0, alpha(ink.fg, 0)); cut.addColorStop(0.12, ink.fg); cut.addColorStop(0.88, ink.fg); cut.addColorStop(1, alpha(ink.fg, 0));
  c.strokeStyle = cut;
  for (const [wide, a] of ink.paper ? [[1.4, 0.8]] : [[16, 0.04], [5, 0.08], [1.4, 0.9]]) { c.lineWidth = wide; c.globalAlpha = a * smooth(p.grow * 2 - 0.8); c.beginPath(); c.moveTo(v.x1, t); c.lineTo(v.x1, b); c.stroke(); }
  d.lanes.forEach((l, i) => {
    const col = tint(l.color, ink);
    const time = l.median / 1000;
    const u = clamp(run / time);
    const lane = (x: number) => v.at(i, x);
    const near = p.at < 0 || p.at === i ? 1 : 0.25;
    const a = fade * near * smooth(p.grow * 3);
    const [x, y, k] = lane(u);
    spot.push([x, y, i], [v.x1 + 60, v.end(i), i], [v.x1 + 140, v.end(i), i]);
    if (u > 0) {
      // Once it is through, its light sinks and the times take over.
      const rest = run > time ? mix(1, 0.5, smooth((run - time) * 0.9)) : 1;
      const from = Math.max(0, u - 0.85);
      const wide = (l.own ? 17 : 13) * thick;
      if (ink.paper) needle(p, lane, from, u, col, wide * 0.8, a);
      else {
        needle(p, lane, from, u, col, wide * 3, 0.12 * a * rest);
        needle(p, lane, from, u, col, wide * 1.4, 0.34 * a * rest);
        needle(p, lane, from, u, col, wide * 0.7, 0.95 * a * rest);
        needle(p, lane, Math.max(from, u - 0.5), u, "#ffffff", wide * 0.36, a * rest);
        // A flare drawn out along the lane where the light is.
        c.save(); c.translate(x, y); c.scale(3.2, 1);
        halo(p, 0, 0, 13 * k * thick + 3, col, 0.8 * a * rest);
        halo(p, 0, 0, 5 * k * thick + 1.5, "#ffffff", 0.8 * a * rest);
        c.restore();
      }
    }
    // Where it was as the fastest crew finished stays on the lane.
    if (run > first && l.median / 1000 > first) {
      const [mx, my, mk] = lane(first / time);
      c.globalAlpha = 0.9 * a * smooth((run - first) * 4); c.strokeStyle = ink.fg; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(mx, my - 9 * mk * thick); c.lineTo(mx, my + 9 * mk * thick); c.stroke();
    }
  });
  c.globalAlpha = 1;
  plain(p);
  mark(d, spot);
}

function words(p: Pen, d: PitLightData) {
  const { ink, narrow } = p;
  const v = strip(p, d);
  const { run, fade, last } = clock(p, d);
  const gap = narrow ? 12 : 22;
  d.lanes.forEach((l, i) => {
    const y = v.end(i);
    const near = p.at < 0 || p.at === i ? 1 : 0.35;
    const a = smooth(p.grow * 2 - 0.6) * near;
    const time = l.median / 1000;
    const done = p.t < 0 ? 1 : run >= time ? smooth((run - time) * 6 + 0.3) * fade : 0;
    word(p, time.toFixed(2), v.x1 + gap, y, { size: narrow ? 11 : l.own ? 20 : 17, face: "sans", weight: 800, a: a * mix(0.28, 1, done) });
    const x = v.x1 + gap + (narrow ? 34 : 66);
    p.c.globalAlpha = a; p.c.fillStyle = tint(l.color, ink); p.c.fillRect(x, y - (narrow ? 5 : 7), 3, narrow ? 10 : 14); p.c.globalAlpha = 1;
    word(p, l.short, x + 9, y + 0.5, { size: narrow ? 11 : 12.5, face: "sans", weight: l.own ? 800 : 550, a: a * mix(0.72, 1, done) });
  });
  if (!narrow) word(p, `${Math.min(run, last).toFixed(2)} s`, v.x1 - 12, v.y0 - v.gap * 0.7, { size: 13, color: ink.fg, align: "right", a: smooth(p.grow * 2 - 0.6) * fade });
}

const art: Art<PitLightData> = { paint, words, hit: (x, y, _w, _h, d) => nearest(d, x, y, 34), alive: true, takes: 0.9, rest: -1, bloom: 0.55 };

/** The usual stop of every crew, run in real time towards the finish. */
export function PitLight({ data, label }: { data: PitLightData; label: string }) {
  const says = (i: number) => { const l = data.lanes[i]; return `${l.name}: median ${fmtSeconds(l.median, 2)} of ${l.stops} ${l.stops === 1 ? "stop" : "stops"}, fastest ${fmtSeconds(l.best, 2)}`; };
  return <Light data={data} art={art} label={label} says={says} href={(i) => `/teams/${data.lanes[i].id}?tab=car`} />;
}
