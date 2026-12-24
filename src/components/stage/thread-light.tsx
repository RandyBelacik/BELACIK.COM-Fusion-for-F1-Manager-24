"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, word, type Pen } from "./light";

/** A start that ended before the flag. `lane` counts through the cars, `share` is how much of the race had been run. */
export type Cut = { race: number; lane: number; share: number; laps: number; name: string; short: string };
export type ThreadData = {
  /** Oldest first. */
  races: { id: number; name: string }[];
  /** Colour of the constructor of every lane, two lanes each. */
  lanes: (string | null)[];
  /** Races that were run to the flag, as race × 100 + lane. */
  whole: number[];
  cuts: Cut[];
};

const EMBER = (p: Pen) => (p.ink.paper ? "#c23c12" : "#ff6a2a");

type Hall = (race: number, lane: number, share: number) => [number, number, number];
/** A dark hall: the cars side by side, the races one behind the other with the newest in front. A thread hangs from the ceiling, which is the start, down to the floor, which is the flag. */
function hall(p: Pen, d: ThreadData): Hall {
  const n = d.races.length;
  const long = clamp(1.1 + n * 0.09, 1.4, 4.4);
  const eye = eyeOf({
    yaw: -0.46 + p.look[0] * 0.07 + Math.sin(p.t * 0.16) * 0.018, pitch: 0.075 + p.look[1] * 0.03, far: 2.9,
    zoom: p.narrow ? p.w * 0.39 : Math.min(p.w * 0.3, p.h * 0.57), x: p.narrow ? p.w * 0.5 : p.w * 0.7, y: p.narrow ? p.h * 0.47 : p.h * 0.44,
  });
  const m = d.lanes.length;
  return (race, lane, share) => eye(mix(-1.05, 1.05, m > 1 ? lane / (m - 1) : 0.5), 0.52 - share * 1.12, 0.95 - ((n - 1 - race) / Math.max(1, n - 1)) * long);
}
/** How far the threads of a race have come down: the oldest first. */
const fall = (grow: number, race: number, n: number) => clamp((grow - (race / Math.max(1, n)) * 0.45) / 0.55);

function paint(p: Pen, d: ThreadData) {
  const { c, ink, grow } = p;
  const n = d.races.length;
  const at = hall(p, d);
  shine(p);
  // The threads that reached the floor: thin and many. Those of one colour and depth are drawn in one go.
  const steps = Math.min(12, n);
  const heaps = new Map<string, { col: string; k: number; line: [number, number, number, number][] }>();
  const down = d.races.map((_, i) => out(fall(grow, i, n)));
  for (const code of d.whole) {
    const [race, lane] = [Math.floor(code / 100), code % 100];
    if (down[race] <= 0) continue;
    const [x0, y0, k] = at(race, lane, 0);
    const [x1, y1] = at(race, lane, down[race]);
    const key = `${d.lanes[lane]}|${Math.floor((race / n) * steps)}`;
    const heap = heaps.get(key) ?? heaps.set(key, { col: tint(d.lanes[lane], ink), k, line: [] }).get(key)!;
    heap.line.push([x0, y0, x1, y1]);
  }
  for (const { col, k, line } of heaps.values()) {
    c.strokeStyle = col;
    c.lineWidth = Math.max(0.5, 0.95 * k);
    c.globalAlpha = clamp((ink.paper ? 0.3 : 0.17) * k ** 1.5, 0.05, 0.6);
    c.beginPath();
    for (const [x0, y0, x1, y1] of line) { c.moveTo(x0, y0); c.lineTo(x1, y1); }
    c.stroke();
    c.fillStyle = col;
    c.globalAlpha = clamp(0.5 * k ** 1.5, 0.12, 1);
    c.beginPath();
    for (const [, , x1, y1] of line) c.rect(x1 - k, y1 - k * 0.6, k * 2, k * 1.2);
    c.fill();
  }
  // The cut ones glow at the end, like a filament that has burnt through.
  const ember = EMBER(p);
  d.cuts.forEach((cut, i) => {
    const f = down[cut.race];
    if (f <= 0) return;
    const on = p.at === i;
    const quiet = p.at >= 0 && !on ? 0.4 : 1;
    const here = Math.min(f, cut.share);
    const [x0, y0, k] = at(cut.race, cut.lane, 0);
    const [x, y] = at(cut.race, cut.lane, here);
    const hot = smooth((f - cut.share) * 5 + 0.2) * quiet;
    const col = tint(d.lanes[cut.lane], ink);
    if (y - y0 > 0.5) {
      const g = c.createLinearGradient(0, y0, 0, y);
      g.addColorStop(0, alpha(col, 0.25)); g.addColorStop(Math.max(0, 1 - Math.min(1, (90 * k) / (y - y0))), col); g.addColorStop(1, ink.paper ? ember : "#ffd9b8");
      c.strokeStyle = g; c.globalAlpha = clamp(0.85 * k, 0.3, 1) * quiet; c.lineWidth = Math.max(0.8, (on ? 2.6 : 1.5) * k);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
    }
    const breath = 0.86 + 0.14 * Math.sin(p.t * 1.1 + i * 2.4);
    halo(p, x, y, (on ? 44 : p.narrow ? 19 : 30) * k, ember, 0.95 * hot * breath);
    c.globalAlpha = hot; c.fillStyle = ink.paper ? ember : "#fff1e2";
    c.beginPath(); c.ellipse(x, y, Math.max(1.1, 2.1 * k), Math.max(1.5, 3.4 * k), 0, 0, TAU); c.fill();
  });
  c.globalAlpha = 1;
  plain(p);
}

/** The newest retirements carry their name, as many as have room. */
function words(p: Pen, d: ThreadData) {
  const at = hall(p, d);
  const a = smooth(p.grow * 4 - 3);
  const spots = d.cuts.map((cut) => at(cut.race, cut.lane, cut.share));
  const taken: [number, number, number, number][] = [];
  const order = d.cuts.map((cut, i) => ({ cut, i })).sort((x, y) => (y.i === p.at ? 1 : 0) - (x.i === p.at ? 1 : 0) || y.cut.race - x.cut.race);
  let left = p.narrow ? 3 : 6;
  for (const { cut, i } of order) {
    if (!left) break;
    const on = i === p.at;
    const [x, y, k] = spots[i];
    if (k < 0.8 && !on) continue;
    const size = clamp(14 * k, 12, 21);
    const from = x + 17 * k;
    const box: [number, number, number, number] = [from, y - size, from + cut.short.length * size * 0.74 + 8, y + size * 1.2];
    const clear = !spots.some(([sx, sy, sk], j) => j !== i && sx > box[0] - 12 * sk && sx < box[2] + 12 * sk && sy > box[1] - 8 * sk && sy < box[3] + 8 * sk);
    if (box[2] > p.w - 8 || box[1] < 50 || box[3] > p.h * 0.76 || (!on && (!clear || (!p.narrow && x < p.w * 0.5))) || taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
    taken.push(box);
    left--;
    const see = a * (p.at >= 0 && !on ? 0.35 : 1);
    word(p, cut.short, from, y - size * 0.2, { face: "sans", weight: 800, size, a: see });
    word(p, `lap ${cut.laps}`, from, y + size * 0.8, { size: 11, color: p.ink.paper ? p.ink.mute : "#d8cbd9", a: see });
  }
}

function hit(x: number, y: number, w: number, h: number, d: ThreadData) {
  const at = hall({ w, h, narrow: w < 720, look: [0, 0], t: 0 } as unknown as Pen, d);
  let [best, far] = [-1, 24];
  d.cuts.forEach((cut, i) => { const [cx, cy, k] = at(cut.race, cut.lane, cut.share); const gone = Math.hypot(x - cx, y - cy) / Math.max(0.6, k); if (gone < far) [best, far] = [i, gone]; });
  return best;
}

const art: Art<ThreadData> = { paint, words, hit, alive: true, takes: 2.6, rest: 1.2, bloom: 0.6 };

/** Every start as a thread as long as the race that was run; what ended before the flag glows where it stopped. */
export function ThreadLight({ data, label }: { data: ThreadData; label: string }) {
  return (
    <Light
      data={data} art={art} label={label}
      says={(i) => { const x = data.cuts[i]; return x ? `${x.name}, ${data.races[x.race].name}: stopped after ${x.laps} ${x.laps === 1 ? "lap" : "laps"}` : ""; }}
      href={(i) => (data.cuts[i] ? `/races/${data.races[data.cuts[i].race].id}` : null)}
    />
  );
}
