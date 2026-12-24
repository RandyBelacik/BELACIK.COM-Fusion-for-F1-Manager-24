"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, word, type Pen } from "./light";
import { hush } from "./ops";
import type { DuelData } from "./people";

type Row = { y: number; k: number; x: number };
const kept = new WeakMap<DuelData, { sum: number[]; most: number; rows: Row[]; from: [[number, number], [number, number]] }>();
/** Where the front stands after every race: each one moves it by what it was worth. */
function shapeOf(d: DuelData) {
  let k = kept.get(d);
  if (k) return k;
  let n = 0;
  const sum = d.rows.map((r) => (n += r.push));
  kept.set(d, (k = { sum, most: Math.max(6, ...sum.map(Math.abs)), rows: [], from: [[0, 0], [0, 0]] }));
  return k;
}

/** The ground between the two, seen from above one end: the first race far away, the last one at the feet of the reader. */
function scene(p: Pen, d: DuelData) {
  const n = d.rows.length;
  const { sum, most } = shapeOf(d);
  const [top, foot] = p.narrow ? [0.2 * p.h, 0.82 * p.h] : [0.285 * p.h, 0.735 * p.h];
  const deep = 2.2;
  // A few races stand where the words leave them free.
  const last = mix(p.h * (p.narrow ? 0.6 : 0.5), foot, clamp((n - 1) / 12));
  const cx = p.w * (0.5 + p.look[0] * 0.01);
  const row = (i: number, share?: number): Row => {
    const u = n > 1 ? i / (n - 1) : 1;
    // Distance from the eye: 1 at the feet, more towards the first race.
    const k = 1 / (1 + (1 - u) * deep);
    const near = 1 / (1 + deep);
    const y = mix(top, last, (k - near) / (1 - near));
    const j = Math.min(n - 1, Math.floor(i));
    const s = share ?? mix(sum[j], sum[Math.min(n - 1, j + 1)], i - j);
    return { y, k, x: cx + (s / most) * p.w * (p.narrow ? 0.27 : 0.3) * mix(0.4, 1, k) };
  };
  return { row, cx };
}

/** Where the light of each side comes from, just outside the picture. */
const sources = (p: Pen): [[number, number], [number, number]] => { const y = p.h * (p.narrow ? 0.4 : 0.47); return [[-0.05 * p.w, y], [1.05 * p.w, y]]; };

function paint(p: Pen, d: DuelData) {
  const { c, ink, grow, w, h } = p;
  const n = d.rows.length;
  const { row, cx } = scene(p, d);
  const [a, b] = [tint(d.a.color, ink), tint(d.b.color, ink)];
  const from = sources(p);
  const lit = out(grow * 1.1) * (n + 6);
  // Many beams leave the same place, so each is weaker there.
  const web = ink.paper ? 0.5 : clamp(6 / n, 0.12, 0.5);
  shine(p);
  c.lineCap = "butt";
  c.lineJoin = "round";
  // The middle, where neither would be ahead.
  c.globalAlpha = 0.8; c.strokeStyle = ink.line; c.lineWidth = 1; c.setLineDash([2, 6]); c.beginPath(); c.moveTo(cx, row(0).y - 12); c.lineTo(cx, row(n - 1).y); c.stroke(); c.setLineDash([]);
  // The ground taken beyond the middle carries the colour of whoever is ahead there.
  const taken = (i: number) => clamp((lit - i) / 5);
  for (let i = 1; i < Math.min(n, lit); i++) {
    const [r, l] = [row(i), row(i - 1)];
    const lead = r.x + l.x - 2 * cx;
    if (Math.abs(lead) < 2) continue;
    const col = lead > 0 ? a : b;
    const g = c.createLinearGradient(cx, 0, (r.x + l.x) / 2, 0);
    g.addColorStop(0, alpha(col, 0)); g.addColorStop(1, alpha(col, ink.paper ? 0.34 : 0.4));
    c.globalAlpha = taken(i) * (p.at < 0 ? 1 : 0.4); c.fillStyle = g;
    c.beginPath(); c.moveTo(cx, l.y); c.lineTo(l.x, l.y); c.lineTo(r.x, r.y); c.lineTo(cx, r.y); c.fill();
  }
  // Below the last race the light of that ground dies away instead of ending at an edge.
  const last = row(n - 1);
  const gone = last.x - cx;
  if (Math.abs(gone) > 2 && !ink.paper) {
    const end = last.x + gone * 0.3;
    const col = gone > 0 ? a : b;
    const g = c.createLinearGradient(cx, 0, end, 0);
    g.addColorStop(0, alpha(col, 0)); g.addColorStop(0.74, alpha(col, 0.39)); g.addColorStop(1, alpha(col, 0));
    c.fillStyle = g;
    const tail = h * 0.13;
    for (let y = 0; y < tail; y += 2) { c.globalAlpha = taken(n - 1) * (p.at < 0 ? 1 : 0.4) * (1 - y / tail) ** 2.4; c.fillRect(Math.min(cx, end), last.y + y, Math.abs(end - cx), 2); }
  }
  // One beam from each side for every race. They meet at the front, and the one that was ahead burns.
  const rows = d.rows.map((_, i) => row(i));
  const beat = grow < 1 || p.at >= 0 ? -9 : (((p.t - 3) * 7) % (n + 40)) - 2;
  for (const s of [0, 1] as const) {
    const col = s ? b : a;
    const [fx, fy] = from[s];
    for (let i = 0; i < Math.min(n, lit); i++) {
      const r = rows[i];
      const ahead = s ? d.rows[i].push < 0 : d.rows[i].push > 0;
      const come = out(clamp((lit - i) / 5));
      const dim = p.at < 0 ? 1 : p.at === i ? 1.3 : 0.3;
      // A light runs through the races again and again, from the first to the last.
      const run = ahead ? 0.8 * Math.max(0, 1 - Math.abs(i - beat) / 2.5) : 0;
      const [tx, ty] = [mix(fx, r.x, come), mix(fy, r.y, come)];
      const g = c.createLinearGradient(fx, fy, r.x, r.y);
      g.addColorStop(0, alpha(col, ahead ? web : web / 3)); g.addColorStop(0.55, alpha(col, ahead ? 0.36 : 0.1)); g.addColorStop(1, alpha(col, ahead ? 1 : 0.34));
      const thick = clamp((h * 0.7) / n, 1.6, 9) * mix(0.35, 1, r.k) * 0.55;
      const pass = (lw: number, al: number, style: string | CanvasGradient) => { c.globalAlpha = Math.min(1, al * dim); c.strokeStyle = style; c.lineWidth = lw; c.beginPath(); c.moveTo(fx, fy); c.lineTo(tx, ty); c.stroke(); };
      if (ahead) {
        if (!ink.paper && n < 100) pass(thick * 4, 0.16, g);
        pass(thick, 1, g);
        const hot = c.createLinearGradient(fx, fy, r.x, r.y);
        hot.addColorStop(0.5, "#ffffff00"); hot.addColorStop(1, "#ffffff");
        if (!ink.paper) pass(Math.max(0.7, thick * 0.4), clamp(20 / n, 0.36, 0.75), hot);
        if (run > 0) pass(thick * 1.3, run, ink.paper ? col : "#ffffff");
      } else pass(Math.max(0.5, thick * 0.4), 1, g);
    }
    halo(p, fx, fy, Math.max(w * 0.3, h * 0.5), col, 0.6 * smooth(grow * 2));
  }
  // The front itself, finer where it is far away.
  c.lineCap = "round";
  const seam = (l: number, r: number) => { c.beginPath(); for (let i = l; i < r; i++) { if (i > l) c.lineTo(rows[i].x, rows[i].y); else c.moveTo(rows[i].x, rows[i].y); } c.stroke(); };
  const to = Math.min(n, Math.ceil(lit));
  if (!ink.paper) for (const [lw, al, col] of [[22, 0.1, a], [22, 0.1, b], [8, 0.16, "#ffffff"]] as const) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = lw; seam(0, to); }
  c.globalAlpha = 1; c.strokeStyle = ink.paper ? ink.fg : "#ffffff";
  for (let i = 1; i < to; i++) { c.lineWidth = mix(1, 4, rows[i].k); seam(i - 1, i + 1); }
  // A spark where a race struck.
  for (let i = 0; i < to; i++) {
    if (!d.rows[i].push) continue;
    const r = rows[i];
    halo(p, r.x, r.y, (16 + 40 * (1 - clamp((lit - i) / 6))) * r.k * Math.min(1.6, 12 / Math.sqrt(n) + 0.5), d.rows[i].push > 0 ? a : b, 0.5);
  }
  if (to) halo(p, rows[to - 1].x, rows[to - 1].y, h * 0.2, "#ffffff", ink.paper ? 0 : 0.3);
  if (p.at >= 0) { const r = rows[p.at]; c.globalAlpha = 1; c.fillStyle = ink.fg; c.beginPath(); c.arc(r.x, r.y, 6, 0, 7); c.fill(); }
  const k = kept.get(d)!;
  k.rows = rows;
  k.from = from;
  plain(p);
}

function words(p: Pen, d: DuelData) {
  const { row } = scene(p, d);
  // A season begins at a mark on the front.
  let low = -Infinity;
  for (const s of d.seasons) {
    const r = row(s.at);
    if (r.y > p.h * 0.8 || r.y - low < 16) continue;
    low = r.y;
    const right = d.rows[s.at].push > 0 || !s.at;
    const a = smooth(p.grow * 3 - (s.at / d.rows.length) * 2);
    // Clear of the front above and below the word too, where races stand close.
    const beside = d.rows.map((_, i) => row(i)).filter((q) => Math.abs(q.y - r.y) < 12).map((q) => q.x);
    const x = right ? Math.max(r.x, ...beside) + (p.narrow ? 14 : 22) : Math.min(r.x, ...beside) - (p.narrow ? 14 : 22);
    word(p, String(s.year), x, r.y - (s.at ? 0 : 6), { face: "sans", weight: 850, size: p.narrow ? 11 : 15, align: right ? "left" : "right", a });
  }
  // How far the front stands from the middle now, at the end of it.
  const { sum } = shapeOf(d);
  const n = sum.length;
  const lead = sum[n - 1];
  const i = p.at >= 0 ? p.at : n - 1;
  if (!sum[i] || (p.at < 0 && !lead)) return;
  const r = row(i);
  const right = sum[i] > 0;
  const size = p.narrow ? 17 : 34;
  // Beside the light at the end of the front, and under the races that lead to it.
  const [x, y] = [r.x + (right ? 1 : -1) * (p.narrow ? 18 : 44), r.y + size * 0.3];
  const a = smooth(p.grow * 4 - 3);
  hush(p, x + (right ? 1 : -1) * size * 0.8, y, size * 3.4, size * 2, a);
  word(p, `+${Math.round(Math.abs(sum[i]) * 10) / 10}`, x, y, { face: "sans", weight: 850, size, align: right ? "left" : "right", a });
}
const hit = (x: number, y: number, _w: number, _h: number, d: DuelData) => {
  let [best, near] = [-1, 10];
  const k = kept.get(d);
  k?.rows.forEach((r, i) => {
    // The beam of that side which passes nearest.
    const [fx, fy] = k.from[x < r.x ? 0 : 1];
    const l = (r.x - fx) ** 2 + (r.y - fy) ** 2 || 1;
    const u = clamp(((x - fx) * (r.x - fx) + (y - fy) * (r.y - fy)) / l);
    const e = Math.hypot(x - mix(fx, r.x, u), y - mix(fy, r.y, u));
    if (e < near) [best, near] = [i, e];
  });
  return best;
};
const art: Art<DuelData> = { paint, words, hit, alive: true, takes: 2.8, rest: 2, bloom: 0.45 };

/** Two sides, one beam from each for every race, and the front between them. */
export function VersusLight({ data, label }: { data: DuelData; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => data.rows[i].says} href={(i) => `/races/${data.rows[i].race}`} />;
}
