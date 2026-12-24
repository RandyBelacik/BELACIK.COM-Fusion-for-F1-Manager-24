"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, plain, shine, smooth, tint, tube, type Pen } from "./light";
import { clear } from "./words";

/** One race: who won it and in whose colour, and the best place of the followed team among the cars that ran. */
export type Gate = { id: number; name: string; winner: string; color: string | null; /** Set on the first race of a season. */ year: number | null; best: number | null; cars: number };
export type CorridorData = { gates: Gate[]; own: { name: string; color: string | null } | null };

/** Half of the width of a gate and its height, in the units of the corridor. */
const [WIDE, HIGH] = [0.78, 1];
/** How far the newest gate is from the eye. */
const NEAR = 1;

type View = { x: number; y: number; f: number; ex: number; ey: number; cam: number; step: number };
const views = new WeakMap<CorridorData, View>();

/** The eye stands in the corridor and has moved back past every race, the first one ahead of it at the far end. */
function viewOf(p: Pick<Pen, "w" | "h" | "grow" | "t" | "look" | "narrow">, n: number): View {
  // The first race stays large enough to be seen, however long the career is.
  const step = n > 1 ? Math.min(0.62, 21 / (n - 1)) : 0;
  const go = smooth(clamp(p.grow * 1.02));
  // The newest stands back far enough to be seen whole, and a little further with only a few.
  const near = (p.narrow ? 1.85 : 1.72) + Math.max(0, 5 - n) * 0.12;
  return {
    x: p.w * (p.narrow ? 0.36 : 0.545) - p.look[0] * p.w * 0.012,
    y: p.h * (p.narrow ? 0.52 : 0.52) - p.look[1] * p.h * 0.014,
    f: Math.min(p.h * (p.narrow ? 1.02 : 1.2), p.w * (p.narrow ? 0.84 : 0.545)),
    ex: -0.5 + p.look[0] * 0.07,
    ey: 0.44 - p.look[1] * 0.04,
    cam: mix(NEAR * 0.7, (n - 1) * step + near, go) + Math.sin(p.t * 0.32) * 0.05 * go,
    step,
  };
}
const depth = (v: View, i: number) => v.cam - i * v.step;
const place = (v: View, x: number, y: number, z: number): [number, number] => [v.x + ((x - v.ex) * v.f) / z, v.y - ((y - v.ey) * v.f) / z];
/** Where in the gate a finishing place stands: the winner at the beam, the last car at the floor. */
const heightOf = (g: Gate) => (g.best == null ? null : HIGH * (1 - (g.best - 1) / Math.max(1, g.cars - 1)) * 0.94 + 0.02);

function paint(p: Pen, d: CorridorData) {
  const { c, ink } = p;
  const n = d.gates.length;
  const v = viewOf(p, n);
  views.set(d, v);
  shine(p);
  const first = tint(d.gates[0].color, ink, ink.accent);
  const [mx, my] = place(v, 0, HIGH * 0.5, depth(v, 0));
  halo(p, mx, my, p.h * 0.42, first, 0.2 * clamp(0.3 + n * 0.1));
  d.gates.forEach((g, i) => {
    const z = depth(v, i);
    if (z < 0.16) return;
    const k = NEAR / z;
    const col = tint(g.color, ink);
    const start = g.year != null;
    const lit = p.at === i;
    // A gate that has just passed the eye is out of focus and faint; it sharpens as it moves away.
    const come = smooth((z - 0.16) / (0.7 + (1 - p.grow) * Math.min(1.6, n / 45))) * (p.at >= 0 && !lit ? 0.5 : 1);
    const w = WIDE * (start ? 1.16 : 1);
    const h = HIGH * (start ? 1.07 : 1);
    const [l0, l1, r1, r0] = [place(v, -w, 0, z), place(v, -w, h, z), place(v, w, h, z), place(v, w, 0, z)];
    // Far away the gates stand closer than a line is wide: each gives less there, so that the end of the corridor keeps its depth.
    const room = clamp((v.step * v.f * 0.5) / (z * z) / 5, start ? 0.45 : 0.1, 1);
    // The light that hangs in the gate.
    c.globalAlpha = come * Math.min(0.02, 0.42 / n) * (ink.paper ? 0.6 : 1) * (start ? 1.6 : 1) * (lit ? 4 : 1);
    c.fillStyle = col;
    c.fillRect(l1[0], l1[1], r1[0] - l1[0], r0[1] - l1[1]);
    const thick = (start ? 7.5 : 4.4) * k ** 0.86 * (p.narrow ? 0.62 : 1);
    const heat = come * clamp(0.5 + k * 0.5 + (start ? 0.25 : 0) + (lit ? 0.6 : 0), 0, 1) * (lit ? 1 : room);
    tube(p, () => { c.moveTo(...l0); c.lineTo(...l1); c.lineTo(...r1); c.lineTo(...r0); }, col, Math.max(0.75, thick), heat, start || lit ? "#ffffff" : alpha("#ffffff", 0.75));
    // The floor is polished: it gives the posts back, weaker the further down.
    const deep = 0.5 * h;
    for (let q = 0; q < 5; q++) {
      const [y0, y1] = [-(q / 5) * deep, -((q + 1) / 5) * deep];
      c.globalAlpha = come * room * 0.26 * (1 - q / 5) ** 2 * (ink.paper ? 0.5 : 1);
      c.strokeStyle = col; c.lineWidth = Math.max(0.6, thick * 1.3); c.lineCap = "butt";
      c.beginPath();
      for (const x of [-w, w]) { c.moveTo(...place(v, x, y0, z)); c.lineTo(...place(v, x, y1, z)); }
      c.stroke();
    }
    // Where the followed team came in hangs from the beam of this gate, so that it is not read against another one.
    const own = heightOf(g);
    if (own != null && k > 0.16) {
      const [a, b] = [place(v, 0, h, z), place(v, 0, own, z)];
      c.globalAlpha = come * clamp(k * 1.5 - 0.15, 0, 0.8); c.lineWidth = Math.max(0.6, 2.2 * k); c.lineCap = "butt";
      c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
    }
    c.globalAlpha = come * room * 0.32; c.lineWidth = Math.max(0.5, thick * 0.4);
    c.beginPath(); c.moveTo(...l0); c.lineTo(...r0); c.stroke();
  });
  // The followed team: one line through every gate, from the first race to the reader.
  const own = tint(d.own?.color, ink, ink.fg);
  let before: [number, number, number] | null = null;
  const knots: [number, number, number][][] = [];
  d.gates.forEach((g, i) => {
    const z = depth(v, i);
    const y = heightOf(g);
    if (y == null || z < 0.2) { before = null; return; }
    const at: [number, number, number] = [...place(v, 0, y, z), NEAR / z];
    if (!before) knots.push([]);
    knots.at(-1)!.push(at);
    before = at;
  });
  const steps: [number, number, string][] = ink.paper ? [[5, 1, own]] : [[20, 0.05, own], [8.5, 0.14, own], [3.6, 0.85, own], [1.7, 1, "#ffffff"]];
  c.lineCap = "round";
  for (const [wide, a, s] of steps) for (const run of knots) for (let i = 1; i < run.length; i++) {
    const [q, r] = [run[i - 1], run[i]];
    c.strokeStyle = s; c.globalAlpha = a * clamp((ink.paper ? 0.6 : 0.35) + r[2]); c.lineWidth = Math.max(0.55, wide * r[2] ** 0.8);
    c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(r[0], r[1]); c.stroke();
  }
  for (const run of knots) for (const [x, y, k] of run) {
    halo(p, x, y, 26 * k ** 0.8 + 2, own, 0.55);
    c.globalAlpha = 1; c.fillStyle = ink.paper ? own : "#ffffff";
    c.beginPath(); c.arc(x, y, Math.max(0.8, 4.2 * k ** 0.85), 0, 7); c.fill();
  }
  plain(p);
}

function words(p: Pen, d: CorridorData) {
  const n = d.gates.length;
  const v = viewOf(p, n);
  const a = smooth(p.grow * 4 - 3);
  // The years stand on the floor before the first race of each.
  let left = Infinity;
  for (let i = n - 1; i >= 0; i--) {
    const year = d.gates[i].year;
    const z = depth(v, i);
    if (year == null || z < 0.9 || n < 2) continue;
    const size = clamp((150 * p.h) / 700 / z, 11, 110);
    const [x, y] = place(v, WIDE * 1.16, 0, z);
    if (x > left || x > p.w - 8) continue;
    left = x - size * 2.9;
    clear(p, String(year), x, y + size * 0.66, size, { face: "sans", weight: 850, align: "right", a: smooth(p.grow * 3 - 1) });
  }
  if (p.narrow) return;
  // The followed team has its last place beside the end of its line.
  const last = d.gates.findLastIndex((g) => g.best != null);
  let own: [number, number, number, number] | null = null;
  if (last >= 0 && d.own) {
    const [x, y] = place(v, 0, heightOf(d.gates[last])!, depth(v, last));
    const wide = d.own.name.length * 7.4;
    if (x < p.w - 60 && y > 60) {
      const side = x + 24 + wide > p.w - 10;
      const [tx, align] = side ? [x - 24, "right" as const] : [x + 24, "left" as const];
      own = [side ? tx - wide : tx, y - 34, side ? tx : tx + wide, y + 24];
      clear(p, `P${d.gates[last].best}`, tx, y - 9, 22, { face: "sans", weight: 850, align, a });
      clear(p, d.own.name, tx, y + 12, 12, { align, a });
    }
  }
  // Who won stands under the beam of the gates that have room for it.
  for (let i = n - 1, said = 0; i >= 0 && said < 4; i--) {
    const z = depth(v, i);
    const w = WIDE * (d.gates[i].year != null ? 1.16 : 1);
    const h = HIGH * (d.gates[i].year != null ? 1.07 : 1);
    const [x, y] = place(v, w, h, z);
    if (y < 52 || x > p.w - 12) continue;
    const size = clamp(17 / z, 11, 16);
    const wide = size * 0.62 * d.gates[i].winner.length;
    const next = i > 0 ? x - place(v, WIDE * (d.gates[i - 1].year != null ? 1.16 : 1), 0, depth(v, i - 1))[0] : 200;
    if (next < wide + 14) break;
    said++;
    if (own && x - 9 > own[0] && x - 9 - wide < own[2] && y + size * 1.6 > own[1] && y < own[3]) continue;
    clear(p, d.gates[i].winner, x - 9, y + size, size, { align: "right", weight: 600, a: a * (p.at >= 0 && p.at !== i ? 0.4 : 1) });
  }
}

function hit(x: number, y: number, w: number, h: number, d: CorridorData) {
  const n = d.gates.length;
  const v = views.get(d) ?? viewOf({ w, h, grow: 1, t: 0, look: [0, 0], narrow: w < 720 }, n);
  let [best, far] = [-1, 26];
  for (let i = 0; i < n; i++) {
    const z = depth(v, i);
    if (z < 0.3) continue;
    const wide = WIDE * (d.gates[i].year != null ? 1.16 : 1);
    const [[x0, y0], [x1, y1]] = [place(v, -wide, HIGH, z), place(v, wide, 0, z)];
    const inside = x > x0 && x < x1 && y > y0 && y < y1;
    const off = inside ? Math.min(x - x0, x1 - x, y - y0) : Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
    if (off < far) [best, far] = [i, off];
  }
  return best;
}

const art: Art<CorridorData> = { paint, words, hit, alive: true, takes: 3.4, rest: 0, bloom: 0.5 };

/** Every race as a gate of light in one corridor, the first far away, with the line of one team running through them. */
export function CorridorLight({ data, label }: { data: CorridorData; label: string }) {
  return <Light data={data} art={art} label={label} className="stage-art corridor-art" says={(i) => { const g = data.gates[i]; return `${g.name}: ${g.winner}${g.best != null && data.own ? `, ${data.own.name} P${g.best}` : ""}`; }} href={(i) => `/races/${data.gates[i].id}`} />;
}
