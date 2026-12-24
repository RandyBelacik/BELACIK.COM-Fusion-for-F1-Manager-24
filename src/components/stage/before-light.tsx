"use client";

import type { Art } from "./canvas";
import { Light } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, tint, word, type Pen } from "./light";
import { hush } from "./ops";
import type { RootsData } from "./people";

/** Places a layer is measured at, and how wide a peak stands on them. */
const STEPS = 220;
type Peak = { team: number; year: number; n: number; won: boolean; x: number };
type Shape = { most: number; years: number[]; /** Places from left to right: the strongest constructor in the middle. */ at: number[]; layers: { h: Float32Array; peaks: Peak[] }[]; peaks: Peak[]; spots: [number, number, number][] };
const kept = new WeakMap<RootsData, Shape>();

function shapeOf(d: RootsData): Shape {
  const old = kept.get(d);
  if (old) return old;
  const n = d.teams.length;
  const place = d.teams.map((_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2));
  const [lo, hi] = [Math.min(...place), Math.max(...place)];
  const at = place.map((p) => (n > 1 ? mix(-0.94, 0.94, (p - lo) / (hi - lo)) : 0));
  const wide = Math.min(0.16, 1.05 / Math.max(3, n));
  const most = Math.max(...d.teams.flatMap((t) => t.rings.map((r) => r[1])));
  const last = Math.max(...d.teams.flatMap((t) => t.rings.map((r) => r[0])));
  const years = Array.from({ length: last - d.first + 1 }, (_, i) => d.first + i);
  const layers = years.map((year) => {
    const peaks = d.teams.flatMap((t, i): Peak[] => { const r = t.rings.find((q) => q[0] === year); return r ? [{ team: i, year, n: r[1], won: r[2] === 1, x: at[i] }] : []; });
    const h = Float32Array.from({ length: STEPS + 1 }, (_, i) => {
      const x = mix(-1.08, 1.08, i / STEPS);
      let y = 0;
      for (const p of peaks) y += (p.n / most) * Math.exp(-(Math.abs((x - p.x) / wide) ** 1.35) * 2.6);
      return y;
    });
    return { h, peaks };
  });
  const s: Shape = { most, years, at, layers, peaks: layers.flatMap((l) => l.peaks.filter((p) => p.n > 0)), spots: [] };
  kept.set(d, s);
  return s;
}

function scene(p: Pen, d: RootsData) {
  const s = shapeOf(d);
  const n = s.years.length;
  const deep = clamp(n / 26, 0.9, 3);
  const yaw = -0.3 + 0.05 * Math.sin(p.t * 0.11) + p.look[0] * 0.05;
  // Few years make a low and near range: it steps aside for the title.
  const few = p.narrow ? 0 : clamp((12 - n) / 8);
  const from = (turned: number, pitch: number) => eyeOf({ yaw: turned, pitch, far: 3.6, zoom: p.narrow ? p.w * 0.4 : Math.min(p.w * 0.3, p.h * 0.62) * mix(1, 0.86, few), x: p.w * (p.narrow ? 0.47 : mix(0.665, 0.71, few)), y: p.h * (p.narrow ? 0.54 : 0.475) });
  const eye = from(yaw, 0.4 + p.look[1] * 0.025);
  const z = (i: number) => mix(0.75 - deep, 0.75, n > 1 ? i / (n - 1) : 1);
  // The highest peaks stay below the bar at the top of the page.
  const still = from(-0.3, 0.4);
  const clear = (t: number) => s.peaks.every((q) => still(q.x, (q.n / s.most) * t * 1.04, z(q.year - d.first))[1] > (p.narrow ? 66 : 92));
  let tall = 0.78;
  while (tall > 0.3 && !clear(tall)) tall -= 0.03;
  return { ...s, eye, z, n, tall };
}

function paint(p: Pen, d: RootsData) {
  const { c, ink, grow } = p;
  const s = scene(p, d);
  const colors = d.teams.map((t) => tint(t.color, ink));
  const lit = out(grow * 1.05) * (s.n + 5);
  // A light goes through the years, from the first to the last.
  const wave = grow < 1 ? -99 : ((p.t - 3) * 9) % (s.n + 60);
  const on = p.at >= 0 ? s.peaks[p.at] : null;
  s.spots.length = 0;
  for (let i = 0; i < s.n; i++) {
    const rise = out(clamp((lit - i) / 5));
    if (rise <= 0) { for (const k of s.layers[i].peaks) if (k.n > 0) s.spots.push([-99, -99, 0]); continue; }
    const { h, peaks } = s.layers[i];
    const z = s.z(i);
    const near = s.n > 1 ? i / (s.n - 1) : 1;
    const pts: [number, number][] = [];
    for (let j = 0; j <= STEPS; j++) { const [x, y] = s.eye(mix(-1.08, 1.08, j / STEPS), h[j] * s.tall * rise, z); pts.push([x, y]); }
    const [l, r] = [s.eye(-1.08, 0, z), s.eye(1.08, 0, z)];
    const foot = s.eye(0, -0.5, z)[1] + 40;
    const line = () => { c.moveTo(pts[0][0], pts[0][1]); for (let j = 1; j < pts.length; j++) c.lineTo(pts[j][0], pts[j][1]); };
    // A nearer year stands before the ones behind it.
    plain(p);
    c.fillStyle = ink.bg;
    c.beginPath(); line(); c.lineTo(r[0], Math.max(foot, r[1] + 90)); c.lineTo(l[0], Math.max(foot, l[1] + 90)); c.closePath(); c.fill();
    const sweep = Math.exp(-(((i - wave) / 2.2) ** 2));
    const dim = on ? (on.year === s.years[i] ? 1 : 0.4) : 1;
    const power = mix(0.3, 1, near ** 1.4) * rise * dim * (p.narrow && !ink.paper ? 0.6 : 1);
    // Each constructor lights its part of the line, the more it won the brighter.
    const paintOf = (k: number, base: number) => {
      const g = c.createLinearGradient(l[0], l[1], r[0], r[1]);
      const flat = alpha(ink.paper ? ink.fg : ink.mute, base);
      g.addColorStop(0, flat);
      for (const q of [...peaks].sort((a, b) => a.x - b.x)) g.addColorStop(clamp((q.x + 1.08) / 2.16), q.n > 0 ? alpha(colors[q.team], k * (0.35 + 0.65 * Math.sqrt(q.n / s.most))) : flat);
      g.addColorStop(1, flat);
      return g;
    };
    shine(p);
    c.lineJoin = "round";
    c.globalAlpha = power * (ink.paper ? 0.5 : 0.42) + sweep * 0.2;
    c.fillStyle = paintOf(ink.paper ? 0.35 : 0.5, 0);
    c.beginPath(); line(); c.lineTo(r[0], r[1]); c.lineTo(l[0], l[1]); c.closePath(); c.fill();
    const stroke = (w: number, a: number, style: string | CanvasGradient) => { c.globalAlpha = Math.min(1, a); c.lineWidth = w; c.strokeStyle = style; c.beginPath(); line(); c.stroke(); };
    const k = l[2] * 0.5 + r[2] * 0.5;
    if (!ink.paper) stroke(5 * k, 0.16 * power, paintOf(1, 0));
    stroke((ink.paper ? 1.5 : 1.7) * k, power, paintOf(1, 0.16));
    if (!ink.paper && (near > 0.96 || sweep > 0.02)) stroke(0.9 * k, 0.7 * Math.max(sweep, near > 0.96 ? 0.55 : 0) * dim, paintOf(1, 0));
    for (const q of peaks) {
      if (q.n <= 0) continue;
      const [x, y] = s.eye(q.x, h[Math.round(((q.x + 1.08) / 2.16) * STEPS)] * s.tall * rise, z);
      s.spots.push([x, y, near]);
      if (q.won) {
        halo(p, x, y, (p.narrow ? 8 : 16) * k, ink.gold, 0.8 * power + sweep * 0.2);
        c.globalAlpha = clamp(power * 1.2); c.fillStyle = ink.paper ? ink.gold : "#fff3cf"; c.beginPath(); c.arc(x, y, (ink.paper ? 2.4 : 1.9) * k * (p.narrow ? 0.7 : 1), 0, 7); c.fill();
      }
    }
  }
  if (on) { const [x, y] = s.spots[p.at] ?? [-99, -99]; plain(p); halo(p, x, y, 46, colors[on.team], 0.9); c.fillStyle = ink.fg; c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill(); }
  plain(p);
}

function words(p: Pen, d: RootsData) {
  const s = scene(p, d);
  const { c, ink } = p;
  const shown = smooth(p.grow * 2.4 - 1.2);
  // The years stand at the right end of their layer, as many as have room.
  let low = Infinity;
  for (let i = s.n - 1; i >= 0; i--) {
    const year = s.years[i];
    const [x, y, k] = s.eye(1.09, 0, s.z(i));
    const round = i === s.n - 1 || s.n < 12 || year % 10 === 0;
    const size = clamp(13 * k, 11, 17);
    if (!round || low - y < size + 3) continue;
    low = y;
    word(p, String(year), Math.min(x + 6, p.w - size * 3 - 4), y, { face: "sans", weight: 800, size, a: shown * mix(0.6, 1, i / s.n) });
  }
  // Every constructor is named once: over its highest peak where nothing else stands there, otherwise at the foot of the nearest layer.
  const big = p.narrow ? 11 : 14;
  const boxes: [number, number, number, number][] = [];
  const set = (lines: { text: string; size: number; weight: number; color?: string }[], x: number, y: number) => {
    const wide = Math.max(...lines.map((l) => { c.font = `${l.weight} ${l.size}px ${ink.sans}`; return c.measureText(l.text).width * 1.18; }));
    const tall = lines.reduce((a, l) => a + l.size + 3, 0);
    const box: [number, number, number, number] = [x - wide / 2 - 4, y, x + wide / 2 + 4, y + tall];
    if (box[0] < (p.narrow ? 4 : p.w * (y > p.h * 0.52 ? 0.52 : y > p.h * 0.34 ? 0.38 : 0.3)) || box[2] > p.w - (p.narrow ? 34 : 64) || box[1] < 50 || box[3] > p.h * 0.82 || boxes.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) return false;
    boxes.push(box);
    hush(p, x, y + tall / 2, wide * 1.5 + 30, tall * 2, shown);
    let at = y;
    for (const l of lines) { word(p, l.text, x, at + l.size / 2, { face: "sans", weight: l.weight, size: l.size, align: "center", color: l.color, a: shown }); at += l.size + 3; }
    return true;
  };
  const best = d.teams.map((t, i) => ({ i, name: t.name, peak: s.peaks.filter((q) => q.team === i).reduce<Peak | null>((a, q) => (!a || q.n > a.n || (q.n === a.n && q.year > a.year) ? q : a), null) })).filter((b) => b.peak).sort((a, b) => b.peak!.n - a.peak!.n);
  for (const b of best) {
    const q = b.peak!;
    const [x, y] = s.eye(q.x, s.layers[q.year - d.first].h[Math.round(((q.x + 1.08) / 2.16) * STEPS)] * s.tall, s.z(q.year - d.first));
    const note = `${q.n.toLocaleString("en-GB")} in ${q.year}`;
    const name = b.name.split(" ").reduce<string[]>((a, w) => { const l = a.at(-1); if (l && (l + w).length < 13) a[a.length - 1] = `${l} ${w}`; else a.push(w); return a; }, []).slice(0, 2);
    // Above every peak of the constructor that stands close by.
    const over = Math.min(y, ...s.peaks.filter((o) => o.team === b.i).map((o) => s.eye(o.x, s.layers[o.year - d.first].h[Math.round(((o.x + 1.08) / 2.16) * STEPS)] * s.tall, s.z(o.year - d.first))).filter((o) => Math.abs(o[0] - x) < 44 && o[1] > y - 60).map((o) => o[1]));
    if (set([...name.map((text) => ({ text, size: big, weight: 800 })), { text: note, size: 11, weight: 500, color: ink.gold }], x, over - (name.length * (big + 3) + 14 + (p.narrow ? 6 : 10)))) continue;
    const [u, v] = s.eye(s.at[b.i], 0, s.z(s.n - 1));
    const lines = b.name.split(" ").reduce<string[]>((a, w) => { const l = a.at(-1); if (l && (l + w).length < 9) a[a.length - 1] = `${l} ${w}`; else a.push(w); return a; }, []).slice(0, 2);
    set(lines.map((text) => ({ text, size: p.narrow ? 11 : 12, weight: 700 })), u, v + 10);
  }
}

const hit = (x: number, y: number, _w: number, _h: number, d: RootsData) => {
  let [best, near] = [-1, 18];
  kept.get(d)?.spots.forEach(([a, b, k], i) => { const e = Math.hypot(x - a, y - b) - k * 5; if (e < near) [best, near] = [i, e]; });
  return best;
};

const art: Art<RootsData> = { paint, words, swing: 0.4, hit, bloom: 0.5, alive: true, takes: 2.6 };

/** The seasons before the career as layers of light, one behind the other: a peak for each constructor, as high as its wins of that year. */
export function BeforeLight({ data, label }: { data: RootsData; label: string }) {
  const peak = (i: number) => shapeOf(data).peaks[i];
  const unit = (n: number) => (data.of === "wins" ? (n === 1 ? "win" : "wins") : n === 1 ? "point" : "points");
  return (
    <Light
      data={data} art={art} label={label}
      says={(i) => { const p = peak(i); return `${data.teams[p.team].name} ${p.year}: ${p.n.toLocaleString("en-GB")} ${unit(p.n)}${p.won ? ", champion" : ""}`; }}
      href={(i) => `/teams/${data.teams[peak(i).team].id}?tab=history`}
    />
  );
}

