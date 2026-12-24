"use client";

import { raceMoment, type RaceRun } from "@/lib/analytics";
import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, eyeOf, halo, mix, out, outline, plain, shine, smooth, TAU, tint, turn, type Pen } from "./light";
import { clear } from "./words";

/** A race at one moment of it. Without a run the circuit stands alone, in the colour of the winner or, before the race, in the accent. */
export type RaceLightData = { path: string; run: RaceRun | null; /** Share of the winner's time that has gone. */ now: number; color?: string | null };

/** How often the field goes round in the film. */
export const turnsOf = (r: RaceRun) => Math.max(1, Math.min(5, r.laps));

const lines = new Map<string, ReturnType<typeof outline>>();
const line = (path: string) => lines.get(path) ?? (lines.set(path, outline(path)), lines.get(path)!);

/** The circuit lies on the ground. The eye goes round it with the race and ends in front of the line, with the field coming towards it. */
function scene(p: Pen, d: RaceLightData) {
  const o = line(d.path);
  const [mx, my] = [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2];
  const half = Math.max(1, ...o.p.map(([x, y]) => Math.hypot(x - mx, y - my)));
  const front = Math.atan2(-(o.p[0][0] - mx), o.p[0][1] - my);
  const calm = d.run ? Math.sin(p.t * 0.22) * 0.05 : p.t * 0.045;
  const end = smooth((d.now - 0.8) / 0.2);
  const yaw = front + 0.42 - (d.run ? (1 - d.now) * 1.5 : 0) + calm + p.look[0] * 0.12 - (1 - out(p.grow)) * 0.7;
  const pitch = mix(0.82, 0.6, d.run ? end : 0.5) + p.look[1] * 0.05;
  const far = mix(3.2, 2.3, d.run ? end : 0.3);
  // It is made as large as the free place beside the words and the order allows, whichever way it is turned.
  const box = d.run
    ? p.narrow ? [p.w * 0.07, p.h * 0.24, p.w * 0.93, p.h * 0.86] : [Math.max(p.w * 0.4, 540), p.h * 0.17, p.w - 330, p.h * 0.76]
    : p.narrow ? [p.w * 0.1, p.h * 0.2, p.w * 0.9, p.h * 0.84] : [p.w * 0.5, p.h * 0.16, p.w * 0.94, p.h * 0.82];
  const probe = eyeOf({ yaw, pitch, far, zoom: 1, x: 0, y: 0 });
  const flat = o.p.map(([x, y]) => probe((x - mx) / half, 0, (y - my) / half));
  const [xs, ys] = [flat.map((q) => q[0]), flat.map((q) => q[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const zoom = Math.min((box[2] - box[0]) / Math.max(0.1, x1 - x0), (box[3] - box[1]) / Math.max(0.1, y1 - y0));
  const eye = eyeOf({ yaw, pitch, far, zoom, x: (box[0] + box[2]) / 2 - ((x0 + x1) / 2) * zoom, y: (box[1] + box[3]) / 2 - ((y0 + y1) / 2) * zoom });
  const at = ([x, y]: [number, number], up = 0) => eye((x - mx) / half, up, (y - my) / half);
  return { o, at, eye, size: zoom / 300 };
}

type Dot = { i: number; place: number; x: number; y: number; k: number; where: number };
/** Where the cars that still run are drawn: behind the first by their true part of a lap. */
function field(p: Pen, d: RaceLightData, s: ReturnType<typeof scene>): Dot[] {
  const run = d.run;
  if (!run) return [];
  const m = raceMoment(run, d.now);
  const head = (m.lead * turnsOf(run)) / run.laps;
  return m.order.flatMap((i, n) => {
    const x = m.cars[i];
    if (x.d == null || x.out) return [];
    const where = head - (m.lead - x.d);
    const [px, py, k] = s.at(s.o.at(where));
    return [{ i, place: n + 1, x: px, y: py, k, where }];
  });
}
const mast = (place: number) => [0, 0.42, 0.3, 0.18][place] ?? 0;

function paint(p: Pen, d: RaceLightData) {
  const { c, ink, grow } = p;
  const s = scene(p, d);
  const { o, at, eye } = s;
  const n = o.p.length;
  const alone = !d.run;
  const dots = field(p, d, s);
  const first = tint(dots.length ? d.run!.cars[dots[0].i].color : d.color, ink, ink.accent);
  const mid = eye(0, 0, 0);
  shine(p);
  halo(p, mid[0], mid[1], p.h * 0.9, first, 0.1 * smooth(grow * 2));
  c.lineCap = "round";
  c.lineJoin = "round";
  // Rings on the ground, to give the eye a floor.
  for (const r of [0.45, 0.9, 1.35]) {
    c.beginPath();
    for (let i = 0; i <= 72; i++) { const [x, y] = eye(Math.cos((i / 72) * TAU) * r, 0, Math.sin((i / 72) * TAU) * r); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.strokeStyle = ink.line; c.lineWidth = 1; c.globalAlpha = 0.24 * smooth(grow * 2 - r * 0.3); c.stroke();
  }
  // The road, brighter and wider where it is nearer.
  const lit = Math.ceil(out(grow * 1.3) * (n - 1));
  const pts = o.p.map((q) => at(q));
  const road = alone ? first : ink.paper ? "#54475a" : "#8d7ab0";
  // Alone it shines like a tube: one skirt for the whole of it, so that no joint shows.
  if (alone && !ink.paper) for (const [wide, a] of [[44, 0.045], [26, 0.07], [13, 0.13]]) {
    c.strokeStyle = road; c.lineWidth = wide * mid[2]; c.globalAlpha = a;
    c.beginPath(); pts.slice(0, lit + 1).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
  }
  for (const [wide, a] of ink.paper ? [[5, 0.18], [alone ? 2.6 : 1.6, 0.9]] : alone ? [[5, 0.9]] : [[16, 0.04], [6.5, 0.07], [2, 0.38]]) {
    for (let i = 0; i < lit; i++) {
      const [p0, p1] = [pts[i], pts[i + 1]];
      const near = (p0[2] + p1[2]) / 2;
      c.strokeStyle = road; c.lineWidth = wide * near ** 1.6; c.globalAlpha = Math.min(1, a * near ** 2);
      c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    }
  }
  if (!ink.paper) for (let i = 0; i < lit; i++) { const [p0, p1] = [pts[i], pts[i + 1]]; c.strokeStyle = "#ffffff"; c.lineWidth = (alone ? 1.9 : 0.9) * p0[2]; c.globalAlpha = Math.min(1, (alone ? 0.95 : 0.1) * p0[2] ** 2); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
  gate(p, s, alone ? 0 : smooth((d.now - 0.96) / 0.04), first);
  // Each car pulls its light behind it along the road.
  const speed = d.now > 0 && d.now < 1 ? smooth(d.now * 14) * mix(1, 0.6, smooth((d.now - 0.85) / 0.15)) : 0;
  for (const dot of dots.toReversed()) {
    const car = d.run!.cars[dot.i];
    const come = turn(grow, dot.place - 1, dots.length, 0.45) * (p.at >= 0 && p.at !== dot.i ? 0.25 : 1);
    if (come <= 0) continue;
    const top = dot.place <= 3 || p.at === dot.i;
    const col = tint(car.color, ink);
    const tail = (top ? 0.05 : 0.026) + speed * (top ? 0.11 : 0.055);
    const steps = top ? 26 : 12;
    let from: [number, number, number] = [dot.x, dot.y, dot.k];
    for (let i = 1; i <= steps; i++) {
      const to = at(o.at(dot.where - (tail * i) / steps));
      c.strokeStyle = col; c.globalAlpha = Math.min(1, (1 - (i - 1) / steps) ** 1.8 * come * (top ? 0.95 : 0.6)); c.lineWidth = (top ? 7.5 : 5) * s.size * from[2] ** 1.5 * (1 - (i / steps) * 0.8);
      c.beginPath(); c.moveTo(from[0], from[1]); c.lineTo(to[0], to[1]); c.stroke();
      from = to;
    }
    if (dot.place <= 3) {
      const [mx, my] = at(o.at(dot.where), mast(dot.place) * out(come));
      const g = c.createLinearGradient(dot.x, dot.y, mx, my);
      g.addColorStop(0, col); g.addColorStop(1, alpha(col, 0.15));
      c.globalAlpha = 0.9 * come; c.strokeStyle = g; c.lineWidth = 1.5; c.beginPath(); c.moveTo(dot.x, dot.y); c.lineTo(mx, my); c.stroke();
    }
    halo(p, dot.x, dot.y, (top ? 38 : 26) * s.size * dot.k ** 1.3, col, 0.8 * come);
    c.globalAlpha = come; c.fillStyle = ink.paper ? col : top ? "#ffffff" : col;
    c.beginPath(); c.arc(dot.x, dot.y, Math.max(1.6, (top ? 5.2 : 4.1) * s.size * dot.k ** 1.3), 0, TAU); c.fill();
    if (!top && !ink.paper) { c.globalAlpha = come * 0.8; c.fillStyle = "#ffffff"; c.beginPath(); c.arc(dot.x, dot.y, Math.max(0.9, 1.9 * s.size * dot.k ** 1.3), 0, TAU); c.fill(); }
  }
  c.globalAlpha = 1;
  plain(p);
}

/** The line, as a gate over the road. It lights up when the first car comes to it. */
function gate(p: Pen, { o, at }: ReturnType<typeof scene>, done: number, col: string) {
  const { c, ink, grow } = p;
  const [a, b] = [o.at(-0.004), o.at(0.004)];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const wide = Math.max(o.to[0] - o.from[0], o.to[1] - o.from[1]) * 0.038;
  const across = [(-(b[1] - a[1]) / len) * wide, ((b[0] - a[0]) / len) * wide];
  const [x, y] = o.p[0];
  const post = (k: number, up: number) => at([x + across[0] * k, y + across[1] * k], up);
  const [g0, t0, t1, g1] = [post(-1, 0), post(-1, 0.13), post(1, 0.13), post(1, 0)];
  const path = () => { c.beginPath(); c.moveTo(g0[0], g0[1]); c.lineTo(t0[0], t0[1]); c.lineTo(t1[0], t1[1]); c.lineTo(g1[0], g1[1]); };
  const show = smooth(grow * 3);
  if (done > 0 && !ink.paper) for (const [w, k] of [[15, 0.09], [7, 0.16]]) { c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = k * done * show; path(); c.stroke(); }
  c.strokeStyle = ink.fg; c.lineWidth = mix(1.5, 3, done); c.globalAlpha = mix(0.7, 1, done) * show; path(); c.stroke();
  c.lineWidth = 1; c.globalAlpha = 0.6 * show; c.beginPath(); c.moveTo(g0[0], g0[1]); c.lineTo(g1[0], g1[1]); c.stroke();
}

type Box = [x: number, y: number, w: number, h: number];
/** Where each name stood last: it keeps its side as long as there is room. */
const sides = new Map<number, number>();
function words(p: Pen, d: RaceLightData) {
  if (!d.run) return;
  const s = scene(p, d);
  const taken: Box[] = [];
  const dots = field(p, d, s);
  const right = p.w - (p.narrow ? 6 : 300);
  const shown = dots.filter((dot) => dot.place <= (p.narrow && d.now < 1 ? 1 : 3) || dot.i === p.at);
  for (const dot of shown) {
    const car = d.run.cars[dot.i];
    const come = turn(p.grow, dot.place - 1, dots.length, 0.45);
    const [x, y] = s.at(s.o.at(dot.where), mast(dot.place) * out(come));
    const a = smooth(come * 2 - 1) * (p.at >= 0 && p.at !== dot.i ? 0.35 : 1);
    const lead = dot.place === 1;
    const size = p.narrow ? (lead ? 15 : 12) : lead ? 20 : 15;
    const gap = d.now >= 1 && !p.narrow ? car.gap : "";
    const tall = gap ? size + 15 : size + 3;
    const wide = Math.max(car.short.length * size * 0.76, gap.length * 7.4) + 16;
    const places = [0, -tall - 6, tall + 6, -2 * tall - 12].flatMap((down) => [[false, down], [true, down]] as [boolean, number][]);
    const spot = ([left, down]: [boolean, number]): Box => [left ? x - wide : x, y - size * 0.6 + down, wide, tall];
    const free = (b: Box) => b[0] > 4 && b[0] + b[2] < right && b[1] > 46 && b[1] + b[3] < p.h && taken.every((q) => b[0] > q[0] + q[2] + 4 || b[0] + b[2] < q[0] - 4 || b[1] > q[1] + q[3] + 2 || b[1] + b[3] < q[1] - 2);
    const was = sides.get(car.id) ?? 0;
    const pick = [was, ...places.keys()].find((n) => free(spot(places[n])));
    // A name without a place of its own is left out: the order beside the picture has it.
    if (pick == null) continue;
    sides.set(car.id, pick);
    const box = spot(places[pick]);
    taken.push(box);
    const [tx, align] = places[pick][0] ? [x - 10, "right" as const] : [x + 10, "left" as const];
    const ty = box[1] + size * 0.6;
    p.c.globalAlpha = a; p.c.fillStyle = tint(car.color, p.ink); p.c.fillRect(places[pick][0] ? x - 4 : x + 1, box[1] - 1, 3, tall); p.c.globalAlpha = 1;
    clear(p, car.short, tx, ty, size, { face: "sans", weight: 850, align, a });
    if (gap) clear(p, gap, tx, ty + size * 0.5 + 9, 12, { align, a });
  }
}

function hit(x: number, y: number, w: number, h: number, d: RaceLightData) {
  if (!d.run) return -1;
  const p = { w, h, grow: 1, t: 0, look: [0, 0], narrow: w < 720, at: -1 } as unknown as Pen;
  let [best, least] = [-1, 26];
  for (const dot of field(p, d, scene(p, d))) { const far = Math.hypot(dot.x - x, dot.y - y); if (far < least) [best, least] = [dot.i, far]; }
  return best;
}

const art: Art<RaceLightData> = { paint, words, hit, alive: true, takes: 1.8, rest: 0, bloom: 0.5 };

/** The circuit as a road of light and, when the times of a race are stored, its cars at one moment of it. */
export function RaceLight({ data, label }: { data: RaceLightData; label: string }) {
  const cars = data.run?.cars;
  return <Light data={data} art={art} label={label} says={cars && ((i) => `${cars[i].name}: ${cars[i].place ? `P${cars[i].place}, ${cars[i].gap}` : cars[i].out ?? "—"}`)} href={cars && ((i) => `/drivers/${cars[i].id}`)} />;
}
