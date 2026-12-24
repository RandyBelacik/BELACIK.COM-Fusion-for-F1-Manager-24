"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, out, plain, shine, smooth, turn, word, type Pen } from "./light";
import { clear } from "./words";

/** A table of the save: how many fields it has and how many of them an import reads. */
export type Band = { table: string; subject: string; href: string; fields: number; read: number };
/** By subject; the names of the subjects with their first and last table. */
export type SpectrumData = { bands: Band[]; subjects: { name: string; from: number; to: number }[] };

const lay = (w: number, h: number, d: SpectrumData) => {
  const narrow = w < 720;
  const foot = h * (narrow ? 0.76 : 0.6);
  const top = narrow ? 58 : 96;
  const most = Math.max(...d.bands.map((b) => b.fields), 1);
  const [x0, x1] = [narrow ? 12 : w * 0.02, narrow ? w - 12 : w * 0.98];
  // A little room between two subjects.
  const step = (x1 - x0) / (d.bands.length + d.subjects.length * 2);
  const subject = new Map(d.subjects.flatMap((s, k) => Array.from({ length: s.to - s.from + 1 }, (_, i) => [s.from + i, k] as const)));
  return { foot, step, x: (i: number) => x0 + (i + (subject.get(i) ?? 0) * 2 + 1) * step, y: (n: number) => foot - Math.sqrt(n / most) * (foot - top), narrow };
};

function paint(p: Pen, d: SpectrumData) {
  const { c, ink, w } = p;
  const { foot, step, x, y } = lay(p.w, p.h, d);
  const n = d.bands.length;
  const col = ink.accent;
  shine(p);
  halo(p, w * 0.5, foot, w * 0.42, col, 0.12 * smooth(p.grow * 2));
  const chosen = p.at >= 0 ? d.bands[p.at]?.subject : null;
  d.bands.forEach((b, i) => {
    const come = out(turn(p.grow, i, n, 0.35));
    if (come <= 0) return;
    const quiet = chosen && chosen !== b.subject ? 0.25 : 1;
    const on = p.at === i;
    const px = x(i);
    const top = foot - (foot - y(b.fields)) * come;
    // All fields as a dim line, those that are read as light from its foot.
    const g = c.createLinearGradient(0, foot, 0, top);
    const dim = ink.paper ? "#6d5f86" : "#8f7fd0";
    g.addColorStop(0, alpha(dim, ink.paper ? 0.7 : 0.5)); g.addColorStop(1, alpha(dim, ink.paper ? 0.25 : 0.1));
    c.fillStyle = g; c.globalAlpha = quiet;
    const wide = Math.max(1, step * 0.42);
    c.fillRect(px - wide / 2, top, wide, foot - top);
    if (!b.read) { if (on) { c.fillStyle = ink.fg; c.globalAlpha = 0.8; c.fillRect(px - 0.75, top, 1.5, foot - top); } return; }
    const lit = foot - (foot - top) * (b.read / b.fields);
    const body = c.createLinearGradient(0, foot, 0, lit);
    body.addColorStop(0, col); body.addColorStop(1, ink.paper ? alpha(col, 0.7) : "#ffffff");
    if (!ink.paper) { c.fillStyle = col; for (const [k, a] of [[5, 0.06], [2.6, 0.13]]) { c.globalAlpha = a * quiet; c.fillRect(px - (wide * k) / 2, lit, wide * k, foot - lit); } }
    c.fillStyle = body; c.globalAlpha = quiet; c.fillRect(px - (wide * 1.35) / 2, lit, wide * 1.35, foot - lit);
    halo(p, px, lit, clamp(step * 3.4, 7, 22), col, 0.65 * quiet * come);
  });
  const g = c.createLinearGradient(0, 0, w, 0);
  const white = ink.paper ? ink.fg : "#ffffff";
  g.addColorStop(0, alpha(white, 0)); g.addColorStop(0.08, alpha(white, 0.7)); g.addColorStop(0.92, alpha(white, 0.7)); g.addColorStop(1, alpha(white, 0));
  c.globalAlpha = smooth(p.grow * 2); c.fillStyle = g; c.fillRect(0, foot, w, 1);
  plain(p);
}

const largest = (d: SpectrumData, by: (b: Band) => number, n: number) => d.bands.map((b, i) => [by(b), i]).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);

function words(p: Pen, d: SpectrumData) {
  const { ink } = p;
  const { foot, x, y, narrow } = lay(p.w, p.h, d);
  const a = smooth(p.grow * 3 - 2);
  const chosen = p.at >= 0 ? d.bands[p.at]?.subject : null;
  // The subjects under their tables, the widest first where there is no room for all.
  const taken: [number, number][] = [];
  for (const s of [...d.subjects].sort((m, o) => Number(o.name === chosen) - Number(m.name === chosen) || o.to - o.from - (m.to - m.from))) {
    const mid = (x(s.from) + x(s.to)) / 2;
    const wide = s.name.length * 7.4 + 14;
    const left = clamp(mid - wide / 2, 8, p.w - wide - 8);
    if (taken.some(([f, t]) => left < t && left + wide > f)) continue;
    taken.push([left, left + wide]);
    word(p, s.name, left + wide / 2, foot + 17, { face: "sans", weight: 700, size: 12, align: "center", a: a * (chosen && chosen !== s.name ? 0.4 : 1), color: chosen === s.name ? ink.fg : ink.paper ? ink.mute : "#cfc4dc" });
  }
  // The largest tables are named; a name never reaches the next.
  const named: [number, number, number][] = [];
  const order = p.at >= 0 ? [p.at] : [...largest(d, (b) => b.read, narrow ? 1 : 4), ...largest(d, (b) => b.fields, narrow ? 1 : 4)];
  for (const i of order) {
    const b = d.bands[i];
    const wide = b.table.length * 7.3 + 10;
    const px = clamp(x(i) + 7, 8, p.w - wide);
    const py = y(b.fields) + 4;
    if (named.some(([f, t, o]) => px < t && px + wide > f && Math.abs(o - py) < 32)) continue;
    named.push([px, px + wide, py]);
    clear(p, b.table, px, py, 12, { weight: 600, a });
    clear(p, `${b.read} of ${b.fields}`, px, py + 15, 11, { a, color: ink.paper ? ink.mute : "#cfc4dc" });
  }
}

const hit = (px: number, py: number, w: number, h: number, d: SpectrumData) => {
  const { x, step, foot } = lay(w, h, d);
  if (py > foot + 8) return -1;
  let [best, far] = [-1, Math.max(6, step)];
  d.bands.forEach((_, i) => { const gone = Math.abs(x(i) - px); if (gone < far) [best, far] = [i, gone]; });
  return best;
};
const art: Art<SpectrumData> = { paint, words, hit, bloom: 0.42, takes: 2 };

/** Every table of a save as a line, as high as it has fields and lit as far as an import reads it. */
export function SpectrumLight({ data, label }: { data: SpectrumData; label: string }) {
  return <Light className="stage-art spectrum-art" data={data} art={art} label={label} says={(i) => { const b = data.bands[i]; return b ? `${b.table}, ${b.subject.toLowerCase()}: ${b.read} of ${b.fields} fields read` : ""; }} href={(i) => data.bands[i]?.href ?? null} />;
}
