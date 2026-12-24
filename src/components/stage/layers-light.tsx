"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, word, type Pen } from "./light";
import { ribbon, type Spot } from "./ribbon";
import { clear } from "./words";

/** One import: how many records it added, and how it ended. */
export type Layer = { id: number; added: number; end: "stored" | "failed" | "nothing"; date: string; says: string };
/** The oldest first. `each` records are one point. */
export type LayersData = { layers: Layer[]; each: number };

const GOLD = Math.PI * (3 - Math.sqrt(5));
const clouds = new WeakMap<LayersData, Float32Array[]>();
/** The points of a layer, spread evenly from the middle to the rim. */
function cloud(d: LayersData): Float32Array[] {
  const had = clouds.get(d);
  if (had) return had;
  const made = d.layers.map((l) => {
    const n = l.end === "stored" ? Math.ceil(l.added / d.each) : 0;
    const f = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const [r, a] = [Math.sqrt((i + 0.5) / n), i * GOLD]; f[i * 2] = Math.cos(a) * r; f[i * 2 + 1] = Math.sin(a) * r; }
    return f;
  });
  clouds.set(d, made);
  return made;
}

/** The layers lie above one another, the oldest at the foot; as wide as the records they brought. */
function lay(p: Pick<Pen, "w" | "h" | "narrow" | "look" | "t" | "grow">, d: LayersData) {
  const n = d.layers.length;
  const zoom = p.narrow ? Math.min(p.w * 0.32, p.h * 0.5) : Math.min(p.w * 0.185, p.h * 0.4);
  const see = eyeOf({ yaw: 0, pitch: 0.36 + p.look[1] * 0.05, far: 3.4, zoom, x: p.narrow ? p.w * 0.38 : p.w * 0.66, y: p.narrow ? p.h * 0.5 : p.h * 0.375 });
  const step = Math.min(0.62, 1.15 / Math.max(1, n - 1 || 1));
  const most = Math.max(1, ...d.layers.map((l) => l.added));
  return d.layers.map((l, i) => {
    // Each comes down from above and settles on those before it.
    const come = n === 1 ? out(p.grow) : out(clamp((p.grow * (n + 1) - i) / 2));
    const y = (i - (n - 1) / 2) * step + (1 - come) * 0.9;
    return { come, r: l.end === "stored" ? Math.max(0.16, Math.sqrt(l.added / most)) : 0.42, at: (x: number, z: number): Spot => see(x, y, z), y };
  });
}
const ring = (at: (x: number, z: number) => Spot, r: number, a0: number, a1: number): Spot[] => Array.from({ length: 49 }, (_, k) => { const a = mix(a0, a1, k / 48); return at(Math.cos(a) * r, Math.sin(a) * r); });

function paint(p: Pen, d: LayersData) {
  const { c, ink } = p;
  const all = lay(p, d);
  const n = all.length;
  const points = cloud(d);
  const spin = p.t * 0.05 + p.look[0] * 0.12;
  const [s, k] = [Math.sin(spin), Math.cos(spin)];
  shine(p);
  const mid = lay({ ...p, grow: 1 }, d);
  { const [x, y] = mid[n - 1].at(0, 0); halo(p, x, mix(y, mid[0].at(0, 0)[1], 0.5), Math.min(p.w, p.h) * 0.8, ink.accent, 0.13 * smooth(p.grow * 2)); }
  all.forEach((l, i) => {
    if (l.come <= 0) return;
    const newest = i === n - 1;
    const on = p.at === i;
    const quiet = p.at >= 0 && !on ? 0.3 : 1;
    const end = d.layers[i].end;
    const col = end === "failed" ? (ink.paper ? "#b8391a" : "#ff6a3c") : newest || on ? ink.accent : ink.paper ? "#6d5f86" : "#a48cff";
    const heat = (on || newest ? 1 : 0.62) * quiet * l.come;
    ribbon(p, ring(l.at, l.r * 1.04, Math.PI, TAU), col, p.narrow ? 2 : 3, heat * 0.55);
    // The records.
    const f = points[i];
    const [cx, cy] = l.at(0, 0);
    if (f.length) halo(p, cx, cy, (l.at(l.r, 0)[0] - cx) * 0.9, col, 0.35 * heat);
    const size = p.narrow ? 1 : 1.35;
    for (const [part, color] of [[0, col], [1, ink.paper ? ink.fg : "#ffffff"]] as const) {
      c.fillStyle = color;
      c.globalAlpha = (part ? 0.95 : 0.8) * heat;
      c.beginPath();
      for (let q = 0; q < f.length; q += 2) {
        // Every fifth point is white: a cloud of one colour has no depth.
        if ((q / 2) % 5 === 0 !== (part === 1)) continue;
        const [x, z] = [(f[q] * k - f[q + 1] * s) * l.r, (f[q] * s + f[q + 1] * k) * l.r];
        const [px, py, big] = l.at(x, z);
        const w = size * big;
        c.rect(px - w / 2, py - w / 2, w, w);
      }
      c.fill();
    }
    ribbon(p, ring(l.at, l.r * 1.04, 0, Math.PI), col, p.narrow ? 2.4 : 3.6, heat * 0.9);
  });
  plain(p);
}

function words(p: Pen, d: LayersData) {
  const { c, ink } = p;
  const all = lay(p, d);
  const a = smooth(p.grow * 3 - 2);
  if (a <= 0) return;
  let last = Infinity;
  for (let i = all.length - 1; i >= 0; i--) {
    const l = all[i];
    const [x, y] = l.at(Math.cos(0.12) * l.r * 1.04, Math.sin(0.12) * l.r * 1.04);
    if (p.at !== i && Math.abs(y - last) < 38) continue;
    last = y;
    const dim = p.at >= 0 && p.at !== i ? 0.4 : 1;
    const [says, size] = [p.narrow ? d.layers[i].says.replace(/ added$/, "") : d.layers[i].says, p.narrow ? 14 : 20];
    const tx = Math.min(x + (p.narrow ? 14 : 44), p.w - Math.max(says.length * size * 0.72, 84) - (p.narrow ? 8 : 20));
    c.globalAlpha = 0.7 * a * dim; c.strokeStyle = ink.mute; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 5, y); c.lineTo(tx - 8, y); c.stroke();
    clear(p, says, tx, y - 7, size, { face: "sans", weight: 850, a: a * dim });
    word(p, d.layers[i].date, tx, y + 12, { size: 12, a: a * dim, color: ink.paper ? ink.mute : alpha(ink.fg, 0.8) });
  }
  c.globalAlpha = 1;
}

function hit(x: number, y: number, w: number, h: number, d: LayersData) {
  const all = lay({ w, h, narrow: w < 720, look: [0, 0], t: 0, grow: 1 }, d);
  for (let i = all.length - 1; i >= 0; i--) {
    const l = all[i];
    const [cx, cy] = l.at(0, 0);
    const [rx, ry] = [l.at(l.r, 0)[0] - cx, Math.abs(l.at(0, l.r)[1] - cy)];
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1.1) return i;
  }
  return -1;
}

const art: Art<LayersData> = { paint, words, hit, alive: true, takes: 2.4, rest: 3, bloom: 0.55 };

/** Every import as a layer of points laid on those before it. */
export function LayersLight({ data, label }: { data: LayersData; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => (data.layers[i] ? `${data.layers[i].says}, imported ${data.layers[i].date}` : "")} href={(i) => (data.layers[i] ? `/data/history/${data.layers[i].id}` : null)} />;
}
