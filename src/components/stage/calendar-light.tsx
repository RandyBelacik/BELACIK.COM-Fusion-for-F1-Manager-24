"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, hand, out, outline, plain, shine, smooth, TAU, tint, type Pen } from "./light";
import { clear } from "./words";

/** One round: its circuit as an outline, and who won it once it has been run. */
export type Stop = { id: number; round: number; name: string; short: string; path: string | null; winner: string | null; color: string | null; run: boolean };
export type CalendarData = { /** One list of rounds for each season, the oldest first. */ turns: { year: number; stops: Stop[] }[]; /** The round that comes next, or the last one run: it stands in front. */ front: number };

const lines = new Map<string, ReturnType<typeof outline>>();
const line = (path: string) => lines.get(path) ?? (lines.set(path, outline(path)), lines.get(path)!);

type Placed = { i: number; stop: Stop; x: number; y: number; r: number; k: number; /** How much of it faces the reader, 0 to 1. */ face: number };
const seen = new WeakMap<CalendarData, Placed[]>();
const flat = new WeakMap<CalendarData, { stop: Stop; turn: number; at: number; of: number; front: number }[]>();
/** Every round in order, with the season it belongs to and the round of that season that stands in front. */
const stopsOf = (d: CalendarData) => {
  let l = flat.get(d);
  if (!l) flat.set(d, (l = d.turns.flatMap((t, turn) => { const front = t.stops.findIndex((s) => s.id === d.front); return t.stops.map((stop, at) => ({ stop, turn, at, of: t.stops.length, front: front < 0 ? t.stops.length - 1 : front })); })));
  return l;
};

/** A season is a ring on the floor, the round that matters nearest to the reader; older seasons lie behind it, further and further away. */
function scene(p: Pen, d: CalendarData) {
  const all = stopsOf(d);
  const come = out(p.grow);
  // Several seasons are looked down on a little more, or their rings would hide one another.
  const many = d.turns.length > 1;
  const eye = eyeOf({
    // By hand the rings themselves are turned, so that every round can be brought to the front.
    yaw: p.look[0] * 0.05 - hand.yaw,
    pitch: (many ? 0.47 : 0.37) + p.look[1] * 0.04 + (1 - come) * 0.35,
    far: 1.62,
    zoom: p.narrow ? Math.min(p.w * 0.29, p.h * (many ? 0.33 : 0.39)) : Math.min(p.w * 0.215, p.h * (many ? 0.345 : 0.44)),
    x: p.w * (p.narrow ? 0.5 : 0.69),
    y: p.h * (p.narrow ? (many ? 0.45 : 0.4) : many ? 0.36 : 0.325),
  });
  const spin = 0.05 + Math.sin(p.t * 0.16) * 0.035 - p.look[0] * 0.05 + (1 - come) * 3.4 + hand.yaw;
  const firsts = d.turns.map((_, turn) => all.findIndex((s) => s.turn === turn));
  const angle = (turn: number, at: number) => ((at - all[firsts[turn]].front) / all[firsts[turn]].of) * TAU + spin;
  /** Where round `at` of a season stands, `up` over the floor and `side` along the ring. Later rounds stand to its right. */
  const where = (turn: number, at: number, up = 0, side = 0): [number, number, number] => {
    const a = angle(turn, at);
    return eye(Math.sin(a) + Math.cos(a) * side, up, Math.cos(a) - Math.sin(a) * side - (d.turns.length - 1 - turn) * 2.8);
  };
  return { all, where, angle };
}

function paint(p: Pen, d: CalendarData) {
  const { c, ink } = p;
  const { all, where, angle } = scene(p, d);
  shine(p);
  c.lineCap = "round"; c.lineJoin = "round";
  const first = all.find((s) => s.stop.id === d.front) ?? all[all.length - 1];
  const [fx, fy] = where(first.turn, first.at, 0.16);
  halo(p, fx, fy, p.h * 0.6, first.stop.run ? tint(first.stop.color, ink) : ink.accent, 0.12 * smooth(p.grow * 2));
  // A light runs along the wire and draws one circuit after the other.
  const head = p.grow * 1.12 * all.length;
  const placed: Placed[] = all.map((s, i) => { const [x, y, k] = where(s.turn, s.at); return { i, stop: s.stop, x, y, r: 0, k, face: Math.abs(Math.cos(angle(s.turn, s.at))) }; });
  // The wire on the floor.
  for (let i = 0; i + 1 < all.length && i < head; i++) {
    const [q, r] = [all[i], all[i + 1]];
    const run = r.stop.run;
    const steps = q.turn === r.turn ? 6 : 1;
    for (let j = 0; j < steps; j++) {
      const [a, b] = steps > 1 ? [where(q.turn, q.at + j / steps), where(q.turn, q.at + (j + 1) / steps)] : [where(q.turn, q.at), where(r.turn, r.at)];
      c.lineCap = "butt";
      for (const [wide, al] of ink.paper ? [[1.2, 0.7]] : [[5, 0.07], [1.2, 0.75]]) {
        c.strokeStyle = run ? ink.fg : ink.mute; c.lineWidth = Math.max(0.6, (run ? wide : wide * 0.7) * a[2] ** 1.1); c.globalAlpha = clamp((run ? al : al * 0.55) * clamp(a[2], 0.3, 1.4));
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      }
    }
  }
  c.lineCap = "round";
  // The circuits stand on the wire at their finish line, the far ones first.
  for (const s of placed.toSorted((a, b) => a.k - b.k)) {
    const grown = smooth(clamp((head - s.i) / (all.length * 0.12 + 1)));
    if (grown <= 0) continue;
    const { stop, k } = s;
    const of = all[s.i];
    const isFront = stop.id === d.front;
    const next = isFront && !stop.run;
    const col = stop.run ? tint(stop.color, ink) : next ? ink.accent : ink.mute;
    const chosen = p.at === s.i;
    // As large as its neighbours leave room for, standing along the ring: at the sides it is seen from its edge.
    const tall = Math.min(0.42, 6.6 / of.of) * (chosen ? 1.1 : 1);
    const high = Math.abs(where(of.turn, of.at, tall)[1] - s.y);
    if (!stop.path) {
      c.globalAlpha = 0.8 * grown; c.fillStyle = col; c.beginPath(); c.arc(s.x, s.y - high * 0.5, 2.4 * k, 0, TAU); c.fill();
      s.r = high * 0.4; s.y -= high * 0.5;
      continue;
    }
    const o = line(stop.path);
    const [w, h] = [o.to[0] - o.from[0], o.to[1] - o.from[1]];
    const z = tall / Math.max(w, h, 1);
    const mx = (o.from[0] + o.to[0]) / 2;
    const pts = o.p.map(([x, y]) => where(of.turn, of.at, tall * 0.12 + (o.to[1] - y) * z, (x - mx) * z));
    const foot = s.y;
    s.r = (high * 1.1) / 2;
    s.y -= high * 0.12 + ((h * z) / tall) * high * 0.5;
    const till = Math.max(1, Math.round(pts.length * grown));
    const path = () => { for (let j = 0; j < till; j++) if (j) c.lineTo(pts[j][0], pts[j][1]); else c.moveTo(pts[j][0], pts[j][1]); };
    const near = clamp(0.1 + k * 0.62, 0, 1.4);
    const heat = (stop.run ? 0.95 : next ? 1.1 : 0.62) * (p.at >= 0 && !chosen ? 0.4 : 1);
    const wide = (isFront ? 1.9 : 1.35) * k ** 0.85 * (p.narrow ? 0.7 : 1);
    // A short foot from the wire to the finish line.
    c.globalAlpha = clamp(0.4 * near * heat); c.strokeStyle = col; c.lineWidth = Math.max(0.6, wide * 0.4);
    c.beginPath(); c.moveTo(s.x, foot); c.lineTo(pts[0][0], pts[0][1]); c.stroke();
    const passes: [number, number, string][] = ink.paper ? [[1.3, stop.run || next ? 0.95 : 0.5, col]]
      : stop.run || next || chosen ? [[9, 0.045, col], [4, 0.12, col], [1.4, 0.95, col], [0.55, isFront || chosen ? 1 : 0.8, "#ffffff"]] : [[0.8, 0.7, col]];
    for (const [m, a, s1] of passes) { c.globalAlpha = clamp(a * near * heat); c.strokeStyle = s1; c.lineWidth = Math.max(0.55, wide * m); c.beginPath(); path(); c.stroke(); }
    // The floor gives it back.
    if (k > 1.1 && !ink.paper && (stop.run || next)) {
      c.save(); c.translate(0, 2 * foot); c.scale(1, -1); c.globalAlpha = 0.09 * near * heat; c.strokeStyle = col; c.lineWidth = wide * 1.6; c.beginPath(); path(); c.stroke(); c.restore();
    }
    if (grown < 1) halo(p, pts[till - 1][0], pts[till - 1][1], 14 * k, ink.fg, 0.9);
  }
  seen.set(d, placed);
  plain(p);
}

function words(p: Pen, d: CalendarData) {
  const at = seen.get(d);
  if (!at) return;
  const a = smooth(p.grow * 4 - 3);
  type Box = [number, number, number, number];
  const touch = (q: Box, r: Box) => q[0] < r[2] + 6 && r[0] < q[2] + 6 && q[1] < r[3] + 3 && r[1] < q[3] + 3;
  const taken: Box[] = [];
  // The one in front first, then the nearest. A name that would touch another one or lie on another circuit is left out.
  for (const s of at.toSorted((q, r) => Number(r.stop.id === d.front) - Number(q.stop.id === d.front) || Number(r.i === p.at) - Number(q.i === p.at) || r.k - q.k)) {
    const front = s.stop.id === d.front;
    const chosen = p.at === s.i;
    if (!front && !chosen && (p.narrow || s.k < 1.5 || s.face < 0.62)) continue;
    const y = s.y - s.r - 6;
    const quiet = p.at >= 0 && !chosen ? 0.35 : 1;
    const size = front ? (p.narrow ? 14 : 24) : 12;
    const under = !front ? "" : s.stop.run ? `won by ${s.stop.winner ?? "—"}` : `Round ${s.stop.round}, next`;
    const half = Math.max(s.stop.short.length * size * (front ? 0.36 : 0.31), under.length * 3.7);
    const box: Box = [s.x - half, y - (front ? 18 + size * 0.6 : 8), s.x + half, y + 8];
    const over = at.some((o) => o !== s && o.k > 1.1 && touch(box, [o.x - o.r * 0.7 * o.face, o.y - o.r * 0.8, o.x + o.r * 0.7 * o.face, o.y + o.r * 0.8]));
    if (!front && !chosen && (over || taken.some((t) => touch(t, box)))) continue;
    taken.push(box);
    if (front) {
      clear(p, s.stop.short, s.x, y - 18, size, { face: "sans", weight: 850, align: "center", a: a * quiet });
      clear(p, under, s.x, y - (p.narrow ? 4 : 0), 12, { align: "center", a: a * quiet });
    } else clear(p, s.stop.short, s.x, y, 12, { align: "center", color: s.stop.run ? p.ink.fg : p.ink.mute, a: a * quiet * (chosen ? 1 : smooth((s.face - 0.62) * 6)) });
  }
}

function hit(x: number, y: number, _w: number, _h: number, d: CalendarData) {
  let [best, far] = [-1, Infinity];
  for (const s of seen.get(d) ?? []) { const off = Math.hypot(s.x - x, s.y - y) / Math.max(12, s.r * 1.15) - s.k * 0.3; if (Math.hypot(s.x - x, s.y - y) < Math.max(12, s.r * 1.15) && off < far) [best, far] = [s.i, off]; }
  return best;
}

const art: Art<CalendarData> = { paint, words, hit, alive: true, takes: 3, rest: 0, bloom: 0.5 };

/** The calendar as one wire of light: every circuit stands on it in the order of the rounds, the next one in front. */
export function CalendarLight({ data, label }: { data: CalendarData; label: string }) {
  const all = stopsOf(data);
  return <Light data={data} art={art} label={label} says={(i) => { const { stop, turn } = all[i]; return `${data.turns.length > 1 ? `${data.turns[turn].year} ` : `Round ${stop.round}, `}${stop.name}${stop.winner ? `: ${stop.winner}` : stop.id === data.front && !stop.run ? ": next" : ""}`; }} href={(i) => `/races/${all[i].stop.id}`} />;
}
