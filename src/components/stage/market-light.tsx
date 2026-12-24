"use client";

import { fmtMoney } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, word, type Pen } from "./light";
import { hush, mark, nearest, type Spot } from "./ops";
import "./stage-people.css";

/** One contract: the driver, the mean of the attributes and the salary of a year. */
export type Lamp = { id: number; name: string; short: string; team: string; color: string | null; mean: number; salary: number | null; until: number };
export type MarketLightData = { lamps: Lamp[] };

type Place = { /** Place in its band, -1 to 1. */ x: number; i: number; /** Share of the highest salary, as an area. */ size: number };
type Room = { bands: { year: number; from: number; to: number; places: Place[] }[]; lo: number; hi: number; order: number[] };
const rooms = new WeakMap<MarketLightData, Room>();
/** A band for each year a contract ends, as wide as it has drivers; the best rated stands in the middle of it. */
function room(d: MarketLightData): Room {
  const known = rooms.get(d);
  if (known) return known;
  const means = d.lamps.map((l) => l.mean);
  const [lo, hi] = [Math.floor(Math.min(...means) / 5) * 5, Math.ceil(Math.max(...means) / 5) * 5];
  const top = Math.max(1, ...d.lamps.map((l) => l.salary ?? 0));
  const years = [...new Set(d.lamps.map((l) => l.until))].sort((a, b) => a - b);
  const sizes = years.map((y) => 15 + d.lamps.filter((l) => l.until === y).length);
  const all = sizes.reduce((a, b) => a + b, 0);
  let run = 0;
  const bands = years.map((year, r) => {
    const mine = d.lamps.map((l, i) => ({ l, i })).filter((q) => q.l.until === year).sort((a, b) => b.l.mean - a.l.mean);
    const half = Math.max(1, Math.ceil((mine.length - 1) / 2));
    const places = mine.map(({ l, i }, n) => ({ x: ((n % 2 ? 1 : -1) * Math.ceil(n / 2)) / half, i, size: Math.sqrt(Math.max(0, l.salary ?? 0) / top) }));
    const from = run / all;
    run += sizes[r];
    return { year, from, to: run / all, places };
  });
  // Named are the three best rated, then the best rated and the best paid in turn.
  const by = (f: (l: Lamp) => number) => d.lamps.map((_, i) => i).sort((a, b) => f(d.lamps[b]) - f(d.lamps[a]));
  const [rated, paid] = [by((l) => l.mean), by((l) => l.salary ?? 0)];
  const order = [...new Set([...rated.slice(0, 3), ...rated.flatMap((i, n) => [i, paid[n]])])].slice(0, 40);
  const made = { bands, lo, hi: Math.max(hi, lo + 5), order };
  rooms.set(d, made);
  return made;
}

/** Where a band, a place in it and a mean stand. Height means the same everywhere in the picture. */
function scene(p: Pen, r: Room) {
  const [left, right] = p.narrow ? [0.09 * p.w, 0.97 * p.w] : [0.455 * p.w, 0.985 * p.w];
  const [top, foot] = p.narrow ? [0.24 * p.h, 0.86 * p.h] : [Math.max(112, 0.23 * p.h), 0.8 * p.h];
  const x = (b: Room["bands"][number], at: number) => { const [a, z] = [mix(left, right, b.from), mix(left, right, b.to)]; return mix(a, z, 0.5 + at * 0.33) + p.look[0] * 3; };
  const y = (mean: number) => mix(foot, top, (mean - r.lo) / (r.hi - r.lo));
  return { left, right, top, foot, x, y };
}

function paint(p: Pen, d: MarketLightData) {
  const { c, ink, grow } = p;
  const r = room(d);
  const s = scene(p, r);
  const spot: Spot[] = [];
  shine(p);
  c.lineCap = "round";
  // The scale: a line for every ten.
  for (let v = Math.ceil(r.lo / 10) * 10; v <= r.hi; v += 10) {
    c.globalAlpha = 0.55 * smooth(grow * 3); c.strokeStyle = ink.line; c.lineWidth = 1;
    c.beginPath(); c.moveTo(s.left - 10, s.y(v)); c.lineTo(s.right + 8, s.y(v)); c.stroke();
  }
  r.bands.forEach((b, n) => {
    for (const q of b.places) {
      const l = d.lamps[q.i];
      const col = tint(l.color, ink);
      const come = out(clamp(grow * 1.7 - n * 0.12 - Math.abs(q.x) * 0.35));
      if (come <= 0) continue;
      const hot = p.at === q.i;
      const near = p.at < 0 || hot ? 1 : 0.25;
      const x = s.x(b, q.x);
      const y = mix(s.foot, s.y(l.mean), come);
      spot.push([x, y, q.i]);
      const wide = mix(1.1, p.narrow ? 4 : 8, q.size);
      const g = c.createLinearGradient(0, s.foot, 0, y);
      g.addColorStop(0, alpha(col, 0)); g.addColorStop(0.5, alpha(col, 0.18 + 0.2 * q.size)); g.addColorStop(1, alpha(col, 0.55 + 0.45 * q.size));
      c.strokeStyle = g;
      if (!ink.paper && q.size > 0.2) { c.globalAlpha = 0.16 * near; c.lineWidth = wide * 4; c.beginPath(); c.moveTo(x, s.foot); c.lineTo(x, y); c.stroke(); }
      c.globalAlpha = near; c.lineWidth = wide * (hot ? 1.4 : 1);
      c.beginPath(); c.moveTo(x, s.foot); c.lineTo(x, y); c.stroke();
      const rad = mix(1.8, p.narrow ? 4 : 7.5, q.size);
      if (!ink.paper) { halo(p, x, y, rad * 2 + 95 * q.size ** 1.6 * (p.narrow ? 0.4 : 1), col, (0.3 + 0.5 * q.size) * near); halo(p, x, y, rad * 2.6, col, 0.8 * near); }
      c.globalAlpha = near * (0.65 + 0.35 * q.size); c.fillStyle = ink.paper ? col : q.size > 0.12 || hot ? "#ffffff" : col;
      c.beginPath(); c.arc(x, y, rad * (hot ? 1.3 : 1), 0, 7); c.fill();
    }
  });
  plain(p);
  mark(d, spot);
}

function words(p: Pen, d: MarketLightData) {
  const { c, ink } = p;
  const r = room(d);
  const s = scene(p, r);
  const a = smooth(p.grow * 3 - 2);
  const boxes: [number, number, number, number][] = [];
  const free = (b: [number, number, number, number]) => !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const where = new Map(r.bands.flatMap((b) => b.places.map((q): [number, { x: number; y: number; size: number; at: number }] => [q.i, { x: s.x(b, q.x), y: s.y(d.lamps[q.i].mean), size: q.size, at: q.x }])));
  const heads = [...where];
  const size = p.narrow ? 11 : 14;
  for (const i of p.at >= 0 ? [p.at] : r.order) {
    const q = where.get(i)!;
    const l = d.lamps[i];
    const note = `${l.mean.toFixed(1)} · ${fmtMoney(l.salary)}`;
    c.font = `800 ${size}px ${ink.sans}`;
    const wide = Math.max(c.measureText(l.short).width * 1.2, note.length * 6.7) + 6;
    const gap = 9 + 7 * q.size;
    // Over its light, or beside it on the side where the lights are lower.
    const over: [number, number] = [clamp(q.x, wide / 2 + 4, p.w - wide / 2 - 4) - wide / 2, q.y - gap - size - 20];
    const side = q.at < 0 ? -1 : 1;
    // Where neither is free, beyond the lights of the band that stand as high, with a line to its own.
    const high = r.bands.find((b) => b.places.some((o) => o.i === i))!.places.map((o) => where.get(o.i)!).filter((o) => o.y < q.y + size + 22).map((o) => o.x);
    const [first, last] = [Math.min(...high), Math.max(...high)];
    const beside = (left: boolean): [number, number, CanvasTextAlign] => [left ? first - gap - 12 - wide : last + gap + 12, q.y - size - 3, left ? "right" : "left"];
    const spots: [number, number, CanvasTextAlign][] = [[...over, "center"], [side < 0 ? q.x - gap - wide : q.x + gap, q.y - size - 3, side < 0 ? "right" : "left"], ...(high.length < 5 ? [beside(true), beside(false)] : [])];
    const fit = spots.find(([x, y]) => {
      const box: [number, number, number, number] = [x, y, x + wide, y + size + 18];
      return p.at >= 0 || (free(box) && x > (p.narrow ? 4 : p.w * (y > p.h * 0.3 ? 0.47 : 0.36)) && x + wide < p.w - 4 && y > 54 && !heads.some(([k, o]) => k !== i && o.x > x - 4 && o.x < x + wide + 4 && o.y < y + size + 20));
    });
    if (!fit) continue;
    const [x, y, align] = fit;
    boxes.push([x, y, x + wide, y + size + 18]);
    if (spots.indexOf(fit) > 1) { const from = align === "right" ? x + wide + 3 : x - 3; c.globalAlpha = a * 0.8; c.strokeStyle = ink.fg; c.lineWidth = 1; c.beginPath(); c.moveTo(from, q.y); c.lineTo(q.x, q.y); c.stroke(); c.globalAlpha = 1; }
    const at = align === "center" ? x + wide / 2 : align === "right" ? x + wide : x;
    hush(p, x + wide / 2, y + size / 2 + 9, wide * 1.35, size * 3.4, a * 0.9);
    word(p, l.short, at, y + size / 2 + 1, { face: "sans", weight: 800, size, align, a });
    word(p, note, at, y + size + 10, { size: 11, align, a: a * 0.85 });
  }
  for (const b of r.bands) {
    const big = clamp((s.x(b, 1) - s.x(b, -1)) * 0.34, 12, p.narrow ? 15 : 30);
    word(p, String(b.year), s.x(b, 0), s.foot + big * 0.5 + 9, { face: "sans", weight: 850, size: big, align: "center", a });
  }
  for (let v = Math.ceil(r.lo / 10) * 10; v <= r.hi; v += 10) word(p, String(v), p.w - 4, s.y(v) - 8, { align: "right", color: ink.mute, a });
}

const art: Art<MarketLightData> = { paint, words, hit: (x, y, _w, _h, d) => nearest(d, x, y, 26), takes: 2.2, bloom: 0.5 };

/** Every contract as a light: as high as the driver is rated, as strong as the salary, in the band of the year it ends. */
export function MarketLight({ data, label }: { data: MarketLightData; label: string }) {
  const says = (i: number) => { const l = data.lamps[i]; return `${l.name}, ${l.team}: ${l.salary == null ? "salary not stored" : `${fmtMoney(l.salary)} a year`} until ${l.until}, mean of attributes ${l.mean.toFixed(1)}`; };
  return <Light data={data} art={art} label={label} says={says} href={(i) => `/drivers/${data.lamps[i].id}?tab=contract`} className="stage-art market-art" />;
}
