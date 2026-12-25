"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, tube, word, type Pen } from "./light";
import { hush } from "./ops";
import type { DuelData } from "./people";

type Row = { y: number; k: number; x: number };
const kept = new WeakMap<DuelData, { sum: number[]; most: number; best: number; rows: Row[]; top: number }>();
/** Where the border stands after every race: each one moves it by what it was worth. */
function shapeOf(d: DuelData) {
  let k = kept.get(d);
  if (k) return k;
  let n = 0;
  const sum = d.rows.map((r) => (n += r.push));
  kept.set(d, (k = { sum, most: Math.max(6, ...sum.map(Math.abs)), best: Math.max(1, ...d.rows.map((r) => Math.abs(r.push))), rows: [], top: 0 }));
  return k;
}
/** How far the border may stand from the middle, as a share of half the ground. */
const REACH = 0.62;

/** The ground of the two, as in the title fight on the Core: a row for every race, the first far away, the last at the front. */
function scene(p: Pen, d: DuelData) {
  const n = d.rows.length;
  const { sum, most } = shapeOf(d);
  const [top, foot] = p.narrow ? [0.24 * p.h, 0.8 * p.h] : [0.3 * p.h, 0.74 * p.h];
  // Far rows stand closer together, but never so close that a race cannot be told from the next.
  const deep = 1.45;
  // A few races stand where the words leave them free.
  const last = mix(p.h * (p.narrow ? 0.6 : 0.52), foot, clamp((n - 1) / 12));
  const cx = p.w * (0.5 + p.look[0] * 0.008);
  const half = p.w * (p.narrow ? 0.42 : 0.4);
  const near = 1 / (1 + deep);
  /** `i`: races gone, from 0 before the first to `n`; `side`: -1 at the edge of the second, who stands on the right, to 1 at the edge of the first. */
  const put = (i: number, side: number): [number, number, number] => {
    const k = 1 / (1 + (1 - i / n) * deep);
    return [cx + side * half * k, mix(top, last, (k - near) / (1 - near)), k];
  };
  const lead = (i: number) => { const j = clamp(Math.floor(i), 0, n); return mix(j ? sum[j - 1] : 0, sum[Math.min(n - 1, j)], i - j); };
  const border = (i: number) => (lead(i) / most) * REACH;
  return { n, cx, half, put, border, most };
}

function paint(p: Pen, d: DuelData) {
  const { c, ink, grow, h } = p;
  const { n, cx, half, put, border } = scene(p, d);
  const { best } = shapeOf(d);
  const tones = [tint(d.a.color, ink), tint(d.b.color, ink)];
  const u = out(grow * 1.05) * n;
  const calm = p.at < 0 ? 1 : 0.45;
  const [y0, y1] = [put(0, 0)[1], put(n, 0)[1]];
  const fine = Math.max(2, Math.min(240, Math.ceil(u * 3)));
  const xs = Array.from({ length: fine }, (_, i) => (u * i) / (fine - 1));
  const path = (l: readonly (readonly [number, number, number])[], close = false) => { l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
  shine(p);
  // The ground each of them holds. The first stands on the left, so the border moves to the right when the first is ahead.
  for (const s of [0, 1] as const) {
    const g = c.createLinearGradient(0, y0, 0, y1 + 1);
    const a = ink.paper ? 0.3 : 0.2;
    g.addColorStop(0, alpha(tones[s], a * 0.3)); g.addColorStop(1, alpha(tones[s], a));
    c.globalAlpha = calm; c.fillStyle = g;
    c.beginPath(); path([...xs.map((x) => put(x, s ? 1 : -1)), ...[...xs].reverse().map((x) => put(x, border(x)))], true); c.fill();
  }
  c.globalAlpha = 0.5; c.strokeStyle = ink.mute; c.lineWidth = 1; c.setLineDash([3, 7]);
  c.beginPath(); path([put(0, 0), put(n, 0)]); c.stroke(); c.setLineDash([]);
  // The horizon behind the ground.
  const sky = c.createLinearGradient(p.w * 0.1, 0, p.w * 0.9, 0);
  sky.addColorStop(0, alpha(tones[0], 0)); sky.addColorStop(0.35, alpha(tones[0], 0.8)); sky.addColorStop(0.65, alpha(tones[1], 0.8)); sky.addColorStop(1, alpha(tones[1], 0));
  c.fillStyle = sky;
  for (const [tall, a] of ink.paper ? [[1, 0.5]] : [[1.2, 0.7], [16, 0.05], [54, 0.03]]) { c.globalAlpha = a * smooth(grow * 3); c.fillRect(p.w * 0.1, y0 - tall / 2, p.w * 0.8, tall); }
  // Every race is a line over the ground and a pillar at the edge of whoever was ahead, as high as it was worth.
  const unit = h * (p.narrow ? 0.11 : 0.2);
  const beat = grow < 1 || p.at >= 0 ? -9 : ((p.t * 6) % (n + 30)) - 2;
  for (let i = 0; i < Math.min(n, Math.ceil(u)); i++) {
    const push = d.rows[i].push;
    const show = clamp(u - i);
    const mid = i + 0.5;
    const m = put(mid, border(i + 1));
    const thick = clamp((put(i + 1, 0)[1] - put(i, 0)[1]) * 0.6, 0.8, 15);
    c.lineCap = "butt";
    if (!push) { c.globalAlpha = 0.5 * show * calm; c.strokeStyle = ink.mute; c.lineWidth = 0.8; c.beginPath(); path([put(mid, -1), put(mid, 1)]); c.stroke(); continue; }
    const s = push > 0 ? 0 : 1;
    const edge = put(mid, s ? 1 : -1);
    const end = edge[0];
    const run = Math.max(0, 1 - Math.abs(i - beat) / 3) * 0.5;
    const g = c.createLinearGradient(m[0], 0, end + (end === m[0] ? 1 : 0), 0);
    g.addColorStop(0, alpha(tones[s], ink.paper ? 0.7 : 0.55)); g.addColorStop(1, alpha(tones[s], 0.12));
    c.globalAlpha = p.at === i ? 1 : clamp((0.62 + run) * calm * mix(0.7, 1, m[2])); c.strokeStyle = g; c.lineWidth = Math.min(1.6, thick * 0.4);
    c.beginPath(); c.moveTo(m[0], m[1]); c.lineTo(end, m[1]); c.stroke();
    const tall = unit * mix(0.06, 1, Math.abs(push) / best) * out(show);
    const z = s ? 1 : -1;
    const [a0, b0, f0] = [put(i + 0.86, z * 1.012), put(i + 0.86, z * (p.narrow ? 1.07 : 1.1)), put(i + 0.14, z * 1.012)];
    const bright = p.at === i ? 1 : clamp((mix(0.55, 0.85, clamp(16 / n)) + run) * calm * mix(0.45, 1, m[2]));
    const face = c.createLinearGradient(0, a0[1], 0, a0[1] - tall * a0[2]);
    face.addColorStop(0, alpha(tones[s], 0.12)); face.addColorStop(1, alpha(tones[s], 0.95));
    const front = () => { c.beginPath(); path([a0, b0, [b0[0], b0[1] - tall * b0[2], 1], [a0[0], a0[1] - tall * a0[2], 1]], true); c.fill(); };
    // A pillar covers those behind it: the light of fifty in a row would otherwise add up to white.
    if (!ink.paper) { plain(p); c.globalAlpha = 0.8 * out(show); c.fillStyle = ink.bg; front(); shine(p); }
    c.globalAlpha = bright; c.fillStyle = face; front();
    c.globalAlpha = bright * 0.5;
    c.beginPath(); path([a0, f0, [f0[0], f0[1] - tall * f0[2], 1], [a0[0], a0[1] - tall * a0[2], 1]], true); c.fill();
    c.globalAlpha = bright * mix(0.35, 1, clamp(16 / n)); c.strokeStyle = ink.paper ? tones[s] : "#ffffff"; c.lineWidth = Math.max(0.7, 1.8 * m[2]);
    c.beginPath(); path([[a0[0], a0[1] - tall * a0[2], 1], [b0[0], b0[1] - tall * b0[2], 1]]); c.stroke();
    const low = c.createLinearGradient(0, a0[1], 0, a0[1] + tall * 0.6 * a0[2] + 1);
    low.addColorStop(0, alpha(tones[s], 0.22)); low.addColorStop(1, alpha(tones[s], 0));
    c.fillStyle = low; c.beginPath(); path([a0, b0, [b0[0], b0[1] + tall * 0.6 * b0[2], 1], [a0[0], a0[1] + tall * 0.6 * a0[2], 1]], true); c.fill();
    if (p.at === i) { c.strokeStyle = ink.fg; c.lineWidth = 1.5; c.beginPath(); path([put(mid, -1), put(mid, 1)]); c.stroke(); }
  }
  // A season begins at a line across the whole ground.
  for (const x of d.seasons) if (x.at < u) { c.globalAlpha = 0.6; c.strokeStyle = ink.fg; c.lineWidth = x.at ? 1 : 0.7; c.beginPath(); path([put(x.at, -1), put(x.at, 1)]); c.stroke(); }
  c.globalAlpha = 0.5; c.strokeStyle = ink.mute; c.lineWidth = 1; c.beginPath(); for (const s of [-1, 1]) path([put(0, s), put(u, s)]); path([put(u, -1), put(u, 1)]); c.stroke();
  // The border, in the colour of whoever is ahead in all.
  let side: 0 | 1 = border(xs.find((x) => Math.abs(border(x)) > 0.001) ?? 0) >= 0 ? 0 : 1;
  const pieces: { side: 0 | 1; l: [number, number, number][] }[] = [{ side, l: [] }];
  for (const x of xs) { const b = border(x); const q = put(x, b); if (Math.abs(b) > 0.001 && (b > 0 ? 0 : 1) !== side) { side = b > 0 ? 0 : 1; pieces.at(-1)!.l.push(q); pieces.push({ side, l: [q] }); } else pieces.at(-1)!.l.push(q); }
  // The blade of light on it is as high as the lead.
  for (const x of pieces) { if (x.l.length < 2) continue; const up = x.l.map(([a, b, k]): [number, number] => [a, b - unit * k * (0.05 + 0.75 * Math.min(1, Math.abs(a - cx) / (half * k * REACH)))]); c.globalAlpha = calm * (ink.paper ? 0.2 : 0.22); c.fillStyle = tones[x.side]; c.beginPath(); path([...x.l, ...up.reverse().map((q): [number, number, number] => [...q, 1])], true); c.fill(); }
  for (const x of pieces) tube(p, () => path(x.l), tones[x.side], p.narrow ? 2 : 3, 0.8, ink.paper ? tones[x.side] : "#ffffff", 0.95);
  const [x, y] = put(u, border(u));
  halo(p, x, y, h * 0.08, tones[side], 0.4);
  plain(p);
  c.fillStyle = ink.fg; c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fill();
  const k = kept.get(d)!;
  k.rows = d.rows.map((_, i) => { const q = put(i + 0.5, border(i + 1)); return { x: q[0], y: q[1], k: q[2] }; });
  k.top = y0;
}

function words(p: Pen, d: DuelData) {
  const { n, put, border } = scene(p, d);
  // The year stands inside the left edge, on the line its season begins with.
  let low = -Infinity;
  for (const s of d.seasons) {
    const [x, y, k] = put(s.at, -1);
    if (y - low < 16 || n - s.at < 1) continue;
    low = y;
    word(p, String(s.year), x + (p.narrow ? 6 : 14), y - (p.narrow ? 8 : 12), { face: "sans", weight: 850, size: p.narrow ? 11 : mix(13, 19, k), a: smooth(p.grow * 3 - (s.at / n) * 2) });
  }
  // How far the border stands from the middle, at the front or at the race that is pointed at.
  const { sum } = shapeOf(d);
  const i = p.at >= 0 ? p.at : n - 1;
  if (!sum[i]) return;
  const right = sum[i] > 0;
  const size = p.narrow ? 20 : 44;
  const a = smooth(p.grow * 4 - 3);
  const y = put(i + 1, 0)[1] - (p.at >= 0 ? 0 : size * 0.6);
  const beside = Array.from({ length: 40 }, (_, q) => put(i + 1 - q * 0.25, border(Math.max(0, i + 1 - q * 0.25)))).filter((q) => Math.abs(q[1] - y) < size * 0.7).map((q) => q[0]);
  const x = (right ? Math.max(...beside) : Math.min(...beside)) + (right ? 1 : -1) * (p.narrow ? 10 : 22);
  hush(p, x + (right ? 1 : -1) * size, y, size * 3.4, size * 2, a);
  word(p, `+${Math.round(Math.abs(sum[i]) * 10) / 10}`, x, y, { face: "sans", weight: 850, size, align: right ? "left" : "right", a });
}
const hit = (_x: number, y: number, _w: number, _h: number, d: DuelData) => {
  const k = kept.get(d);
  if (!k?.rows.length || y < k.top - 4) return -1;
  let [best, near] = [-1, 14];
  k.rows.forEach((r, i) => { const e = Math.abs(y - r.y); if (e < near) [best, near] = [i, e]; });
  return best;
};
const art: Art<DuelData> = { paint, words, hit, alive: true, takes: 2.8, rest: 2, bloom: 0.34 };

/** Two sides, one ground, and the border between them: every race moves it towards whoever was not ahead in it. */
export function VersusLight({ data, label }: { data: DuelData; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => data.rows[i].says} href={(i) => `/races/${data.rows[i].race}`} />;
}
