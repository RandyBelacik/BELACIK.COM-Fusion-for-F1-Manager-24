"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, word, type Pen } from "./light";
import { clear } from "./words";

/** One entrant of a championship, with its points after every round that was run. */
export type Strand = { id: number; name: string; short: string; color: string | null; points: number[]; /** Points as text. */ total: string };
export type CrownData = { /** In the order of the table. */ strands: Strand[]; /** Rounds of the season, run or not. */ rounds: number; /** Who led after each round, as an index of `strands`. */ led: number[]; /** Rounds after which nobody could catch the leader; from there on its light is gold. */ decided: number | null; base: string };

/** Steps between two rounds, so that the way around stays round in a short season too. */
const fineOf = (d: CrownData) => Math.max(4, Math.ceil(84 / Math.max(1, d.rounds)));
/** Where the middle of what has been run stands, seen from above, and the opening between the last round and the first. */
const [END, GAP] = [0.12, 0.46];
/** Height of the leader at the end, against the half width of the ring. */
const TALL = 0.94;
type Seen = { at: [number, number, number][][] };
const seen = new WeakMap<CrownData, Seen>();

function scene(p: Pen, d: CrownData) {
  const come = out(p.grow);
  const eye = eyeOf({
    yaw: Math.sin(p.t * 0.17) * 0.1 + p.look[0] * 0.14 - (1 - come) * 2.4,
    pitch: 0.4 + p.look[1] * 0.07 + (1 - come) * 0.5,
    far: 4.4,
    zoom: p.narrow ? Math.min(p.w * 0.265, p.h * 0.34) : Math.min(p.w * 0.19, p.h * 0.42),
    x: p.w * (p.narrow ? 0.42 : 0.635),
    y: p.h * (p.narrow ? 0.69 : 0.64),
  });
  const most = Math.max(1, ...d.strands.map((s) => s.points.at(-1) ?? 0));
  /** After `round` rounds, `up` of the way to the points of the leader. */
  const at = (round: number, up: number) => {
    // What has been run lies on the side of the reader and goes from left to right.
    const turn = END + ((round - d.led.length / 2) / Math.max(1, d.rounds)) * (TAU - GAP);
    const r = 1 + 0.24 * up * up;
    return eye(Math.sin(turn) * r, up * TALL, Math.cos(turn) * r);
  };
  return { at, most, eye };
}

function paint(p: Pen, d: CrownData) {
  const { c, ink } = p;
  const { at, most } = scene(p, d);
  const run = d.led.length;
  const FINE = fineOf(d);
  // The season runs once around; what is not drawn yet has not been run yet.
  const head = run * smooth(clamp(p.grow * 1.12));
  const points = (s: Strand, x: number) => { const i = Math.floor(x); const a = i ? s.points[i - 1] : 0; return mix(a, s.points[Math.min(run, i + 1) - 1] ?? a, x - i) / most; };
  const gold = d.decided;
  const colors = d.strands.map((s) => tint(s.color, ink));
  shine(p);
  const foot = at(0, 0);
  halo(p, p.w * (p.narrow ? 0.42 : 0.635), foot[1] - p.h * 0.12, p.h * 0.75, gold != null ? ink.gold : colors[0], 0.1 * smooth(p.grow * 2));
  // The floor of the season: a ring with a mark for every round, pale where nothing has been run.
  c.lineCap = "round"; c.lineJoin = "round";
  for (let i = 0; i < d.rounds * FINE; i++) {
    const [a, b] = [at(i / FINE, 0), at((i + 1) / FINE, 0)];
    const past = i / FINE < head;
    c.strokeStyle = past ? ink.fg : ink.mute; c.lineWidth = (past ? 1.5 : 0.9) * a[2]; c.globalAlpha = (past ? 0.55 : 0.3) * a[2] ** 1.6;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  // What the leader had, standing on the floor: a curtain in the colour of whoever led then.
  const top = (x: number) => Math.max(...d.strands.slice(0, 6).map((s) => points(s, x)), points(d.strands[d.led[Math.min(run - 1, Math.max(0, Math.ceil(x) - 1))]] ?? d.strands[0], x));
  const folds = Math.max(3, Math.ceil(FINE * 0.75));
  for (let i = 0; i < run * folds; i++) {
    const [x0, x1] = [i / folds, Math.min(head, (i + 1) / folds)];
    if (x0 >= head) break;
    const who = d.led[Math.min(run - 1, Math.floor(x0))];
    const col = gold != null && x0 >= gold ? ink.gold : colors[who];
    const [a, b, e, f] = [at(x0, 0), at(x0, top(x0)), at(x1, top(x1)), at(x1, 0)];
    const g = c.createLinearGradient(0, Math.min(b[1], e[1]), 0, Math.max(a[1], f[1]));
    g.addColorStop(0, alpha(col, ink.paper ? 0.2 : 0.34)); g.addColorStop(0.5, alpha(col, ink.paper ? 0.07 : 0.09)); g.addColorStop(1, alpha(col, 0));
    c.globalAlpha = Math.min(1, a[2] ** 1.4); c.fillStyle = g;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(e[0], e[1]); c.lineTo(f[0], f[1]); c.closePath(); c.fill();
  }
  for (let r = 1; r <= Math.floor(head); r++) {
    const col = gold != null && r >= gold ? ink.gold : colors[d.led[r - 1]];
    const [a, b] = [at(r, 0), at(r, top(r))];
    const g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
    g.addColorStop(0, alpha(col, 0.1)); g.addColorStop(1, alpha(col, 0.95));
    c.globalAlpha = clamp(a[2] ** 1.5 * 0.8); c.strokeStyle = g; c.lineWidth = 1.6 * a[2] ** 1.5;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    c.globalAlpha = 0.9; c.fillStyle = ink.paper ? col : "#ffffff";
    c.beginPath(); c.arc(b[0], b[1], 1.7 * b[2], 0, 7); c.fill();
  }
  // The strands, the quiet ones first.
  const all: [number, number, number][][] = [];
  const n = Math.max(1, Math.ceil(head * FINE));
  d.strands.forEach((s, i) => { all[i] = Array.from({ length: n + 1 }, (_, j) => { const x = Math.min(head, j / FINE); return at(x, points(s, x)); }); });
  seen.set(d, { at: all });
  for (let i = d.strands.length - 1; i >= 0; i--) {
    const l = all[i];
    const chosen = p.at === i;
    const quiet = p.at >= 0 && !chosen ? 0.4 : 1;
    const lead = i === 0;
    const passes: [number, number, string | null][] = ink.paper
      ? [[lead ? 4 : i === 1 ? 3 : chosen ? 3 : 1.1, lead || i === 1 || chosen ? 1 : 0.55, null]]
      : lead || chosen ? [[10, 0.1, null], [4.4, 0.9, null], [1.5, 0.9, "#ffffff"]]
      : i === 1 ? [[7, 0.1, null], [3, 0.95, null], [0.9, 0.7, "#ffffff"]]
      : i === 2 ? [[7, 0.07, null], [1.9, 0.75, null]] : [[1.15, 0.46, null]];
    const jump = i > 2 && !chosen ? 2 : 1;
    // Wide and faint strokes meet without overlapping, or every joint would show as a bead.
    for (const [wide, a, s] of passes) for (let j = 0; j + 1 < l.length; j += jump) {
      const [q, r] = [l[j], l[Math.min(l.length - 1, j + jump)]];
      const won = lead && gold != null && j / FINE >= gold;
      c.strokeStyle = won ? (s && !ink.paper ? "#fff3cf" : ink.gold) : s ?? colors[i];
      c.globalAlpha = clamp(a * quiet * r[2] ** 1.8); c.lineWidth = Math.max(0.5, wide * r[2] ** 1.2 * (p.narrow ? 0.6 : 1));
      c.lineCap = a < 0.5 ? "butt" : "round";
      c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(r[0], r[1]); c.stroke();
    }
  }
  // Where everyone has come to.
  d.strands.forEach((s, i) => {
    const [x, y, k] = all[i].at(-1)!;
    const col = i === 0 && gold != null && head >= gold ? ink.gold : colors[i];
    const big = (i === 0 ? 1 : i < 3 ? 0.62 : 0.34) * (p.narrow ? 0.55 : 1);
    if (s.points.at(-1)) halo(p, x, y, 32 * big * k, col, i < 3 ? 0.9 : 0.5);
    c.globalAlpha = 1; c.fillStyle = ink.paper ? col : i < 3 ? "#ffffff" : col;
    c.beginPath(); c.arc(x, y, Math.max(1, 5 * big * k), 0, 7); c.fill();
  });
  plain(p);
}

function words(p: Pen, d: CrownData) {
  const { at, most } = scene(p, d);
  const a = smooth(p.grow * 4 - 3);
  const run = d.led.length;
  // The first three at the end of their strands, kept apart where the points are close; a phone has room for the leader.
  let floor = Infinity;
  const rows = d.strands.slice(0, p.narrow ? 1 : 3).map((s, i) => ({ s, i, p: at(run, (s.points.at(-1) ?? 0) / most) })).reverse();
  for (const r of rows) { r.p[1] = Math.min(r.p[1], floor); floor = r.p[1] - (p.narrow ? 29 : 38); }
  // The highest one keeps clear of the bar over the picture.
  for (const r of rows.toReversed()) { const least = 58 + r.i * (p.narrow ? 29 : 38); r.p[1] = Math.max(r.p[1], least); }
  for (const { s, i, p: [x, y] } of rows) {
    const lead = i === 0;
    const size = p.narrow ? 13 : lead ? 21 : 15;
    const wide = Math.max(s.short.length * size * 0.72, s.total.length * 7.4);
    // To the right of its point; without room there, over it at the edge.
    const [tx, ty, align] = x + 24 + wide < p.w - 8 ? [x + 24, y, "left" as const] : lead ? [p.w - 14, Math.max(y - (p.narrow ? 28 : 44), 60), "right" as const] : [x - 24, y, "right" as const];
    clear(p, s.short, tx, ty - 7, size, { face: "sans", weight: 850, align, a });
    clear(p, s.total, tx, ty + (lead && !p.narrow ? 13 : 9), p.narrow ? 11 : 12, { align, a, color: lead && d.decided != null ? p.ink.gold : p.ink.fg });
  }
  if (p.narrow) return;
  // Round numbers on the ring where it is near.
  for (let r = 1; r <= d.rounds; r++) {
    const [x, y, k] = at(r, 0);
    if (k < 1.06 || (r % 5 && r !== 1 && r !== d.rounds)) continue;
    word(p, String(r), x, y + 15 * k, { size: 11, color: p.ink.mute, align: "center", a: smooth(p.grow * 3 - 1.5) });
  }
}

function hit(x: number, y: number, _w: number, _h: number, d: CrownData) {
  let [best, far] = [-1, 22];
  seen.get(d)?.at.forEach((l, i) => { for (const [px, py] of l) { const off = Math.hypot(px - x, py - y) + (i > 2 ? 3 : 0); if (off < far) [best, far] = [i, off]; } });
  return best;
}

const art: Art<CrownData> = { paint, words, hit, alive: true, takes: 3, rest: 0, bloom: 0.36 };

/** A championship as a crown: once around is the season, height is points, and whoever led holds the curtain under the strands. */
export function CrownLight({ data, label }: { data: CrownData; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => `${i + 1}. ${data.strands[i].name}: ${data.strands[i].total}`} href={(i) => `${data.base}${data.strands[i].id}`} />;
}
