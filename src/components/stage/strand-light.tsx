"use client";

import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, plain, shine, smooth, TAU, tint, word, type Pen } from "./light";
import { ribbon, type Spot } from "./ribbon";

/** The rating of a driver: before the race `from`, and after every race from there on. */
export type Strand = { id: number; name: string; short: string; color: string | null; from: number; v: number[] };
/** Strongest first. `span` is the number of races, `zero` the rating everyone begins with. */
export type StrandData = { strands: Strand[]; span: number; zero: number; /** Races after which a new season began, and its year. */ years: { at: number; year: number }[] };

const HOT = 5;
/** Races are joined by a soft curve that goes through every one of them. */
function curve(v: number[], fine: number): number[] {
  const list: number[] = [];
  for (let i = 0; i < v.length - 1; i++) {
    const [a, b, c, d] = [v[Math.max(0, i - 1)], v[i], v[i + 1], v[Math.min(v.length - 1, i + 2)]];
    for (let j = 0; j < fine; j++) { const t = j / fine; list.push(b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))); }
  }
  list.push(v.at(-1)!);
  return list;
}
type Made = { fine: number; lines: number[][]; most: number; turn: number[] };
const kept = new WeakMap<StrandData, Made>();
function made(d: StrandData): Made {
  const old = kept.get(d);
  if (old) return old;
  const fine = clamp(Math.round(160 / Math.max(1, d.span)), 1, 5);
  const most = Math.max(40, ...d.strands.flatMap((s) => s.v.map((x) => Math.abs(x - d.zero))));
  // Every strand has its own direction about the line of the first rating, so that they do not lie in one plane. Strong ones rise, weak ones fall.
  const side = [0, -1, 1, -2, 2, -3, 3];
  const turn = d.strands.map((s, i) => (side[i % 7] / 3) * 0.95 + (Math.floor(i / 7) % 2 ? 0.14 : 0));
  const m = { fine, most, turn, lines: d.strands.map((s) => curve(s.v, fine)) };
  kept.set(d, m);
  return m;
}

function space(p: Pen, d: StrandData) {
  const m = made(d);
  const eye = eyeOf({
    yaw: 0.62 + p.look[0] * 0.09 + Math.sin(p.t * 0.13) * 0.03, pitch: 0.13 + p.look[1] * 0.05, far: 3.1,
    zoom: p.narrow ? p.h * 0.62 : Math.min(p.h * 0.66, p.w * 0.36), x: p.narrow ? p.w * 0.3 : p.w * 0.53, y: p.narrow ? p.h * 0.55 : p.h * 0.52,
  });
  /** A place on a strand: `when` counts races, `rating` is the distance from the first rating. */
  return { m, at: (i: number, when: number, rating: number) => { const r = ((rating - d.zero) / m.most) * (p.narrow ? 0.44 : 0.52); return eye(Math.sin(m.turn[i]) * r, r, mix(-4.6, 1.02, when / d.span)); }, axis: (when: number) => eye(0, 0, mix(-4.6, 1.02, when / d.span)) };
}

function points(p: Pen, d: StrandData, i: number, upTo: number): Spot[] {
  const { m, at } = space(p, d);
  const s = d.strands[i];
  const out: Spot[] = [];
  const line = m.lines[i];
  for (let j = 0; j < line.length; j++) {
    const when = s.from - 1 + j / m.fine;
    if (when > upTo) break;
    out.push(at(i, when, line[j]));
  }
  return out;
}

function paint(p: Pen, d: StrandData) {
  const { c, ink, grow } = p;
  const upTo = (1 - (1 - grow) ** 2.4) * d.span;
  const { m, at, axis } = space(p, d);
  shine(p);
  // The line everyone begins on.
  const [a0, a1] = [axis(0), axis(upTo)];
  c.strokeStyle = ink.paper ? ink.mute : "#ffffff"; c.lineWidth = 1; c.globalAlpha = ink.paper ? 0.5 : 0.22; c.setLineDash([2, 6]); c.beginPath(); c.moveTo(a0[0], a0[1]); c.lineTo(a1[0], a1[1]); c.stroke(); c.setLineDash([]);
  if (d.strands.every((s) => s.v[0] === d.zero)) halo(p, a0[0], a0[1], p.h * 0.12, ink.paper ? ink.fg : "#ffffff", 0.5 * smooth(grow * 5));
  for (let i = d.strands.length - 1; i >= 0; i--) {
    const on = p.at === i;
    const hot = on || (p.at < 0 && i < HOT);
    const line = points(p, d, i, upTo);
    if (line.length < 2) continue;
    const col = tint(d.strands[i].color, ink);
    if (hot) {
      const head = line.at(-1)!;
      ribbon(p, line, col, on ? 4.6 : mix(4.4, 2.2, i / HOT), i === 0 || on ? 1 : 0.86);
      halo(p, head[0], head[1], 26 * head[2], col, 0.8);
      c.globalAlpha = 1; c.fillStyle = ink.paper ? col : "#ffffff"; c.beginPath(); c.arc(head[0], head[1], 2.4 * head[2], 0, TAU); c.fill();
    } else {
      // Smoke: wide, soft and without a core.
      const dim = p.at >= 0 ? 0.5 : 1;
      c.strokeStyle = col; c.lineJoin = "round"; c.lineCap = "round";
      for (const [w, a] of ink.paper ? [[1, 0.5]] : [[16, 0.03], [7, 0.045], [1.1, 0.2]]) { c.globalAlpha = a * dim; c.lineWidth = w; c.beginPath(); line.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
    }
  }
  // The career once more, race by race: a light that runs along the strands.
  const run = grow < 1 ? 0 : ((p.t - 2.6) / 14) % 1;
  if (run > 0) for (let i = Math.min(HOT, d.strands.length) - 1; i >= 0; i--) {
    const when = run * d.span;
    const j = (when - d.strands[i].from + 1) * m.fine;
    const line = m.lines[i];
    if (j < 0 || j > line.length - 1) continue;
    const [x, y, k] = at(i, when, mix(line[Math.floor(j)], line[Math.ceil(j)], j % 1));
    halo(p, x, y, 15 * k, tint(d.strands[i].color, ink), 0.75 * Math.sin(run * Math.PI));
  }
  c.globalAlpha = 1;
  plain(p);
}

type Tag = { i: number; x: number; y: number; k: number; ty: number };
/** The ends of the leading strands, their names moved apart where they would touch. */
function tags(p: Pen, d: StrandData): Tag[] {
  const { at } = space(p, d);
  const list = d.strands.flatMap((s, i): Tag[] => {
    if (i >= (p.narrow ? 3 : HOT) && i !== p.at) return [];
    const [x, y, k] = at(i, s.from + s.v.length - 2, s.v.at(-1)!);
    return [{ i, x, y, k, ty: y }];
  }).sort((a, b) => a.i - b.i);
  const room = p.narrow ? 28 : 40;
  list.forEach((l, i) => { if (i) l.ty = Math.max(l.ty, list[i - 1].ty + room); });
  const over = list.length ? Math.max(0, list.at(-1)!.ty - p.h * (p.narrow ? 0.8 : 0.72)) : 0;
  if (over) for (let i = list.length - 1; i >= 0; i--) list[i].ty = Math.min(list[i].ty, i === list.length - 1 ? list[i].ty - over : list[i + 1].ty - room);
  return list;
}

function words(p: Pen, d: StrandData) {
  const { axis } = space(p, d);
  const a = smooth(p.grow * 4 - 3);
  const list = tags(p, d);
  const right = Math.min(p.w - (p.narrow ? 96 : 148), Math.max(...list.map((l) => l.x)) + (p.narrow ? 16 : 40));
  for (const l of list) {
    const s = d.strands[l.i];
    const see = a * (p.at >= 0 && p.at !== l.i ? 0.4 : 1);
    const { c } = p;
    c.strokeStyle = tint(s.color, p.ink); c.globalAlpha = 0.8 * see; c.lineWidth = 1; c.beginPath(); c.moveTo(l.x + 6, l.y); c.lineTo(right - 14, l.ty); c.lineTo(right - 6, l.ty); c.stroke(); c.globalAlpha = 1;
    const size = p.narrow ? 13 : l.i === 0 ? 22 : 17;
    word(p, s.short, right, l.ty - size * 0.3, { face: "sans", weight: 800, size, a: see });
    word(p, String(Math.round(s.v.at(-1)!)), right, l.ty + size * 0.75, { size: p.narrow ? 11 : 12, color: p.ink.mute, a: see });
  }
  for (const y of d.years) {
    const [x, ay, k] = axis(y.at);
    if (k < 0.62 || p.narrow) continue;
    p.c.globalAlpha = 0.55 * a; p.c.strokeStyle = p.ink.mute; p.c.lineWidth = 1; p.c.beginPath(); p.c.moveTo(x, ay - 5); p.c.lineTo(x, ay + 5); p.c.stroke(); p.c.globalAlpha = 1;
    word(p, String(y.year), x, ay + 15, { size: 11, color: p.ink.mute, align: "center", a });
  }
}

function hit(x: number, y: number, w: number, h: number, d: StrandData) {
  const pen = { w, h, narrow: w < 720, look: [0, 0], t: 0, at: -1 } as unknown as Pen;
  let [best, far] = [-1, 11];
  d.strands.forEach((_, i) => { for (const [px, py] of points(pen, d, i, d.span)) { const gone = Math.hypot(px - x, py - y) + (i < HOT ? 0 : 3); if (gone < far) [best, far] = [i, gone]; } });
  return best;
}

const art: Art<StrandData> = { paint, words, hit, alive: true, takes: 2.8, rest: 1, bloom: 0.55 };

/** The ratings as strands of light that leave one point and come towards the reader, race by race. */
export function StrandLight({ data, label, view }: { data: StrandData; label: string; view: string }) {
  return (
    <Light
      data={data} art={art} label={label}
      says={(i) => { const s = data.strands[i]; return s ? `${s.name}: ${Math.round(s.v.at(-1)!)}, ${i + 1}. of ${data.strands.length}` : ""; }}
      href={(i) => (data.strands[i] ? `/drivers/${data.strands[i].id}?season=${view}` : null)}
    />
  );
}
