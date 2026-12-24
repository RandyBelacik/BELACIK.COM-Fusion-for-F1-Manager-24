"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, TAU, tint, turn, word, type Pen } from "./light";
import { ribbon, type Spot } from "./ribbon";

/** A driver by the median gap to pole, with the gap of every session. All in per cent of the pole lap. */
export type PoleCar = { id: number; name: string; short: string; color: string | null; gap: number; each: number[] };
export type PoleLightData = { cars: PoleCar[] };

type Scene = { at: (row: number, off?: number, side?: number) => [number, number, number]; rows: number; reach: number };
/**
 * The wire is pole. It comes from above the reader and runs away into the dark; the drivers stand off it one behind the other, the
 * quickest nearest. One unit is half of the height; `off` is the gap along the way out from the wire.
 */
function scene(p: Pen, d: PoleLightData): Scene {
  const n = d.cars.length;
  // The way out ends where nine tenths of the sessions do; the rest runs off the picture.
  const all = d.cars.flatMap((c) => c.each).sort((a, b) => a - b);
  const most = Math.max(d.cars.at(-1)?.gap ?? 1, all[Math.floor(all.length * 0.9)] ?? 1, 0.2);
  const [cx, cy, u] = p.narrow ? [p.w * 0.5, p.h * 0.5, p.h * 0.5] : [p.w * 0.645, p.h * 0.345, p.h * 0.5];
  const wide = p.narrow ? (p.w * 0.85) / u : (p.w * 0.6) / u;
  const [far, near, deep] = [2.6, 1.1, -2.6 * clamp(n / 20, 0.4, 1)];
  const [lx, ly] = [p.look[0] * 0.1, p.look[1] * 0.06];
  return {
    rows: n, reach: most,
    at: (row, off = 0, side = 0) => {
      const t = row / Math.max(1, n - 1);
      const s = Math.sign(t) * Math.abs(t) ** 1.1;
      const z = mix(near, deep, s);
      const k = far / (far - z);
      const x = mix(-0.4, p.narrow ? 0.02 : 0.12, s) * (p.narrow ? 0.9 : 1) + (off / most) * wide;
      const y = mix(0.28, -1.45, s) - (off / most) * 0.05 + side;
      return [cx + (x - lx * (k - 1)) * u * k, cy - (y + ly * (k - 1)) * u * k, k];
    },
  };
}

type Name = { i: number; x: number; y: number; size: number; to: number; gap: string };
/** Where the names stand. Where the lanes come closer than a name is high, only every second or third one is written. */
function names(p: Pen, d: PoleLightData): Name[] {
  const { at } = scene(p, d);
  const list: Name[] = [];
  let last = -99;
  d.cars.forEach((car, i) => {
    const [x, y, k] = at(i, car.gap);
    const size = clamp(20 * k, 11, 46);
    if (p.at !== i && y - last < Math.max(p.narrow ? 16 : 13, size * 0.85)) return;
    last = y;
    p.c.font = `800 ${size}px ${p.ink.sans}`;
    if ("fontStretch" in p.c) (p.c as unknown as { fontStretch: string }).fontStretch = "expanded";
    const wide = p.c.measureText(car.short).width;
    const from = Math.min(x + 9 + 12 * k, p.w - 8 - wide);
    list.push({ i, x: from, y, size, to: from + wide + 10, gap: `${car.gap.toFixed(2)} %` });
  });
  return list;
}

function paint(p: Pen, d: PoleLightData) {
  const { c, ink, grow } = p;
  const n = d.cars.length;
  const { at } = scene(p, d);
  const wire = smooth(grow * 2.2);
  const said = new Map(names(p, d).map((l) => [l.i, l]));
  shine(p);
  // The sessions first, one spark each, then the needle to the median and its light.
  for (let i = n - 1; i >= 0; i--) {
    const car = d.cars[i];
    const come = out(turn(grow, i, n, 0.5));
    if (come <= 0) continue;
    const col = tint(car.color, ink);
    const on = p.at === i;
    const quiet = p.at >= 0 && !on ? 0.35 : 1;
    const [x0, y0, k] = at(i);
    const [x, y] = at(i, car.gap * come);
    const g = c.createLinearGradient(x0, y0, Math.max(x0 + 1, x), y);
    g.addColorStop(0, alpha(ink.paper ? col : "#ffffff", 0.95)); g.addColorStop(Math.min(1, 0.3), col); g.addColorStop(1, col);
    c.lineCap = "round";
    if (!ink.paper) { c.strokeStyle = g; c.globalAlpha = 0.12 * quiet; c.lineWidth = 9 * k; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke(); }
    c.strokeStyle = g; c.globalAlpha = 0.95 * quiet; c.lineWidth = Math.max(0.8, 2.3 * k); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
    c.fillStyle = col;
    const name = said.get(i);
    for (const e of car.each) {
      const [ex, ey] = at(i, Math.max(0, e) * come);
      if (ex > p.w + 4) continue;
      const r = Math.max(0.7, 1.35 * k);
      c.globalAlpha = clamp(0.62 * k ** 0.4, 0.25, 0.85) * quiet * (name && ex > name.x - 8 && ex < name.to + 60 ? 0.3 : 1);
      c.beginPath(); c.arc(ex, ey, r, 0, TAU); c.fill();
    }
    halo(p, x, y, (p.narrow ? 20 : 36) * k, col, 0.85 * come * quiet);
    c.globalAlpha = come * quiet; c.fillStyle = ink.paper ? col : "#ffffff"; c.beginPath(); c.arc(x, y, Math.max(1.5, 4.2 * k), 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
  // The wire: taut, white-hot, and never quite still.
  const steps = 72;
  const [from, to] = [-2.2, n + 1.5];
  const line: Spot[] = [];
  for (let j = 0; j <= steps && j / steps <= wire; j++) {
    const s = j / steps;
    const hum = Math.sin(s * Math.PI * 5) * Math.sin(p.t * 2.1) * 0.0035 + Math.sin(s * Math.PI * 9) * Math.sin(p.t * 3.3 + 1) * 0.0016;
    line.push(at(from + (to - from) * s, 0, hum));
  }
  // It comes out of the dark below the bar of the application, whose words stay readable.
  const hot = ink.paper ? ink.fg : "#ffe9f1";
  const [skirt, core] = [hot, "#ffffff"].map((x) => { const g = c.createLinearGradient(0, 14, 0, 74); g.addColorStop(0, alpha(x, 0.06)); g.addColorStop(1, x); return g; });
  ribbon(p, line, skirt, p.narrow ? 3 : 5.4, 1, core);
  plain(p);
}

function words(p: Pen, d: PoleLightData) {
  for (const l of names(p, d)) {
    const on = p.at === l.i;
    const a = smooth(turn(p.grow, l.i, d.cars.length, 0.5) * 2 - 1) * (p.at >= 0 && !on ? 0.4 : 1);
    word(p, d.cars[l.i].short, l.x, l.y, { face: "sans", weight: 800, size: l.size, a });
    if (l.to < p.w - 52) word(p, l.gap, l.to, l.y + l.size * 0.06, { size: Math.max(11, l.size * 0.42), color: p.ink.mute, a });
  }
}

function hit(x: number, y: number, w: number, h: number, d: PoleLightData) {
  const { at } = scene({ w, h, narrow: w < 720, look: [0, 0] } as unknown as Pen, d);
  let [best, far] = [-1, 16];
  d.cars.forEach((car, i) => {
    const [px, py] = at(i, car.gap);
    const [ox] = at(i);
    const gone = Math.abs(y - py) + (x < ox - 12 ? 99 : x > px + 260 ? 99 : 0);
    if (gone < far) [best, far] = [i, gone];
  });
  return best;
}

const art: Art<PoleLightData> = { paint, words, hit, alive: true, takes: 2.2, rest: 1, bloom: 0.5 };

/** Pole as a white-hot wire, and every driver as a light as far off it as the median gap. */
export function PoleLight({ data, label, view }: { data: PoleLightData; label: string; /** The season or career the page counts, for the links. */ view: string }) {
  return (
    <Light
      data={data} art={art} label={label}
      says={(i) => { const c = data.cars[i]; return c ? `${c.name}: ${c.gap.toFixed(2)} % off pole, median of ${c.each.length} sessions` : ""; }}
      href={(i) => (data.cars[i] ? `/drivers/${data.cars[i].id}?season=${view}&tab=season` : null)}
    />
  );
}
