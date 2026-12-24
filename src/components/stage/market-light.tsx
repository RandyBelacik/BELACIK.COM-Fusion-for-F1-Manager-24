"use client";

import { fmtMoney } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, plain, shine, smooth, TAU, tint, turn, word, type Pen } from "./light";
import { hush, mark, nearest, type Spot } from "./ops";

/** One contract: the driver, the mean of the attributes and the salary of a year. */
export type Lamp = { id: number; name: string; short: string; team: string; color: string | null; mean: number; salary: number | null; until: number };
export type MarketLightData = { lamps: Lamp[] };

type Place = { x: number; y: number; z: number; i: number; size: number };
type Room = { places: Place[]; rows: { year: number; z: number; from: number; count: number }[]; named: number[] };
const rooms = new WeakMap<MarketLightData, Room>();
/** Where every lamp hangs: a chandelier for each year, the first to end in front; in the middle of it the best rated. */
function room(d: MarketLightData): Room {
  const known = rooms.get(d);
  if (known) return known;
  const means = d.lamps.map((l) => l.mean);
  const [lo, hi] = [Math.min(...means), Math.max(...means)];
  const top = Math.max(1, ...d.lamps.map((l) => l.salary ?? 0));
  const years = [...new Set(d.lamps.map((l) => l.until))].sort((a, b) => a - b);
  const most = Math.max(...years.map((y) => d.lamps.filter((l) => l.until === y).length));
  const step = Math.min(0.2, 2.9 / Math.max(1, most - 1));
  const gap = Math.min(1.3, 4 / Math.max(1, years.length - 1));
  const places: Place[] = [];
  const rows = years.map((year, r) => {
    const mine = d.lamps.map((l, i) => ({ l, i })).filter((q) => q.l.until === year).sort((a, b) => b.l.mean - a.l.mean);
    // A year with few contracts hangs a little wider, so that its lamps can be told apart.
    const wide = Math.max(step, Math.min(0.17, 1.5 / Math.max(1, mine.length - 1)));
    const z = 0.55 - r * gap;
    // The first in the middle, the next to its right and left in turn.
    mine.forEach(({ l, i }, n) => places.push({ x: (n % 2 ? 1 : -1) * Math.ceil(n / 2) * wide, y: mix(1.36, 0.42, hi > lo ? (l.mean - lo) / (hi - lo) : 0.5), z, i, size: Math.sqrt(Math.max(0, l.salary ?? 0) / top) }));
    return { year, z, from: -Math.ceil((mine.length - 1) / 2) * wide, count: mine.length };
  });
  const named = [...places].sort((a, b) => b.size - a.size).slice(0, 5).map((q) => q.i);
  const made = { places: places.sort((a, b) => a.z - b.z || a.x - b.x), rows, named };
  rooms.set(d, made);
  return made;
}

const viewOf = (p: Pen) => eyeOf({
  yaw: -0.5 + p.look[0] * 0.06 + Math.sin(p.t * 0.11) * 0.02, pitch: 0.2 + p.look[1] * 0.03, far: 4.6,
  zoom: p.narrow ? p.w * 0.27 : Math.min(p.w * 0.215, p.h * 0.55), x: p.w * (p.narrow ? 0.42 : 0.655), y: p.h * (p.narrow ? 0.76 : 0.765),
});
/** The way a lamp comes down and settles. */
const drop = (x: number) => (x <= 0 ? 0 : 1 - Math.exp(-5.2 * x) * Math.cos(x * 7));

function lampAt(p: Pen, eye: ReturnType<typeof viewOf>, q: Place, n: number): { head: [number, number, number]; roof: [number, number, number]; under: [number, number, number]; come: number } {
  const come = turn(p.grow, 1.7 - Math.abs(q.x), 1.7, 0.6);
  const sway = Math.sin(p.t * 0.8 + q.i * 1.7) * 0.006 * (p.at === q.i ? 4 : 1);
  const y = mix(2.3, q.y, n > 0 ? drop(come) : 1);
  return { head: eye(q.x + sway, y, q.z), roof: eye(q.x, 2.3, q.z), under: eye(q.x + sway, 0, q.z), come };
}

const radius = (p: Pen, q: Place, k: number) => (1.4 + 7.5 * q.size) * k * (p.narrow ? 0.62 : 1);
/** The burning end of a line. */
function head({ c, ink }: Pen, x: number, y: number, r: number, col: string, a: number, white = true) {
  c.globalAlpha = a;
  c.fillStyle = ink.paper || !white ? col : "#ffffff";
  c.beginPath(); c.ellipse(x, y, r * (ink.paper ? 0.95 : 0.72), r * (ink.paper ? 1.25 : 1.05), 0, 0, TAU); c.fill();
}

function paint(p: Pen, d: MarketLightData) {
  const { c, ink, grow } = p;
  const { places, rows } = room(d);
  const eye = viewOf(p);
  const spot: Spot[] = [];
  shine(p);
  // The floor: one line under every row, so that the depth can be read.
  for (const r of rows) {
    const [a, b] = [eye(-3.4, 0, r.z), eye(3.4, 0, r.z)];
    c.strokeStyle = ink.line; c.lineWidth = 1; c.globalAlpha = 0.5 * smooth(grow * 3) * Math.min(1, a[2]);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  for (const q of places) {
    const l = d.lamps[q.i];
    const col = tint(l.color, ink);
    const { head: [x, y, k], roof, under, come } = lampAt(p, eye, q, grow < 1 ? 1 : 0);
    if (come <= 0) continue;
    const hot = p.at === q.i;
    const near = p.at < 0 || hot ? 1 : 0.4;
    const fog = clamp(k ** 1.5, 0.25, 1.1);
    const lit = smooth(come * 2.4 - 1.1);
    spot.push([x, y, q.i]);
    // The line it hangs on takes the light of its lamp.
    const g = c.createLinearGradient(0, roof[1], 0, y);
    g.addColorStop(0, alpha(col, 0.04)); g.addColorStop(0.55, alpha(col, 0.22)); g.addColorStop(1, col);
    c.strokeStyle = g; c.lineWidth = (hot ? 1.8 : 0.9) * Math.max(0.7, k); c.globalAlpha = (ink.paper ? 0.75 : 0.55) * near * fog;
    c.beginPath(); c.moveTo(roof[0], roof[1]); c.lineTo(x, y); c.stroke();
    const r = radius(p, q, k);
    // Its pool of light on the floor.
    if (!ink.paper) { c.save(); c.translate(under[0], under[1]); c.scale(1, 0.24); halo(p, 0, 0, (30 + 130 * q.size) * k, col, 0.34 * lit * near * fog * (0.2 + q.size)); c.restore(); }
    if (ink.paper) { head(p, x, y, r, col, (0.35 + 0.6 * lit) * near * Math.min(1, fog)); continue; }
    halo(p, x, y, (r * 7 + 60 * q.size ** 2 * k) * (p.narrow ? 0.6 : 1), col, (0.16 + 0.6 * q.size) * lit * near * fog * (p.narrow ? 0.6 : 1));
    halo(p, x, y, r * 2.4, col, 0.9 * lit * near * fog);
    head(p, x, y, r, col, Math.min(1, (0.55 + 0.6 * q.size) * near * fog) * Math.max(0.35, lit), q.size > 0.12 || hot);
  }
  c.globalAlpha = 1;
  plain(p);
  mark(d, spot);
}

function words(p: Pen, d: MarketLightData) {
  const { ink } = p;
  const { places, rows, named } = room(d);
  const eye = viewOf(p);
  const a = smooth(p.grow * 3 - 2);
  const show = p.at >= 0 ? [p.at] : p.narrow ? named.slice(0, 1) : named;
  /** What is written already: the middle of it, half its width and half its height. */
  const taken: [number, number, number, number][] = [];
  const free = (x: number, y: number, w: number, h: number) => !taken.some(([tx, ty, tw, th]) => Math.abs(tx - x) < tw + w && Math.abs(ty - y) < th + h);
  for (const i of show) {
    const q = places.find((z) => z.i === i)!;
    const l = d.lamps[i];
    const { head: [x, y, k] } = lampAt(p, eye, q, 0);
    const wide = Math.max(28, l.short.length * 4.8);
    const at = clamp(x, wide + 6, p.w - wide - 6);
    // Under its lamp, and lower until it stands free.
    let low = y + (3 + 9 * q.size) * k + 25;
    while (!free(at, low, wide, 16) && low < p.h) low += 3;
    taken.push([at, low, wide, 16]);
    hush(p, at, low, wide * 2 + 34, 44, a);
    word(p, l.short, at, low - 7, { face: "sans", weight: 800, size: 13, align: "center", a });
    word(p, fmtMoney(l.salary), at, low + 8, { size: 11, color: ink.mute, align: "center", a });
    // The dark place behind a name must not put out its lamp.
    const [col, r] = [tint(l.color, ink), radius(p, q, k)];
    shine(p);
    if (!ink.paper) { halo(p, x, y, r * 6, col, 0.55 * a); halo(p, x, y, r * 2.4, col, 0.8 * a); }
    head(p, x, y, r, col, a);
    plain(p);
  }
  // The year stands on the floor line of its row, moved along it until it is free.
  for (const r of rows) {
    const size = (k: number) => Math.max(12, (p.narrow ? 16 : 27) * k);
    for (let n = 0; n < 40; n++) {
      const [x, y, k] = eye((n % 2 ? -1 : 1) * Math.ceil(n / 2) * 0.12, 0, r.z);
      const s = size(k);
      if (x < p.w * (p.narrow ? 0.06 : 0.52) || x > p.w - s * 1.6 || !free(x, y, s * 1.5, s * 0.6)) continue;
      taken.push([x, y, s * 1.5, s * 0.6]);
      hush(p, x, y, s * 4, s * 1.6, a * 0.8);
      word(p, String(r.year), x, y, { face: "sans", weight: 850, size: s, align: "center", a: a * clamp(k * 0.9, 0.6, 0.95) });
      break;
    }
  }
}

const art: Art<MarketLightData> = { paint, words, hit: (x, y, _w, _h, d) => nearest(d, x, y, 26), alive: true, takes: 2.6, rest: 0, bloom: 0.6 };

/** Every contract as a lamp in a dark hall. */
export function MarketLight({ data, label }: { data: MarketLightData; label: string }) {
  const says = (i: number) => { const l = data.lamps[i]; return `${l.name}, ${l.team}: ${l.salary == null ? "salary not stored" : `${fmtMoney(l.salary)} a year`} until ${l.until}, mean of attributes ${l.mean.toFixed(1)}`; };
  return <Light data={data} art={art} label={label} says={says} href={(i) => `/drivers/${data.lamps[i].id}?tab=contract`} />;
}
