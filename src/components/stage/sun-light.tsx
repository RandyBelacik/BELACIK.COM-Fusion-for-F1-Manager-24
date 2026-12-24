"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, out, plain, shine, smooth, TAU, tint, tube, turn, word, type Pen } from "./light";
import type { Sun, SunData } from "./sun-data";

type Body = { x: number; y: number; r: number; long: number; turn: 1 | -1 };
/** Two dark discs side by side. Both begin at the top and turn towards each other. */
function bodies(p: Pen): [Body, Body] {
  const u = p.narrow ? Math.min(p.w, p.h * 1.3) : Math.min(p.h, p.w * 0.52);
  const [r, long] = p.narrow ? [u * 0.105, u * 0.125] : [u * 0.137, u * 0.18];
  const [dx, dy] = [p.look[0] * 7, p.look[1] * 5];
  return p.narrow
    ? [{ x: p.w * 0.27, y: p.h * 0.46, r, long, turn: 1 }, { x: p.w * 0.73, y: p.h * 0.5, r, long, turn: -1 }]
    : [{ x: p.w * 0.515 - dx * 0.6, y: p.h * 0.335 - dy * 0.6, r: r * 0.94, long: long * 0.94, turn: 1 }, { x: p.w * 0.83 - dx, y: p.h * 0.45 - dy, r: r * 1.1, long: long * 1.1, turn: -1 }];
}
const angle = (b: Body, sun: Sun, at: number) => -TAU / 4 + b.turn * ((at + 0.5) / sun.of) * TAU;
const most = (d: SunData) => Math.max(1, ...d.suns.flatMap((s) => s?.races.flatMap((r) => r.rays[0]?.points ?? 0) ?? []));

/** The rays of a race: the longest in the middle of its place, the others beside it to both sides. */
function rays({ c }: Pen, b: Body, sun: Sun, i: number, top: number, grow: number, only: string | null) {
  const race = sun.races[i];
  const mid = angle(b, sun, race.at);
  const wide = TAU / sun.of;
  const n = Math.max(6, race.rays.length);
  race.rays.forEach((ray, j) => {
    if (ray.color !== only) return;
    const a = mid + (Math.ceil(j / 2) * (j % 2 ? 1 : -1) * wide * 0.92) / n;
    const half = Math.max(0.0014, (wide * 0.27) / n);
    const to = b.r + b.long * (ray.points / top) * grow;
    c.moveTo(b.x + Math.cos(a - half) * b.r, b.y + Math.sin(a - half) * b.r);
    c.lineTo(b.x + Math.cos(a) * to, b.y + Math.sin(a) * to);
    c.lineTo(b.x + Math.cos(a + half) * b.r, b.y + Math.sin(a + half) * b.r);
  });
}
/** Where a thread leaves a sun, and which way. */
const root = (b: Body, sun: Sun, i: number, top: number): [number, number, number, number] => {
  const a = angle(b, sun, sun.races[i].at);
  const r = b.r + b.long * ((sun.races[i].rays[0]?.points ?? 0) / top) + 3;
  return [b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
};

function paint(p: Pen, d: SunData) {
  const { c, ink, grow } = p;
  const place = bodies(p);
  const top = most(d);
  const [A, B] = d.suns;
  // The two seasons once more, race by race, when all has come out.
  const again = grow < 1 ? -1 : (p.t / 9) % 1.25;
  shine(p);
  if (A && B) {
    const far = Math.hypot(place[1].x - place[0].x, place[1].y - place[0].y);
    const come = clamp(grow * 2.2 - 1);
    const calm = clamp(1.2 - d.links.filter((l) => l.hot).length / 60, 0.6, 1);
    d.links.forEach((l, n) => {
      const q = out(turn(come, n, d.links.length, 0.5));
      if (q <= 0) return;
      const [x0, y0, ax, ay] = root(place[0], A, l.a, top);
      const [x1, y1, bx, by] = root(place[1], B, l.b, top);
      // A thread that leaves upwards turns before it reaches the bar above the picture.
      const reach = Math.min(far * 0.2, Math.hypot(x1 - x0, y1 - y0) * 0.4);
      const pull = (y: number, up: number) => (up < 0 ? Math.min(reach, Math.max(8, (52 - y) / up)) : reach);
      const [q0, q1] = [pull(y0, ay), pull(y1, by)];
      const path = () => { c.moveTo(x0, y0); c.bezierCurveTo(x0 + ax * q0, y0 + ay * q0, x1 + bx * q1, y1 + by * q1, x1, y1); };
      const chosen = p.at === l.a || p.at === A.races.length + l.b;
      const quiet = p.at >= 0 && !chosen ? 0.25 : 1;
      c.setLineDash([far * 4 * q, far * 4]);
      if (l.hot || chosen) tube(p, path, tint(l.color, ink), chosen ? 2 : 1.4 * calm, 0.8 * calm * quiet);
      else { c.strokeStyle = ink.paper ? ink.mute : "#b3a6cc"; c.lineWidth = 0.8; c.globalAlpha = (ink.paper ? 0.5 : 0.26) * quiet; c.beginPath(); path(); c.stroke(); }
      c.setLineDash([]);
    });
  }
  place.forEach((b, side) => {
    const sun = d.suns[side];
    if (sun) {
      const colors = new Map<string | null, number>();
      sun.races.forEach((r) => r.rays.forEach((x) => colors.set(x.color, (colors.get(x.color) ?? 0) + x.points)));
      const main = [...colors].sort((x, y) => y[1] - x[1])[0]?.[0];
      halo(p, b.x, b.y, (b.r + b.long) * 1.9, tint(main, ink, ink.accent), 0.34 * smooth(grow * 2));
      for (const only of colors.keys()) {
        const col = tint(only, ink);
        const g = c.createRadialGradient(b.x, b.y, b.r * 0.98, b.x, b.y, b.r + b.long);
        g.addColorStop(0, ink.paper ? col : "#ffffff"); g.addColorStop(ink.paper ? 0.5 : 0.14, col); g.addColorStop(1, alpha(col, ink.paper ? 0.85 : 0.7));
        c.fillStyle = g; c.globalAlpha = 1;
        c.beginPath();
        sun.races.forEach((_, i) => { const f = out(turn(clamp(grow * 1.5), i, sun.races.length, 0.4)); if (f > 0) rays(p, b, sun, i, top, f, only); });
        c.fill();
        // The chosen race, and the one whose turn it is, burn once more.
        const now = p.at >= 0 ? (side ? p.at - d.suns[0]!.races.length : p.at) : -1;
        sun.races.forEach((r, i) => {
          const near = i === now ? 1 : again >= 0 && p.at < 0 ? Math.max(0, 1 - Math.abs((r.at + 0.5) / sun.of - again) * 9) : 0;
          if (near <= 0) return;
          c.globalAlpha = near * (ink.paper ? 0.6 : 0.85); c.beginPath(); rays(p, b, sun, i, top, 1 + near * 0.1, only); c.fill();
        });
      }
    }
    // The dark disc in front of its own light.
    plain(p);
    c.fillStyle = ink.bg; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
    shine(p);
    c.setLineDash(sun ? [] : [2, 7]);
    const rim = () => c.arc(b.x, b.y, b.r, 0, TAU);
    if (sun) tube(p, rim, ink.paper ? ink.fg : "#fff4fa", 1.5, 0.9 * smooth(grow * 2));
    else { c.strokeStyle = ink.mute; c.lineWidth = 1.2; c.globalAlpha = 0.8; c.beginPath(); rim(); c.stroke(); }
    c.setLineDash([]);
  });
  c.globalAlpha = 1;
  plain(p);
}

function words(p: Pen, d: SunData) {
  bodies(p).forEach((b, side) => {
    const sun = d.suns[side];
    const a = smooth(p.grow * 2.5 - 0.4);
    const label = sun?.label ?? d.empty ?? (side ? "B" : "A");
    word(p, label, b.x, b.y - (sun?.note && b.r >= 50 ? b.r * 0.2 : 0), { face: "sans", weight: 850, size: clamp(b.r * (label.length > 2 ? 0.47 : 0.8), 14, 90), align: "center", a, color: sun ? p.ink.fg : p.ink.mute });
    if (!sun?.note || b.r < 50) return;
    const size = clamp(b.r * 0.155, 11, 16);
    word(p, sun.note, b.x, b.y + b.r * 0.27, { face: "sans", weight: 700, size, align: "center", a });
    if (sun.under) word(p, sun.under, b.x, b.y + b.r * 0.27 + size * 1.25, { size: 11, align: "center", a, color: p.ink.mute });
  });
}

function hit(x: number, y: number, w: number, h: number, d: SunData) {
  const place = bodies({ w, h, narrow: w < 720, look: [0, 0] } as unknown as Pen);
  for (const side of [0, 1]) {
    const [b, sun] = [place[side], d.suns[side]];
    if (!sun) continue;
    const r = Math.hypot(x - b.x, y - b.y);
    if (r < b.r * 0.72 || r > b.r + b.long * 1.15) continue;
    const turned = ((((Math.atan2(y - b.y, x - b.x) + TAU / 4) * b.turn) / TAU) % 1 + 1) % 1;
    const i = sun.races.findIndex((q) => q.at === Math.floor(turned * sun.of));
    if (i >= 0) return i + (side ? (d.suns[0]?.races.length ?? 0) : 0);
  }
  return -1;
}

const art: Art<SunData> = { paint, words, hit, alive: true, takes: 2.6, rest: 10.8, bloom: 0.55 };

/** Two seasons or two careers as two dark suns: every ray is what a driver brought home from a weekend, in the colour of the constructor. */
export function SunLight({ data, label, links }: { data: SunData; label: string; /** Races have a page of their own. */ links?: boolean }) {
  const of = (i: number) => { const n = data.suns[0]?.races.length ?? 0; return i < n ? data.suns[0]?.races[i] : data.suns[1]?.races[i - n]; };
  return <Light data={data} art={art} label={label} says={(i) => { const r = of(i); return r ? `${r.name}${r.winner ? `, won by ${r.winner}` : ""}` : ""; }} href={links ? (i) => of(i)?.href ?? null : undefined} />;
}
