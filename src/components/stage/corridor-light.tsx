"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, tint, tube, turn, type Pen } from "./light";
import { clear } from "./words";

/** One race: who won it and in whose colour, and the best place of the followed team among the cars that ran. */
export type Gate = { id: number; name: string; winner: string; color: string | null; /** Set on the first race of a season. */ year: number | null; best: number | null; cars: number };
export type CorridorData = { gates: Gate[]; own: { name: string; color: string | null } | null };

const HIGH = 1;
type Spot = [number, number, number];
type View = { /** Where race `i` stands, `side` from 0 to 1 across its gate, `y` from the floor (0) to the beam (1). */ at: (i: number, side: number, y: number) => Spot; thick: number };
const kept = new WeakMap<CorridorData, Spot[][]>();

/** The gates stand beside one another on a line that comes from the far left to the reader on the right, so that they can be read from left to right. */
function viewOf(p: Pick<Pen, "w" | "h" | "t" | "look" | "narrow">, d: CorridorData): View {
  const n = d.gates.length;
  const eye = eyeOf({
    yaw: p.look[0] * 0.05 + Math.sin(p.t * 0.14) * 0.015, pitch: 0.1 + p.look[1] * 0.03, far: 3.4,
    zoom: p.narrow ? Math.min(p.w * 0.33, p.h * 0.46) : Math.min(p.w * 0.19, p.h * 0.46), x: p.narrow ? p.w * 0.46 : p.w * 0.61, y: p.narrow ? p.h * 0.58 : p.h * 0.505,
  });
  // A short career keeps gates of a normal width and stands closer to the reader. A gap is left where a season begins.
  const gaps = d.gates.map(((c) => (g, i) => (c += g.year != null && i ? 1.6 : 0))(0));
  const slots = n + gaps[n - 1];
  const full = Math.max(slots, 16);
  const place = (s: number): [number, number] => { const u = 1 - (slots - s) / full; return [mix(-1.5, 1.32, u), mix(-1.5, 0.7, u ** 1.2)]; };
  return { thick: clamp(26 / full, 0.3, 1), at: (i, side, y) => { const [x, z] = place(i + gaps[i] + 0.1 + side * 0.8); return eye(x, y * 1.18 - 0.5, z); } };
}
/** Where in the gate a finishing place stands: the winner at the beam, the last car at the floor. */
const heightOf = (g: Gate) => (g.best == null ? null : HIGH * (1 - (g.best - 1) / Math.max(1, g.cars - 1)));

function paint(p: Pen, d: CorridorData) {
  const { c, ink } = p;
  const n = d.gates.length;
  const { at, thick } = viewOf(p, d);
  const seen: Spot[][] = [];
  shine(p);
  c.lineCap = "butt"; c.lineJoin = "round";
  d.gates.forEach((g, i) => {
    const come = out(turn(p.grow, i, n, 0.35));
    const quad = [at(i, 0, 0), at(i, 0, HIGH), at(i, 1, HIGH), at(i, 1, 0)];
    seen.push(quad);
    if (come <= 0) return;
    const col = tint(g.color, ink);
    const on = p.at === i;
    const dim = p.at < 0 || on ? 1 : 0.4;
    // It grows from the floor to the beam.
    const [a, b, e, f] = [quad[0], at(i, 0, come), at(i, 1, come), quad[3]];
    const k = a[2];
    const glass = c.createLinearGradient(0, b[1], 0, a[1]);
    const strong = (ink.paper ? 0.55 : 0.4) * (on ? 1.7 : 1);
    glass.addColorStop(0, alpha(col, strong)); glass.addColorStop(0.5, alpha(col, strong * 0.36)); glass.addColorStop(1, alpha(col, strong * 0.1));
    c.globalAlpha = dim * mix(0.6, 1, clamp(k)); c.fillStyle = glass;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(e[0], e[1]); c.lineTo(f[0], f[1]); c.fill();
    c.globalAlpha = 0.3 * dim; c.strokeStyle = col; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.moveTo(e[0], e[1]); c.lineTo(f[0], f[1]); c.stroke();
    // The beam says who won.
    c.globalAlpha = dim * 0.95; c.lineWidth = Math.max(1.4, 4.2 * thick ** 0.5 * k ** 1.2); c.strokeStyle = on && !ink.paper ? "#ffffff" : col;
    c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(e[0], e[1]); c.stroke();
    // The floor gives it back, weaker the further down.
    const [low, lo2] = [at(i, 0, -0.3), at(i, 1, -0.3)];
    const back = c.createLinearGradient(0, a[1], 0, low[1]);
    back.addColorStop(0, alpha(col, 0.16)); back.addColorStop(1, alpha(col, 0));
    c.globalAlpha = come * dim * (ink.paper ? 0.4 : 1); c.fillStyle = back;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(f[0], f[1]); c.lineTo(lo2[0], lo2[1]); c.lineTo(low[0], low[1]); c.fill();
  });
  kept.set(d, seen);
  // The followed team: one line through the races, broken where neither car was classified.
  const own = tint(d.own?.color, ink, ink.fg);
  const far = smooth(p.grow * 1.6 - 0.6) * n;
  const runs: { q: Spot; i: number }[][] = [];
  let open = false;
  d.gates.forEach((g, i) => {
    const y = heightOf(g);
    if (y == null || i >= far) { open = false; return; }
    if (!open) runs.push([]);
    open = true;
    runs.at(-1)!.push({ q: at(i, 0.5, y), i });
  });
  const dim = p.at < 0 ? 1 : 0.6;
  for (const run of runs) for (let i = 1; i < run.length; i++) {
    const [a, b] = [run[i - 1].q, run[i].q];
    tube(p, () => { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }, own, Math.max(1.1, 2.3 * b[2] * thick ** 0.3), 0.75, "#ffffff", 0.9 * dim);
  }
  c.globalAlpha = 1;
  for (const run of runs) for (const { q: [x, y, k], i } of run) {
    if (thick < 0.4 && p.at !== i && i !== n - 1 && d.gates[i].best! > 3) continue;
    c.fillStyle = ink.paper ? own : "#ffffff"; c.beginPath(); c.arc(x, y, (p.at === i ? 5 : 2.7) * k, 0, 7); c.fill();
  }
  const end = runs.at(-1)?.at(-1);
  if (end) halo(p, end.q[0], end.q[1], 26, own, 0.4);
  plain(p);
}

function words(p: Pen, d: CorridorData) {
  const n = d.gates.length;
  const { at } = viewOf(p, d);
  const a = smooth(p.grow * 4 - 3);
  // The years stand on the floor under the first race of each.
  let left = Infinity;
  for (let i = n - 1; i >= 0; i--) {
    const year = d.gates[i].year;
    if (year == null) continue;
    const [x, y, k] = at(i, 0, 0);
    const size = clamp((p.narrow ? 15 : 27) * k, 11, 34);
    if (x + size * 3 > left) continue;
    left = x;
    clear(p, String(year), x, y + size * 0.95, size, { face: "sans", weight: 850, a: smooth(p.grow * 3 - 1) });
  }
  // Whoever won several in a row is named over the longest of those runs, where there is room.
  const runs: { from: number; to: number; who: string }[] = [];
  d.gates.forEach((g, i) => { const r = runs.at(-1); if (r && r.who === g.winner && g.year == null) r.to = i; else runs.push({ from: i, to: i, who: g.winner }); });
  const taken: [number, number][] = [];
  let room = p.narrow ? 2 : 5;
  for (const r of runs.map((r, i) => ({ ...r, last: i === runs.length - 1 })).sort((x, y) => y.to - y.from - (x.to - x.from) || y.to - x.to)) {
    if (!room) break;
    const long = r.to - r.from + 1;
    if (long < 2 && n > 6) break;
    const [q, z] = [at(r.from, 0, HIGH), at(r.to, 1, HIGH)];
    const says = long > 1 ? `${r.who} ×${long}` : r.who;
    const size = clamp(15 * q[2], 11, 18);
    const wide = says.length * size * 0.7;
    const x = clamp((q[0] + z[0]) / 2, wide / 2 + 6, p.w - wide / 2 - (p.narrow ? 8 : 60));
    if (taken.some(([m, l]) => Math.abs(m - x) < (l + wide) / 2 + 14)) continue;
    taken.push([x, wide]);
    room--;
    clear(p, says, x, Math.max(q[1], z[1]) - size * 1.3 - Math.abs(q[1] - z[1]), size, { face: "sans", weight: 750, align: "center", a: a * (p.at >= 0 && (p.at < r.from || p.at > r.to) ? 0.35 : 1) });
  }
  // The followed team has its last place at the end of its line.
  const last = d.gates.findLastIndex((g) => g.best != null);
  if (last < 0 || !d.own || p.narrow) return;
  const [x, y] = at(last, 1, heightOf(d.gates[last])!);
  const wide = d.own.name.length * 7.4;
  const [tx, align] = x + 18 + wide < p.w - 10 ? [x + 18, "left" as const] : [at(last, 0, 0.5)[0] - 8, "right" as const];
  clear(p, `P${d.gates[last].best}`, tx, y - 9, 26, { face: "sans", weight: 850, align, a });
  clear(p, d.own.name, tx, y + 14, 12, { align, a });
}

function hit(x: number, y: number, _w: number, _h: number, d: CorridorData) {
  return kept.get(d)?.findIndex(([a, b, , f]) => x >= a[0] - 1 && x <= f[0] + 1 && y > b[1] - 16 && y < Math.max(a[1], f[1]) + 10) ?? -1;
}

const art: Art<CorridorData> = { paint, words, hit, alive: true, takes: 2.8, rest: 0, bloom: 0.34 };

/** Every race as a gate of light from the first to the newest, with the line of one team running through them. */
export function CorridorLight({ data, label }: { data: CorridorData; label: string }) {
  return <Light data={data} art={art} label={label} className="stage-art corridor-art" says={(i) => { const g = data.gates[i]; return `${g.name}: ${g.winner}${g.best != null && data.own ? `, ${data.own.name} P${g.best}` : ""}`; }} href={(i) => `/races/${data.gates[i].id}`} />;
}
