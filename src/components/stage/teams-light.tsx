"use client";

import { fmtPoints, nPoints } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, turn, word, type Pen } from "./light";
import type { FieldData } from "./people";

/** Length of the trail of the leader, in distances from the eye to its head. */
const LONG = 6.5;
/** More threads than this cannot be told apart. */
const MOST = 80;

/** A road seen from low above: it runs to a point far on the left, and the heads stand in a row along its right edge, the leader nearest. */
function scene(p: Pen, n: number) {
  const [vx, vy] = p.narrow ? [-0.12 * p.w, 0.14 * p.h] : [(0.1 + p.look[0] * 0.012) * p.w, (0.1 + p.look[1] * 0.01) * p.h];
  const [x0, x1] = p.narrow ? [0.52 * p.w, 0.66 * p.w] : [0.755 * p.w, 0.85 * p.w];
  const [y0, y1] = p.narrow ? [0.72 * p.h, 0.22 * p.h] : [0.74 * p.h, 0.19 * p.h];
  const head = (i: number): [number, number, number] => {
    const u = n > 1 ? i / (n - 1) : 0;
    // Places further back stand closer together, as on a road.
    const y = mix(y0, y1, u ** 0.86);
    return [mix(x0, x1, u ** 0.8), y, (y - vy) / (y0 - vy)];
  };
  const sway = Math.sin(p.t * 0.16) * 0.004 * p.w;
  /** A point `back` behind head `i` and `up` above the road. */
  const at = (i: number, back: number, up: number): [number, number, number] => {
    const [hx, hy, k0] = head(i);
    const f = 1 / (1 + back * k0);
    const k = k0 * f;
    const bend = (1 - k) ** 2;
    return [vx + (hx - vx) * f + bend * (0.15 * p.w * (1 - f) + sway), vy + (hy - vy) * f - up * k * p.h * (p.narrow ? 0.15 : 0.155), k];
  };
  return { at };
}
const heads = new WeakMap<FieldData, [number, number][]>();

function paint(p: Pen, d: FieldData) {
  const { c, ink, grow } = p;
  const n = d.teams.length;
  const { at } = scene(p, n);
  const most = d.teams[0].points;
  shine(p);
  c.lineCap = "butt";
  c.lineJoin = "round";
  const first = at(0, 0, 0.5);
  halo(p, first[0], first[1], p.h * 0.9, tint(d.teams[0].color, ink), 0.13 * smooth(grow * 2));
  const spots: [number, number][] = [];
  for (let i = n - 1; i >= 0; i--) {
    const t = d.teams[i];
    const come = out(turn(grow, i, n, 0.65));
    const dim = p.at < 0 || p.at === i ? 1 : 0.22;
    const col = tint(t.color, ink);
    const [x0, y0, k0] = at(i, 0, 0);
    spots[i] = [x0, y0];
    if (come <= 0) continue;
    // One thread for each race: as long as the points were after it, the newest on the road and the oldest on top.
    const races = t.sums.length;
    const every = Math.max(1, Math.ceil(races / MOST));
    const won = new Set(t.won);
    const tail = at(i, (t.points / most) * LONG * come, 0);
    const fade = (color: string, a: number, b: number) => { const g = c.createLinearGradient(x0, y0, tail[0] - 1, tail[1]); g.addColorStop(0, alpha(color, a)); g.addColorStop(0.3, alpha(color, mix(a, b, 0.4))); g.addColorStop(1, alpha(color, b)); return g; };
    const step = (r: number) => t.sums[r] - (r ? t.sums[r - 1] : 0);
    const top = Math.max(...t.sums.map((_, r) => step(r)), 1);
    // How bright a thread is: a race without points, with some, with many; a win burns white.
    const sets: number[][] = [[], [], [], []];
    for (let r = 0; r < races; r++) { if (won.has(r)) sets[3].push(r); else if ((races - 1 - r) % every === 0) sets[step(r) <= 0 ? 0 : step(r) < top / 2 ? 1 : 2].push(r); }
    const up = (r: number) => (races > 1 ? (races - 1 - r) / (races - 1) : 0);
    const long = (r: number) => (t.sums[r] / most) * LONG * come;
    {
      // What is nearer hides what is behind it.
      c.globalCompositeOperation = "source-over"; c.fillStyle = ink.bg; c.globalAlpha = 0.86 * Math.min(1, come * 2);
      c.beginPath(); c.moveTo(x0, y0);
      for (let r = 0; r < races; r++) { const [x, y] = at(i, r ? long(r) : 0, up(r)); c.lineTo(x, y); }
      const m = Math.max(1, Math.ceil(long(races - 1) * 4));
      for (let q = m; q >= 0; q--) { const [x, y] = at(i, (long(races - 1) * q) / m, 0); c.lineTo(x, y); }
      c.fill(); shine(p);
    }
    const threads = (list: number[], style: CanvasGradient | string, w: number, a: number) => {
      if (!list.length) return;
      c.strokeStyle = style; c.lineWidth = w; c.globalAlpha = a * dim * Math.min(1, come * 1.5);
      c.beginPath();
      for (const r of list) {
        const l = long(r);
        const m = Math.max(1, Math.ceil(l * 4));
        for (let q = 0; q <= m; q++) { const [x, y] = at(i, (l * q) / m, up(r)); if (q) c.lineTo(x, y); else c.moveTo(x, y); }
      }
      c.stroke();
    };
    const thin = clamp(1.05 * k0, 0.5, 1.4);
    // Many threads lie closer together, so each of them shines less.
    const much = clamp(80 / races, 0.3, 1);
    if (ink.paper) {
      const g = fade(col, 1, 0.6);
      [0.18, 0.5, 0.95].forEach((a, q) => threads(sets[q], g, thin, a));
      threads(sets[3], fade(ink.fg, 1, 0.8), thin * 1.2, 1);
    } else {
      const g = fade(col, 1, 0.35);
      [0.12, 0.38, 0.8].forEach((a, q) => threads(sets[q], g, thin, a * much));
      threads(sets[3], g, thin * mix(1, 2.2, much), 0.5 * much);
      threads(sets[3], fade("#ffffff", 1, 0.15), thin * 0.8, 0.75 * much);
    }
    // The front of it, where the car is now.
    const [tx, ty] = at(i, 0, 1);
    c.globalAlpha = come * dim; c.strokeStyle = ink.paper ? col : "#ffffff"; c.lineWidth = Math.max(1.2, 3 * k0);
    c.beginPath(); c.moveTo(x0, y0 + 2 * k0); c.lineTo(tx, ty); c.stroke();
    halo(p, x0, (y0 + ty) / 2, p.h * 0.15 * k0, col, (i === 0 ? 0.5 : 0.25) * come * dim);
    if (!ink.paper) {
      const wide = p.w * (i === 0 ? 0.22 : 0.05) * k0;
      const g = c.createLinearGradient(x0 - wide, 0, x0 + wide, 0);
      g.addColorStop(0, alpha(col, 0)); g.addColorStop(0.5, alpha(col, i === 0 ? 0.8 : 0.4)); g.addColorStop(1, alpha(col, 0));
      c.globalAlpha = come * dim; c.fillStyle = g; c.fillRect(x0 - wide, y0, wide * 2, Math.max(1, 2.4 * k0));
    }
  }
  heads.set(d, spots);
  plain(p);
}

function words(p: Pen, d: FieldData) {
  const n = d.teams.length;
  const { at } = scene(p, n);
  let last = Infinity;
  for (let i = 0; i < n; i++) {
    const t = d.teams[i];
    const [x, y, k] = at(i, 0, 0.4);
    const gap = 8 + 8 * k;
    const room = p.w - x - gap - 14;
    // A long name is set smaller first, and loses its last words only where even that is too long.
    let name = t.name;
    while (name.length * 0.73 * 11 > room && name.includes(" ")) name = name.slice(0, name.lastIndexOf(" "));
    const size = clamp(Math.min((p.narrow ? 17 : 28) * k, room / (name.length * 0.73)), 11, 28);
    // Names that would stand on one another give way; the one pointed at does not.
    if (last - y < size + 3 && p.at !== i) continue;
    // The points stand under a name where nothing else does.
    const under = last - y > size * 1.75 + 6;
    if (p.at !== i) last = y;
    const a = smooth(turn(p.grow, i, n, 0.65) * 2 - 0.9) * (p.at < 0 || p.at === i ? 1 : 0.35);
    word(p, name, x + gap, y, { face: "sans", weight: 850, size, a });
    if (i < 3 && under && !p.narrow) word(p, fmtPoints(t.points), x + gap, y + size * 0.95, { size: Math.max(11, size * 0.6), color: p.ink.fg, a });
  }
}

const hit = (x: number, y: number, _w: number, _h: number, d: FieldData) => {
  let [best, near] = [-1, 26];
  heads.get(d)?.forEach(([a, b], i) => { const e = Math.abs(y - b) + Math.max(0, a - x - 260, x - a - 260) * 0.2; if (e < near) [best, near] = [i, e]; });
  return best;
};
const art: Art<FieldData> = { paint, words, hit, alive: true, takes: 2.4, rest: 0, bloom: 0.34 };

/** The constructors on a road at night, the leader nearest: behind each a thread for every race, as long as its points were after it. */
export function TeamsLight({ data, label, view }: { data: FieldData; label: string; view: string }) {
  return <Light data={data} art={art} label={label} says={(i) => { const t = data.teams[i]; return `${t.name}: ${nPoints(t.points)}, ${t.won.length} ${t.won.length === 1 ? "win" : "wins"}`; }} href={(i) => `/teams/${data.teams[i].id}?season=${view}`} />;
}
