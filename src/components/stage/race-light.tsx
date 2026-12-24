"use client";

import { Light, type Art } from "./canvas";
import { alpha, eyeOf, halo, out, outline, plain, shine, smooth, TAU, tint, turn, word, type Pen } from "./light";

export type FlagCar = { id: number; name: string; short: string; color: string | null; place: number; /** Shares of a lap behind the winner at the flag, and whole laps. */ behind: number; laps: number; gap: string };
/** Without cars the circuit stands alone, in the colour of the winner or, before the race, in the accent. */
export type RaceLightData = { path: string; cars: FlagCar[]; color?: string | null };

const lines = new Map<string, ReturnType<typeof outline>>();
const line = (path: string) => lines.get(path) ?? (lines.set(path, outline(path)), lines.get(path)!);

/** Seconds the field takes for one lap of the picture. */
const LAP = 30;
/** The circuit lies on the ground and turns slowly. One unit is half of its longer side. */
function scene(p: Pen, path: string) {
  const o = line(path);
  const [mx, my] = [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2];
  const half = Math.max(...o.p.map(([x, y]) => Math.hypot(x - mx, y - my)));
  const eye = eyeOf({
    yaw: 0.5 + p.t * 0.045 + p.look[0] * 0.12 - (1 - out(p.grow)) * 0.9,
    pitch: 0.72 + p.look[1] * 0.06,
    far: 3.4,
    zoom: p.narrow ? p.w * 0.4 : Math.min(p.w * 0.255, p.h * 0.56),
    x: p.narrow ? p.w * 0.5 : p.w * 0.715,
    y: p.narrow ? p.h * 0.52 : p.h * 0.58,
  });
  const at = ([x, y]: [number, number], up = 0) => eye((x - mx) / half, up, (y - my) / half);
  return { o, at, eye, head: (p.t / LAP) % 1 };
}

function paint(p: Pen, d: RaceLightData) {
  const { c, ink, grow } = p;
  const { o, at, eye, head } = scene(p, d.path);
  const n = o.p.length;
  const alone = !d.cars.length;
  const first = tint(d.cars[0]?.color ?? d.color, ink, ink.accent);
  const mid = eye(0, 0, 0);
  shine(p);
  halo(p, mid[0], mid[1], p.h * 0.95, first, 0.1 * smooth(grow * 2));
  c.lineCap = "round";
  c.lineJoin = "round";
  // Rings on the ground, to give the eye a floor.
  for (const r of [0.45, 0.9, 1.35, 1.8]) {
    c.beginPath();
    for (let i = 0; i <= 72; i++) { const [x, y] = eye(Math.cos((i / 72) * TAU) * r, 0, Math.sin((i / 72) * TAU) * r); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.strokeStyle = ink.line; c.lineWidth = 1; c.globalAlpha = (r > 1.5 ? 0.12 : 0.26) * smooth(grow * 2 - r * 0.3); c.stroke();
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
  for (const [wide, a] of ink.paper ? [[5, 0.18], [alone ? 2.6 : 1.6, 0.9]] : alone ? [[5, 0.9]] : [[17, 0.05], [7, 0.09], [2.1, 0.75]]) {
    for (let i = 0; i < lit; i++) {
      const [p0, p1] = [pts[i], pts[i + 1]];
      const near = (p0[2] + p1[2]) / 2;
      c.strokeStyle = road; c.lineWidth = wide * near ** 1.6; c.globalAlpha = Math.min(1, a * near ** 2.2);
      c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    }
  }
  if (!ink.paper) for (let i = 0; i < lit; i++) { const [p0, p1] = [pts[i], pts[i + 1]]; c.strokeStyle = "#ffffff"; c.lineWidth = (alone ? 1.9 : 0.9) * p0[2]; c.globalAlpha = Math.min(1, (alone ? 0.95 : 0.5) * p0[2] ** 2); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
  // The line, as a gate of light.
  const [a, b] = [o.p[0], o.p[1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const across = [(-(b[1] - a[1]) / len) * 7, ((b[0] - a[0]) / len) * 7];
  const [g0, g1] = [at([a[0] - across[0], a[1] - across[1]]), at([a[0] + across[0], a[1] + across[1]])];
  const [t0, t1] = [at([a[0] - across[0], a[1] - across[1]], 0.11), at([a[0] + across[0], a[1] + across[1]], 0.11)];
  c.globalAlpha = 0.9 * smooth(grow * 3); c.strokeStyle = ink.fg; c.lineWidth = 1.5; c.beginPath(); c.moveTo(g0[0], g0[1]); c.lineTo(t0[0], t0[1]); c.lineTo(t1[0], t1[1]); c.lineTo(g1[0], g1[1]); c.closePath(); c.stroke();
  // The cars, as far apart as they were when the winner finished. Each pulls its light behind it along the road.
  [...d.cars].reverse().forEach((car) => {
    const come = turn(grow, car.place - 1, d.cars.length, 0.45);
    if (come <= 0) return;
    const col = tint(car.color, ink);
    const top = car.place <= 3;
    const where = head - car.behind * out(come);
    const steps = top ? 30 : 12;
    const tail = car.place === 1 ? 0.13 : top ? 0.1 : 0.032;
    let from = at(o.at(where));
    const [x, y, k] = from;
    for (let i = 1; i <= steps; i++) {
      const to = at(o.at(where - (tail * i) / steps));
      const f = (1 - (i - 1) / steps) ** 1.8 * come;
      c.strokeStyle = col; c.globalAlpha = Math.min(1, f * (top ? 0.95 : 0.55)); c.lineWidth = (top ? 5 : 2.6) * from[2] ** 1.4 * (1 - (i / steps) * 0.75);
      c.beginPath(); c.moveTo(from[0], from[1]); c.lineTo(to[0], to[1]); c.stroke();
      from = to;
    }
    // The first three carry their name on a mast.
    if (top) {
      const [mx, my] = at(o.at(where), mast(car.place) * out(come));
      const g = c.createLinearGradient(x, y, mx, my);
      g.addColorStop(0, col); g.addColorStop(1, alpha(col, 0.15));
      c.globalAlpha = 0.9 * come; c.strokeStyle = g; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(mx, my); c.stroke();
    }
    halo(p, x, y, (top ? 26 : 12) * k, col, 0.8 * come);
    c.globalAlpha = come; c.fillStyle = ink.paper ? col : top ? "#ffffff" : col;
    c.beginPath(); c.arc(x, y, (top ? 3.4 : 1.9) * k, 0, TAU); c.fill();
  });
  c.globalAlpha = 1;
  plain(p);
}
const mast = (place: number) => [0, 0.56, 0.42, 0.27][place];

type Box = [x: number, y: number, w: number, h: number];
function words(p: Pen, d: RaceLightData) {
  const { o, at, head } = scene(p, d.path);
  const taken: Box[] = [];
  for (const car of d.cars.slice(0, 3)) {
    const come = turn(p.grow, car.place - 1, d.cars.length, 0.45);
    const [x, y] = at(o.at(head - car.behind), mast(car.place) * out(come));
    const a = smooth(come * 2 - 1);
    const wide = Math.max(car.short.length * (car.place === 1 ? 13 : 10.5), car.gap.length * 6.7) + 16;
    // Cars that ran together stand close: the later name takes the other side of its mast, or a place above or below.
    const spot = (left: boolean, up: number): Box => [left ? x - wide : x, y - 32 - up, wide, 34];
    const edge = x > p.w - 150;
    const [left, up] = [0, 38, -46, 76].flatMap((up) => [[edge, up], [!edge, up]] as [boolean, number][]).find(([l, up]) => { const b = spot(l, up); return b[0] > 4 && b[0] + b[2] < p.w - 4 && b[1] > 48 && taken.every((q) => b[0] > q[0] + q[2] || b[0] + b[2] < q[0] || b[1] > q[1] + q[3] || b[1] + b[3] < q[1]); }) ?? [edge, 0];
    taken.push(spot(left, up));
    const col = tint(car.color, p.ink);
    p.c.globalAlpha = a; p.c.fillStyle = col; p.c.fillRect(left ? x - 3 : x, y - 30 - up, 3, 30 + Math.max(0, up)); p.c.globalAlpha = 1;
    const [tx, align] = left ? [x - 11, "right" as const] : [x + 11, "left" as const];
    word(p, car.short, tx, y - 22 - up, { face: "sans", weight: 800, size: car.place === 1 ? 17 : 14, align, a });
    word(p, car.gap, tx, y - 5 - up, { size: 11, color: p.ink.mute, align, a });
  }
}

const art: Art<RaceLightData> = { paint, words, alive: true, takes: 2.6, rest: 7, bloom: 0.5 };

/** The circuit as a road of light, with every classified car where it was as the winner finished. */
export function RaceLight({ data, label }: { data: RaceLightData; label: string }) {
  return <Light data={data} art={art} label={label} />;
}
