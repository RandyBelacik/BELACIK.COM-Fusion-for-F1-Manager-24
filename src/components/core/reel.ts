import type { FormationId, Layout } from "@/lib/core/layout";
import { lengthOf, runAt, shareAt, stepsBy, type Run } from "@/lib/core/run";
import { fieldSecond } from "@/lib/core/field";
import { ARRIVES } from "@/lib/core/score";
import type { Scene } from "@/lib/core/story";
import { FRONT, HOME, type Renderer } from "./gl";

type P3 = [number, number, number];

/** How a run is told: seconds before its first race, how much slower than elsewhere it goes, and seconds after its last race. */
export type Beat = { before: number; slow: number };
/** Where a duel stands on its own, everything is known from the page around it. */
export const QUICK: Beat = { before: 2.6, slow: 1 };
/** In the show each round stands for about a second, so that its name can be read. */
export const TOLD: Beat = { before: 3.6, slow: 1.75 };
/** After the last race the camera takes a breath, then steps back for so many seconds. */
export const BACK = { after: 1, long: 3.2 } as const;
/** Seconds in which the career comes in at the beginning of the show. */
export const GROWS = 6.5;
/** People read about four words a second from a screen; here they also look at the picture, so three. */
const reading = (s: Scene) => [s.head, s.title, s.figure ?? "", s.text].join(" ").split(/\s+/).filter(Boolean).length / 3;
const runs = (run: Run, beat: Beat) => lengthOf(run) * beat.slow;
/** How long a scene of the guided show stands: until the picture has come together, everything is read, and a moment to look. */
export const secondsOf = (s: Scene) => (s.duel?.run ? TOLD.before + runs(s.duel.run, TOLD) + 4.5 + reading(s) : s.field ? fieldSecond(s.field, s.field.rounds.length) + 5 : s.listen ? s.listen + ARRIVES + 5 : Math.min(24, Math.max(12, ARRIVES + 4.5 + reading(s))));

/** What is on, moment by moment. The words of the show follow it without a new render for every frame. */
export type Reel = {
  /** Share of the scene that has passed, and seconds. */
  share: number;
  s: number;
  /** Steps of the run that have passed; null without a run. */
  u: number | null;
  /** Seconds before the first race of the run. */
  before: number;
  /** How far the camera of the arena has stepped back to show the whole run, 0 to 1. */
  back: number;
  run: Run | null;
  /** Whether the clock runs, and how much slower than written. */
  goes: boolean;
  takes: number;
  hear: (f: () => void) => () => void;
  tell: () => void;
};
export function createReel(): Reel {
  const ears = new Set<() => void>();
  const reel: Reel = { share: 0, s: 0, u: null, back: 1, before: 1, run: null, goes: false, takes: 1, hear: (f) => { ears.add(f); return () => void ears.delete(f); }, tell: () => ears.forEach((f) => f()) };
  return reel;
}
/** Steps of a run after so many seconds of its scene, and the second at which so many steps have passed. */
export const stepsAt = (run: Run, s: number, beat = TOLD) => stepsBy(run, (s - beat.before) / runs(run, beat));
export const secondAt = (run: Run, u: number, beat = TOLD) => beat.before + shareAt(run, u) * runs(run, beat);

/** A breath after the last race the camera steps back. */
export const backAt = (run: Run, s: number, beat = TOLD) => Math.min(1, Math.max(0, (s - beat.before - runs(run, beat) - BACK.after) / BACK.long));
/** Seconds since the run came to its end. */
export const sinceEnd = (run: Run, s: number, beat = TOLD) => s - beat.before - runs(run, beat);

/** The way of one side through a shape, by the dates of its records. */
type Track = { t: number[]; p: P3[] };
const tracks = new WeakMap<Run, Map<string, Track>>();
function trackOf(l: Layout, form: FormationId, run: Run, side: 0 | 1): Track {
  const own = tracks.get(run) ?? tracks.set(run, new Map()).get(run)!;
  const key = `${form} ${side}`;
  const known = own.get(key);
  if (known) return known;
  const out: Track = { t: [], p: [] };
  const add = (t: number, a: Float32Array, i: number) => { out.t.push(t); out.p.push([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]); };
  if (run.kind === "driver") {
    // A driver has a line of their own, which bends between the races.
    const [lo, hi] = [run.steps[0].t[side], run.steps.at(-1)!.t[side]];
    for (let i = 0; i < l.threads.count; i++) if (l.threads.driver[i] === run.sides[side] && l.threads.time[i] >= lo - 1e-6 && l.threads.time[i] <= hi + 1e-6) add(l.threads.time[i], l.threads.positions[form], i);
  }
  if (!out.t.length) for (const x of run.steps) { const at = x.at[side]; if (at) add(x.t[side], l.positions[form], l.first[at[0]] + at[1]); }
  own.set(key, out);
  return out;
}
/** Where a side is on a day; null before its first and well after its last record. */
function placeAt({ t, p }: Track, day: number): P3 | null {
  if (!t.length) return null;
  if (day <= t[0]) return p[0];
  if (day >= t.at(-1)!) return p.at(-1)!;
  let [lo, hi] = [0, t.length - 1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= day) lo = m; else hi = m; }
  const k = (day - t[lo]) / Math.max(1e-9, t[hi] - t[lo]);
  return [0, 1, 2].map((i) => p[lo][i] + (p[hi][i] - p[lo][i]) * k) as P3;
}
export const headsAt = (l: Layout, form: FormationId, run: Run, u: number): [P3 | null, P3 | null] => {
  const { t } = runAt(run, u);
  return [placeAt(trackOf(l, form, run, 0), t[0]), placeAt(trackOf(l, form, run, 1), t[1])];
};

/** What the marks above the picture need to draw a run: how far it is, and what has just happened. */
export type RunNow = { run: Run; u: number; /** The last wins and the decision, as rings that run out. */ rings: { side: 0 | 1; at: P3; since: number; big: boolean }[]; /** 0 to 1: how far the run has faded in. */ a: number };

/** Points while they are counted up: whole ones on the way, the stored figure once they are in. */
const whole = (x: number, exact: number) => (Math.abs(x - exact) < 0.05 ? Math.round(exact * 10) / 10 : Math.floor(x));
/** What is written at a moment of a run. The lead is the difference of the two figures that stand beside it, never one of its own. */
export function counted({ points, from, to }: ReturnType<typeof runAt>): { points: [string, string]; /** Whole of the first side ahead, below zero for the second. */ lead: number; gap: string } {
  const [a, b] = [0, 1].map((k) => (Math.abs(points[k] - (from?.points[k] ?? 0)) < 0.05 ? (from?.points[k] ?? 0) : whole(points[k], to.points[k])));
  const lead = Math.round((a - b) * 10) / 10;
  return { points: [a.toLocaleString("en-GB"), b.toLocaleString("en-GB")], lead, gap: lead ? `+${Math.abs(lead).toLocaleString("en-GB")}` : "level" };
}
/** The two lights at the head of a run, the line between them and what separates them. */
export function drawRun(ctx: CanvasRenderingContext2D, r: NonNullable<Renderer>, l: Layout, form: FormationId, x: RunNow, ink: { fg: string; mute: string; box: string; light?: boolean }, tones: readonly [string, string], fonts: { mono: string; sans: string }, now: number): void {
  const at = runAt(x.run, x.u);
  const said = counted(at);
  const heads = headsAt(l, form, x.run, x.u).map((p) => p && r.projectAt(...p));
  const { width, height } = r.size();
  const fade = x.a;
  ctx.save();
  ctx.lineCap = "round";
  for (const ring of x.rings) {
    const age = (now - ring.since) / (ring.big ? 1700 : 900);
    const s = age < 1 ? r.projectAt(...ring.at) : null;
    if (!s) continue;
    const e = 1 - (1 - age) ** 3;
    ctx.globalAlpha = (1 - age) * 0.9 * fade;
    ctx.strokeStyle = tones[ring.side];
    ctx.lineWidth = (ring.big ? 3 : 1.75) * (1 - age * 0.6);
    for (const k of ring.big ? [1, 0.72] : [1]) { ctx.beginPath(); ctx.arc(s[0], s[1], 6 + (ring.big ? 150 : 46) * e * k, 0, Math.PI * 2); ctx.stroke(); }
  }
  const [p, q] = heads;
  if (p && q) {
    const g = ctx.createLinearGradient(p[0], p[1], q[0], q[1]);
    g.addColorStop(0, tones[0]);
    g.addColorStop(0.5, ink.fg);
    g.addColorStop(1, tones[1]);
    ctx.strokeStyle = g;
    for (const [w, a] of ink.light ? [[1.5, 0.8]] : [[9, 0.07], [4, 0.14], [1.25, 0.85]]) { ctx.lineWidth = w; ctx.globalAlpha = a * fade; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
  }
  heads.forEach((s, side) => {
    if (!s) return;
    if (!ink.light) {
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(s[0], s[1], 0, s[0], s[1], 34);
      g.addColorStop(0, tones[side]); g.addColorStop(0.25, `${tones[side]}66`); g.addColorStop(1, `${tones[side]}00`);
      ctx.globalAlpha = 0.85 * fade;
      ctx.fillStyle = g;
      ctx.fillRect(s[0] - 34, s[1] - 34, 68, 68);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = fade;
    ctx.fillStyle = ink.light ? tones[side] : "#ffffff";
    ctx.beginPath(); ctx.arc(s[0], s[1], 4.2, 0, Math.PI * 2); ctx.fill();
  });
  // Names stand on the far side of each light, seen from the other one, so that the line between them stays free.
  const wide = (on: boolean) => { if ("fontStretch" in ctx) (ctx as unknown as { fontStretch: string }).fontStretch = on ? "expanded" : "normal"; };
  const outline = (text: string, tx: number, ty: number) => { ctx.strokeStyle = ink.box; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.strokeText(text, tx, ty); ctx.fillText(text, tx, ty); };
  ctx.textBaseline = "middle";
  const boxes: [number, number][] = [];
  heads.forEach((s, side) => {
    if (!s) return;
    const other = heads[1 - side];
    let right = other ? s[0] >= other[0] : side === 1;
    if (right && s[0] > width - 170) right = false;
    if (!right && s[0] < 170) right = true;
    let y = s[1] + (other ? Math.sign(s[1] - other[1] || (side ? 1 : -1)) * 16 : 0);
    if (boxes[0] && Math.abs(boxes[0][1] - y) < 40 && Math.abs(boxes[0][0] - s[0]) < 190) y = boxes[0][1] + (y >= boxes[0][1] ? 42 : -42);
    y = Math.min(height - 30, Math.max(30, y));
    boxes.push([s[0], y]);
    const tx = s[0] + (right ? 18 : -18);
    ctx.textAlign = right ? "left" : "right";
    ctx.globalAlpha = fade;
    ctx.font = `800 17px ${fonts.sans}`;
    wide(true);
    ctx.fillStyle = tones[side];
    outline(x.run.short[side], tx, y - 8);
    ctx.font = `600 12px ${fonts.mono}`;
    wide(false);
    ctx.fillStyle = ink.fg;
    const step = at.from ?? at.to;
    const place = at.from ? at.from.place[side] : null;
    outline(step.say ? step.say[side] : `${said.points[side]}${x.run.kind === "driver" && place ? `  P${place}` : ""}`, tx, y + 9);
  });
  if (p && q && x.run.kind !== "season" && at.done > 0) {
    const long = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (long > 90) {
      ctx.globalAlpha = fade;
      ctx.textAlign = "center";
      ctx.font = `850 ${Math.min(30, 16 + long * 0.04)}px ${fonts.sans}`;
      wide(true);
      ctx.fillStyle = ink.fg;
      outline(said.gap, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
  }
  ctx.restore();
}

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const TURN = 2 * Math.PI;
/** Turns the camera the short way round. */
const face = (yaw: number, now: number) => yaw + Math.round((now - yaw) / TURN) * TURN;

/** A move of the camera: distance as a share of the usual one and tilt, from the first to the last moment; the turn in radians a second; `deep`: a way along the axis the shape has into the depth. */
type Move = { dist: [number, number]; pitch: [number, number]; yaw: number; deep?: [number, number]; up?: [number, number] };
const MOVES: Move[] = [
  // Closer from below; a sweep; down from above; round the shape; up out of it.
  { dist: [1.08, 0.72], pitch: [0.16, 0], yaw: 0.05 },
  { dist: [0.94, 0.78], pitch: [-0.06, -0.12], yaw: 0.14 },
  { dist: [0.74, 0.98], pitch: [-0.36, -0.04], yaw: -0.07 },
  { dist: [0.86, 0.8], pitch: [0.1, -0.14], yaw: -0.13 },
  { dist: [0.62, 0.96], pitch: [0.2, -0.06], yaw: 0.06, up: [0.2, 0] },
];
/** Shapes that ask for a way of their own. */
const OWN: Partial<Record<FormationId, Move>> = {
  // Through the career, from its first race towards the light at its end.
  tunnel: { dist: [1.12, 0.86], pitch: [0.05, 0], yaw: 0.06, deep: [0.5, -3.1] },
  // From the edge of the disc up over its middle.
  galaxy: { dist: [0.62, 0.98], pitch: [0.4, -0.22], yaw: 0.07 },
  bloom: { dist: [0.7, 0.98], pitch: [0.3, -0.18], yaw: 0.1 },
  // Along the curtains, close to the ground.
  aurora: { dist: [0.74, 0.92], pitch: [0.12, 0.02], yaw: 0.12 },
  nova: { dist: [0.42, 0.98], pitch: [0.14, 0], yaw: 0.09 },
  fountain: { dist: [0.66, 0.96], pitch: [0.32, -0.02], yaw: 0.08, up: [0.25, 0] },
  knot: { dist: [0.62, 0.95], pitch: [0.3, 0], yaw: 0.11 },
  // Up the steps to the top; along the ladder; into the web from above; down the funnel to the wins.
  pyramid: { dist: [0.72, 0.96], pitch: [0.3, 0], yaw: 0.1, up: [0.4, 0] },
  ladder: { dist: [0.6, 0.94], pitch: [0.06, 0], yaw: 0.07 },
  web: { dist: [0.5, 0.96], pitch: [0.44, -0.12], yaw: 0.1 },
  sun: { dist: [0.62, 0.96], pitch: [0.5, 0], yaw: 0.1 },
  funnel: { dist: [0.8, 0.94], pitch: [-0.34, 0.12], yaw: 0.1, up: [0.4, -0.25] },
  balance: { dist: [0.6, 0.94], pitch: [0.08, 0], yaw: 0.09 },
  lattice: { dist: [0.62, 0.95], pitch: [0.24, 0], yaw: 0.08 },
  pulse: { dist: [0.6, 0.94], pitch: [0.2, 0], yaw: 0.09 },
  // Out of the mouth of the shell; past the tips of the wings; from the sand up over the stands; along the track; up through the threads.
  shell: { dist: [0.58, 0.96], pitch: [0.16, 0], yaw: 0.1 },
  wings: { dist: [0.6, 0.95], pitch: [0.14, 0], yaw: 0.08 },
  colosseum: { dist: [0.44, 0.96], pitch: [0.34, 0], yaw: 0.12 },
  eight: { dist: [0.6, 0.96], pitch: [0.34, 0], yaw: 0.1 },
  medusa: { dist: [0.7, 0.96], pitch: [0.36, 0], yaw: 0.1, up: [-0.4, 0] },
  rosette: { dist: [0.55, 0.95], pitch: [0.42, 0], yaw: 0.12 },
  hive: { dist: [0.55, 0.95], pitch: [0.3, 0], yaw: 0.1 },
  cascade: { dist: [0.62, 0.94], pitch: [0.1, 0], yaw: 0.07 },
  // Low over the piles; past the sheets of a weekend; out of the middle of the comets; down the river and along the ropes; under the arch; up the fan.
  abacus: { dist: [0.6, 0.95], pitch: [0.3, 0], yaw: 0.09 },
  sheets: { dist: [0.62, 0.95], pitch: [0.08, 0], yaw: 0.1 },
  comets: { dist: [0.42, 0.96], pitch: [0.42, 0], yaw: 0.1 },
  river: { dist: [0.6, 0.93], pitch: [0.04, 0], yaw: 0.06 },
  ropes: { dist: [0.55, 0.93], pitch: [0.06, 0], yaw: 0.06 },
  arch: { dist: [0.62, 0.95], pitch: [0.1, 0], yaw: 0.08 },
  fan: { dist: [0.66, 0.95], pitch: [0.08, 0], yaw: 0.07 },
  harp: { dist: [0.6, 0.95], pitch: [0.1, 0], yaw: 0.1 },
  tide: { dist: [0.6, 0.95], pitch: [0.2, 0], yaw: 0.08 },
  atom: { dist: [0.45, 0.96], pitch: [0.2, 0], yaw: 0.12 },
  wall: { dist: [0.66, 0.94], pitch: [0, 0], yaw: 0.05 },
  tracks: { dist: [0.7, 0.92], pitch: [0.36, 0.08], yaw: 0.05 },
};
/** The first scene: from far outside, while the career comes in. */
const OPENING: Move = { dist: [1.7, 0.94], pitch: [-0.42, 0.08], yaw: 0.16 };
/** What a scene lights: its middle, and how far it reaches from there. */
export type Spot = { at: P3; wide: number; /** Nothing but this part of the shape is drawn: the picture is made for it. */ part?: boolean };
/** Points the camera at a scene: `share` of it has passed and `s` seconds, `dt` seconds since the last call. `about` is the middle of what is lit; `force` how far the camera dares to go. */
export function shoot(r: NonNullable<Renderer>, form: FormationId, at: number, share: number, s: number, dt: number, about: Spot | null, force = 1) {
  const home = HOME[form];
  const flat = FRONT.has(form);
  const m = at < 0 ? OPENING : (OWN[form] ?? MOVES[at % MOVES.length]);
  // The whole of what is told has to be in the picture soon after it begins to come on: most of the way is made by then, and afterwards the camera only breathes.
  // The opening and a way into the depth take all of their scene, slow at both ends.
  const e = at < 0 || m.deep ? 0.82 * ease(share) + 0.18 * Math.min(1, share) : 0.88 * ease(s / (ARRIVES + 1)) + 0.12 * Math.min(1, share);
  const k = (flat && !m.deep ? 0.7 : 1) * force;
  const to = ([a, b]: [number, number]) => a + (b - a) * e;
  // A single moment is a small place in a large shape: first the whole is seen, then the camera goes to where it happened, and is there before anything of it comes on.
  const small = about ? Math.max(0, 1 - about.wide / 0.55) : 0;
  const there = ease((s - 0.5) / (ARRIVES - 0.5));
  const goes = small * there * force;
  // One season of a career stands at one end of a shape that has the date on an axis: it takes the middle, and comes closer when it is small.
  const part = about?.part ? 1 - (1 - Math.min(1, Math.max(0.74, about.wide / 1.5))) * (1 - goes) : 1;
  r.camera.dist = home.dist * Math.max(0.3, 1 + (to(m.dist) - 1) * k) * (1 - 0.56 * goes) * part;
  r.camera.pitch = home.pitch + to(m.pitch) * k;
  if (flat) r.camera.yaw = face(home.yaw + m.yaw * (share - 0.5) * 4 * force, r.camera.yaw);
  else r.camera.yaw += m.yaw * dt * force;
  const near = about ? Math.max(about.part ? 0.94 : 0.5 * there, 0.96 * goes) : 0;
  const target = home.target.map((v, i) => v + ((about?.at[i] ?? 0) - v) * near) as P3;
  if (m.deep) target[2] += to(m.deep) * Math.min(1.15, force);
  if (m.up) target[1] += to(m.up) * k * (1 - goes);
  r.camera.target = target;
}
/** The middle of what a scene lights, in a shape: null when it is spread over all of it. */
export function middleOf(l: Layout, form: FormationId, points: readonly number[]): Spot | null {
  if (!points.length || points.length > 400) return null;
  const p = l.positions[form];
  const mid: P3 = [0, 0, 0];
  for (const i of points) for (const k of [0, 1, 2]) mid[k] += p[i * 3 + k] / points.length;
  return { at: mid, wide: Math.max(...points.map((i) => Math.hypot(...[0, 1, 2].map((k) => p[i * 3 + k] - mid[k])))) };
}
