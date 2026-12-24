"use client";

import { fmtPercent } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, unturned, type Pen } from "./light";
import { mark, nearest, type Spot } from "./ops";
import { clear } from "./words";

/** One building: its name, stored level (0: not built) and stored condition as a share. */
export type Building = [name: string, level: number, condition: number | null];
export type Campus = { id: number; name: string; short: string; color: string | null; total: number; buildings: Building[] };
export type CampusLightData = { /** Stands in front. */ own: Campus; others: Campus[] };

type Shape = { x: number; z: number; w: number; d: number; round?: number; top?: "pad" | "teeth" | "dome" };
/** The plan of a campus. The save holds no places, so every constructor gets the same one. */
const PLAN: Record<string, Shape> = {
  "Factory": { x: -0.95, z: -0.72, w: 1.05, d: 0.52, top: "teeth" },
  "Wind Tunnel": { x: 0.5, z: -0.86, w: 1.2, d: 0.26, round: 7 },
  "Design Centre": { x: 0.12, z: -0.34, w: 0.5, d: 0.42 },
  "CFD Simulator": { x: 0.86, z: -0.36, w: 0.34, d: 0.34 },
  "Car Part Test Centre": { x: -0.62, z: -0.16, w: 0.56, d: 0.3 },
  "Suspension Simulator": { x: 1.4, z: -0.5, w: 0.36, d: 0.46 },
  "Race Simulator": { x: -1.3, z: -0.06, w: 0.4, d: 0.4, round: 9 },
  "Team Hub": { x: 0.02, z: 0.28, w: 0.6, d: 0.42 },
  "Board Room": { x: 0.62, z: 0.14, w: 0.26, d: 0.26 },
  "Scouting Department": { x: 1.06, z: 0.12, w: 0.36, d: 0.26 },
  "Hospitality Area": { x: -0.66, z: 0.38, w: 0.56, d: 0.24 },
  "Memorabilia Room": { x: -1.3, z: 0.52, w: 0.32, d: 0.32, round: 2 },
  "Tour Centre": { x: 0.62, z: 0.68, w: 0.4, d: 0.4, round: 9 },
  "Weather Centre": { x: 1.5, z: 0.34, w: 0.22, d: 0.22, round: 2, top: "dome" },
  "Helipad": { x: 1.24, z: 0.78, w: 0.42, d: 0.42, round: 9, top: "pad" },
  "Medical Bay Upgrade": { x: -0.36, z: 0.82, w: 0.3, d: 0.22 },
};
/** Plots for buildings the plan does not know. */
const SPARE: Shape[] = [-1.0, -0.7, -0.02, 0.26].map((x) => ({ x, z: 0.9, w: 0.22, d: 0.2 }));
const [WIDE, DEEP] = [1.82, 1.16];
/** Height of a level, which is built as two storeys. */
const LEVEL = 0.15;
const STOREYS = 2;

type Ground = [number, number];
/** The outline of a building on the ground, walked so that the outside is on the left. */
function foot(s: Shape): Ground[] {
  const [a, b] = [s.w / 2, s.d / 2];
  if (!s.round) return [[s.x - a, s.z + b], [s.x + a, s.z + b], [s.x + a, s.z - b], [s.x - a, s.z - b]];
  const r = Math.min(a, b) * (s.round > 4 ? 1 : 0.6);
  const pts: Ground[] = [];
  for (const [cx, cz, from] of [[s.x + a - r, s.z + b - r, 1], [s.x + a - r, s.z - b + r, 0], [s.x - a + r, s.z - b + r, 3], [s.x - a + r, s.z + b - r, 2]] as const)
    for (let i = 0; i <= s.round; i++) { const t = ((from - i / s.round) * Math.PI) / 2; pts.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); }
  return pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.004);
}
type Pane = { wall: number; from: number; to: number; floor: number; lit: boolean };
type House = { at: number; name: string; level: number; condition: number | null; shape: Shape; foot: Ground[]; panes: Pane[]; lit: number };

const built = new WeakMap<Campus, House[]>();
/** Outlines and windows of a campus. The lit share of all windows of a building is its condition, to the nearest window. */
function houses(campus: Campus): House[] {
  const known = built.get(campus);
  if (known) return known;
  let spare = 0;
  const list = campus.buildings.map(([name, level, condition], at): House => {
    const shape = PLAN[name] ?? SPARE[spare++ % SPARE.length];
    const outline = foot(shape);
    const panes: Pane[] = [];
    outline.forEach((a, wall) => {
      const b = outline[(wall + 1) % outline.length];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (long < 0.02) return;
      const n = Math.max(1, Math.round(long / 0.05));
      for (let floor = 0; floor < level * STOREYS; floor++) for (let i = 0; i < n; i++) panes.push({ wall, floor, from: (i + 0.24) / n, to: (i + 0.76) / n, lit: false });
    });
    const lit = Math.round(panes.length * clamp(condition ?? 0));
    // Spread evenly by the golden ratio: the same windows every time, on every side alike.
    panes.map((_, i) => [((i + 1) * 0.6180339887 + at * 0.37) % 1, i]).sort((x, y) => x[0] - y[0]).slice(0, lit).forEach(([, i]) => { panes[i].lit = true; });
    return { at, name, level, condition, shape, foot: outline, panes, lit };
  });
  built.set(campus, list);
  return list;
}

type View = { eye: ReturnType<typeof eyeOf>; yaw: number };
const WARM = "#ffd69a";

/** A whole campus: ground, then the buildings from far to near. `rise` lets them grow, `on` lights the windows. */
function campus(p: Pen, v: View, [ox, oz]: Ground, one: Campus, k: { rise: number; on: number; dim: number; at: number; detail: boolean }) {
  const { c, ink } = p;
  const [sy, cy] = [Math.sin(v.yaw), Math.cos(v.yaw)];
  const col = tint(one.color, ink);
  const at = (x: number, y: number, z: number) => v.eye(ox + x, y, oz + z);
  const path = (pts: Ground[], y: number) => { c.beginPath(); pts.forEach(([x, z], i) => { const [a, b] = at(x, y, z); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.closePath(); };
  const list = houses(one);
  // The ground of the campus, edged in the colour of the constructor.
  const edge = foot({ x: 0, z: 0, w: WIDE * 2, d: DEEP * 2, round: 5 });
  plain(p);
  c.fillStyle = ink.paper ? "#e9e4de" : "#09080d"; c.globalAlpha = 0.85 * k.dim * smooth(k.rise * 2);
  path(edge, 0); c.fill();
  shine(p);
  c.strokeStyle = col; c.lineJoin = "round";
  for (const [wide, a] of ink.paper ? [[1, 0.7]] : k.detail ? [[6, 0.05], [1, 0.5]] : [[1, 0.35]]) { c.lineWidth = wide; c.globalAlpha = a * k.dim * smooth(k.rise * 2); path(edge, 0); c.stroke(); }
  if (!ink.paper) { const [x, y, s] = at(0, 0, 0); c.save(); c.translate(x, y); c.scale(1, 0.4); halo(p, 0, 0, s * p.h * 0.85, col, (k.detail ? 0.1 : 0.24) * k.dim * k.on); c.restore(); }
  // Light falls from the windows onto the ground: as much as there are lit ones.
  if (!ink.paper) for (const b of list) if (b.lit) {
    const [x, y, s] = at(b.shape.x, 0, b.shape.z);
    c.save(); c.translate(x, y); c.scale(1, 0.55); halo(p, 0, 0, Math.sqrt(b.lit) * 0.031 * s * p.h, WARM, 0.24 * k.dim * k.on); c.restore();
  }
  for (const b of [...list].sort((a, q) => a.shape.z * cy - a.shape.x * sy - (q.shape.z * cy - q.shape.x * sy))) {
    const tall = b.level * LEVEL * out(k.rise);
    if (!b.level) {
      // Not built: the plot stays empty.
      if (k.detail) { shine(p); c.setLineDash([3, 4]); c.strokeStyle = ink.mute; c.lineWidth = 1; c.globalAlpha = 0.4 * k.dim * k.on; path(b.foot, 0); c.stroke(); c.setLineDash([]); }
      continue;
    }
    const hot = k.at === b.at;
    plain(p);
    const seen = b.foot.map((a, i) => {
      const q = b.foot[(i + 1) % b.foot.length];
      const [nx, nz] = [-(q[1] - a[1]), q[0] - a[0]];
      const long = Math.hypot(nx, nz) || 1;
      if (-nx * sy + nz * cy <= 0.001 * long) return null;
      return { side: (nx * cy + nz * sy) / long, q: [at(a[0], 0, a[1]), at(q[0], 0, q[1]), at(a[0], tall, a[1]), at(q[0], tall, q[1])] };
    });
    for (const w of seen) {
      if (!w) continue;
      c.fillStyle = ink.paper ? (w.side > 0 ? "#f6f2ec" : "#ddd6d0") : w.side > 0 ? "#100d15" : "#08070b";
      c.beginPath(); c.moveTo(w.q[0][0], w.q[0][1]); c.lineTo(w.q[1][0], w.q[1][1]); c.lineTo(w.q[3][0], w.q[3][1]); c.lineTo(w.q[2][0], w.q[2][1]); c.closePath(); c.fill();
    }
    c.fillStyle = ink.paper ? "#fbf8f4" : hot ? "#2a2233" : "#0d0b12"; path(b.foot, tall); c.fill();
    shine(p);
    // The windows. Dark ones are drawn as well: they are the share that is worn.
    const pane = (w: Pane) => {
      const wall = seen[w.wall];
      if (!wall) return;
      const { q } = wall;
      const [y0, y1] = [(w.floor + 0.3) / (b.level * STOREYS), (w.floor + 0.74) / (b.level * STOREYS)];
      const put = (u: number, t: number): [number, number] => [mix(mix(q[0][0], q[1][0], u), mix(q[2][0], q[3][0], u), t), mix(mix(q[0][1], q[1][1], u), mix(q[2][1], q[3][1], u), t)];
      const [e, f, g, h] = [put(w.from, y0), put(w.to, y0), put(w.to, y1), put(w.from, y1)];
      c.moveTo(e[0], e[1]); c.lineTo(f[0], f[1]); c.lineTo(g[0], g[1]); c.lineTo(h[0], h[1]); c.closePath();
    };
    if (k.on > 0) {
      if (k.detail) { c.beginPath(); b.panes.forEach((w) => { if (!w.lit) pane(w); }); c.fillStyle = ink.paper ? "#9c8fa0" : "#7a6fa0"; c.globalAlpha = 0.16 * k.dim; c.fill(); }
      // They come on one after another.
      const many = Math.ceil(b.panes.length * clamp(k.on));
      c.beginPath(); b.panes.forEach((w, i) => { if (w.lit && (i * 7) % b.panes.length < many) pane(w); });
      c.fillStyle = ink.paper ? "#9a5b00" : hot ? "#ffffff" : WARM; c.globalAlpha = (ink.paper ? 0.85 : 0.95) * k.dim; c.fill();
    }
    // The edge of the roof carries the colour.
    c.strokeStyle = hot ? ink.fg : col; c.lineWidth = k.detail ? (hot ? 2 : 1) : 0.6; c.globalAlpha = (ink.paper ? 0.9 : hot ? 1 : k.detail ? 0.6 : 0.4) * k.dim; path(b.foot, tall); c.stroke();
    if (!k.detail) continue;
    c.globalAlpha = 0.26 * k.dim; c.lineWidth = 1;
    const line = (x0: number, z0: number, x1: number, z1: number) => { const [q, r] = [at(x0, tall, z0), at(x1, tall, z1)]; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(r[0], r[1]); c.stroke(); };
    const { x, z, w, d, top } = b.shape;
    if (top === "teeth") for (let i = 1; i < 6; i++) line(x - w / 2 + (w * i) / 6, z + d / 2, x - w / 2 + (w * i) / 6, z - d / 2);
    if (top === "pad") { c.globalAlpha = 0.9 * k.dim; path(foot({ x, z, w: w * 0.72, d: d * 0.72, round: 9 }), tall); c.stroke(); line(x - 0.06, z - 0.08, x - 0.06, z + 0.08); line(x + 0.06, z - 0.08, x + 0.06, z + 0.08); line(x - 0.06, z, x + 0.06, z); }
    if (top === "dome") { const [q, y] = at(x, tall, z); const r = Math.abs(at(x + 0.09, tall, z)[0] - q); c.beginPath(); c.arc(q, y, r, Math.PI, TAU); c.stroke(); }
  }
  c.globalAlpha = 1;
}

const YAW = 0.62;
/** Where the other campuses lie, seen from the first: to the right and behind it. */
const PLACES = ([[-2.9, 4.2], [2.6, 4.6], [-6.8, 5.6], [-0.6, 8.6], [5.4, 9.2], [-5.6, 10.4], [1.8, 13.6], [-3.2, 15], [8.2, 14.4], [-9.8, 13], [-8.6, 18.6]] as const).map(([right, back]): Ground => [right * Math.cos(YAW) + back * Math.sin(YAW), right * Math.sin(YAW) - back * Math.cos(YAW)]);
/** The camera over the first campus. `still` leaves out the drift and the pointer. */
function view(p: Pen, still = false): View {
  const yaw = YAW + (still ? 0 : Math.sin(p.t * 0.09) * 0.06 + p.look[0] * 0.05 - (1 - out(p.grow)) * 0.12);
  const zoom = p.narrow ? p.w * 0.225 : Math.min(p.w * 0.132, p.h * 0.33);
  return { yaw, eye: eyeOf({ yaw, pitch: 0.36 + (still ? 0 : p.look[1] * 0.03), far: 6.4, zoom, x: p.w * (p.narrow ? 0.5 : 0.7), y: p.h * (p.narrow ? 0.68 : 0.74) }) };
}

/** The place whose shift stands for that of everything in the distance. */
const FARTHER = [PLACES[3][0], 0, PLACES[3][1]] as const;
const backs = new WeakMap<CampusLightData, { key: string; el: HTMLCanvasElement }>();
/** The other campuses are painted once: far away, the slow drift only shifts them. */
function distance(p: Pen, d: CampusLightData): HTMLCanvasElement {
  const k = p.c.canvas.width / p.w;
  const key = `${p.w}x${p.h}x${k}x${p.ink.bg}`;
  const known = backs.get(d);
  if (known?.key === key) return known.el;
  const el = document.createElement("canvas");
  [el.width, el.height] = [Math.ceil(p.w * k), Math.ceil(p.h * k)];
  const c = el.getContext("2d")!;
  c.setTransform(k, 0, 0, k, 0, 0);
  const pen: Pen = { ...p, c, grow: 1, look: [0, 0], at: -1 };
  const v = unturned(() => view(pen, true));
  d.others.slice(0, PLACES.length).map((o, i) => ({ o, at: PLACES[i], back: PLACES[i][0] * Math.sin(YAW) - PLACES[i][1] * Math.cos(YAW) })).sort((a, b) => b.back - a.back).forEach(({ o, at, back }) => campus(pen, v, at, o, { rise: 1, on: 1, dim: clamp(1.05 - back * 0.045, 0.35), at: -1, detail: false }));
  backs.set(d, { key, el });
  return el;
}

function paint(p: Pen, d: CampusLightData) {
  const { c, grow } = p;
  const v = view(p);
  const from = view(p, true).eye(...FARTHER);
  const to = v.eye(...FARTHER);
  c.globalAlpha = smooth(grow * 1.6);
  c.drawImage(distance(p, d), to[0] - from[0], to[1] - from[1], p.w, p.h);
  c.globalAlpha = 1;
  // Pointing at another constructor lights its campus and lets the rest step back.
  const other = p.at >= 1000 && p.at - 1000 < PLACES.length ? d.others[p.at - 1000] : undefined;
  if (other) {
    plain(p);
    c.globalAlpha = 0.72; c.fillStyle = p.ink.bg; c.fillRect(0, 0, p.w, p.h); c.globalAlpha = 1;
    campus(p, v, PLACES[p.at - 1000], other, { rise: 1, on: 1, dim: 1, at: -1, detail: true });
  }
  campus(p, v, [0, 0], d.own, { rise: clamp(grow * 1.8), on: clamp(grow * 2 - 0.9), dim: other ? 0.3 : 1, at: p.at, detail: true });
  const spot: Spot[] = [];
  for (const b of houses(d.own)) for (const y of [0, 0.5, 1]) { const [x, q] = v.eye(b.shape.x, y * b.level * LEVEL, b.shape.z); spot.push([x, q, b.at]); }
  d.others.slice(0, PLACES.length).forEach((_, i) => { for (const dx of [-0.9, 0, 0.9]) { const [x, y] = v.eye(PLACES[i][0] + dx, 0.1, PLACES[i][1]); spot.push([x, y, 1000 + i]); } });
  mark(d, spot);
  plain(p);
}

function words(p: Pen, d: CampusLightData) {
  const { c, ink } = p;
  const v = view(p);
  const a = smooth(p.grow * 3 - 2);
  const list = houses(d.own).filter((b) => b.level > 0);
  // The three highest buildings carry their names, or the one pointed at.
  const named = p.at >= 0 && p.at < 1000 ? list.filter((b) => b.at === p.at) : [...list].sort((x, y) => y.level - x.level || (y.condition ?? 0) - (x.condition ?? 0)).slice(0, p.narrow ? 1 : 3);
  // Every name takes a place of its own: left, right, top, bottom.
  const taken: [number, number, number, number][] = [];
  const free = (l: number, t: number, r: number, b: number) => l > p.w * (p.narrow ? 0.02 : 0.3) && r < p.w - 12 && t > 56 && !taken.some(([x0, y0, x1, y1]) => l < x1 + 8 && r > x0 - 8 && t < y1 + 4 && b > y0 - 4);
  for (const b of named.sort((q, r) => v.eye(r.shape.x, r.level * LEVEL, r.shape.z)[1] - v.eye(q.shape.x, q.level * LEVEL, q.shape.z)[1])) {
    const [x, y] = v.eye(b.shape.x, b.level * LEVEL, b.shape.z);
    const says = `level ${b.level}, ${fmtPercent(b.condition, 0)}`;
    const wide = Math.max(b.name.length * 9.4, says.length * 6.8);
    // A mast grows until its name stands free of the others, to the right of it or to the left.
    const roof = (o: House) => v.eye(o.shape.x, o.level * LEVEL, o.shape.z)[0];
    const crowded = named.some((o) => o !== b && roof(o) > x && roof(o) < x + wide + 16);
    let place: { up: number; right: boolean } | null = null;
    for (let up = v.eye(b.shape.x, b.level * LEVEL + 0.34, b.shape.z)[1]; up > 70 && !place; up -= 8)
      for (const right of crowded ? [false, true] : [true, false]) if (!place && !taken.some(([x0, y0, x1, y1]) => x > x0 - 6 && x < x1 + 6 && up < y1 && y > y0) && free(right ? x : x - 8 - wide, up - 14, right ? x + 8 + wide : x, up + 24)) place = { up, right };
    if (!place) continue;
    const { up, right } = place;
    taken.push([right ? x : x - 8 - wide, up - 14, right ? x + 8 + wide : x, up + 24], [x - 3, up, x + 3, y]);
    const at = right ? x + 8 : x - 8;
    const align = right ? "left" : "right";
    c.globalAlpha = a; c.strokeStyle = ink.fg; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x, up - 8); c.stroke(); c.globalAlpha = 1;
    clear(p, b.name, at, up - 2, 14, { face: "sans", weight: 800, align, a });
    clear(p, says, at, up + 15, 11, { align, a });
  }
  if (!p.narrow) d.others.slice(0, 7).forEach((o, i) => {
    // Under the front edge of its ground, unless a name of the own campus stands there.
    const [x, y, k] = v.eye(PLACES[i][0] - Math.sin(v.yaw) * 1.95, 0, PLACES[i][1] + Math.cos(v.yaw) * 1.95);
    const size = Math.max(11, 14 * k);
    const half = o.short.length * size * 0.34;
    if (y > p.h * 0.8 || !free(x - half, y - size * 0.6, x + half, y + size * 0.6)) return;
    taken.push([x - half, y - size * 0.6, x + half, y + size * 0.6]);
    clear(p, o.short, x, y, size, { face: "sans", weight: 700, align: "center", a: a * (p.at === 1000 + i ? 1 : p.at >= 1000 ? 0.3 : 0.8) });
  });
}

const art: Art<CampusLightData> = { paint, words, swing: 0.4, hit: (x, y, _w, _h, d) => nearest(d, x, y, 46), alive: true, takes: 2.6, rest: 0, bloom: 0.5 };

/** Every headquarters from the air at night. */
export function CampusLight({ data, label }: { data: CampusLightData; label: string }) {
  const says = (i: number) => {
    if (i >= 1000) { const o = data.others[i - 1000]; return `${o.name}: ${o.total} levels in ${o.buildings.filter((b) => b[1] > 0).length} buildings`; }
    const [name, level, condition] = data.own.buildings[i];
    return level ? `${name}: level ${level}, condition ${fmtPercent(condition, 0)}` : `${name}: not built`;
  };
  return <Light data={data} art={art} label={label} says={says} href={(i) => `/teams/${i >= 1000 ? data.others[i - 1000].id : data.own.id}?tab=organisation`} />;
}
