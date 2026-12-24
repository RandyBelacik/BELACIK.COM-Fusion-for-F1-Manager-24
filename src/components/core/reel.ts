import type { FormationId, Layout } from "@/lib/core/layout";
import { lengthOf, runAt, type Run } from "@/lib/core/run";
import type { Scene } from "@/lib/core/story";
import { FRONT, HOME, type Renderer } from "./gl";

type P3 = [number, number, number];

/** Seconds before the first race of a duel, and after its last one. */
const BEFORE = 1.7;
const AFTER = 5;
/** How long a scene of the guided show stands. */
export const secondsOf = (s: Scene) => (s.duel?.run ? BEFORE + lengthOf(s.duel.run) + AFTER : s.id === "start" ? 9 : 7.5);

/** What is on, moment by moment. The words of the show follow it without a new render for every frame. */
export type Reel = {
  /** Share of the scene that has passed, and seconds. */
  share: number;
  s: number;
  /** Steps of the run that have passed; null without a run. */
  u: number | null;
  run: Run | null;
  hear: (f: () => void) => () => void;
  tell: () => void;
};
export function createReel(): Reel {
  const ears = new Set<() => void>();
  const reel: Reel = { share: 0, s: 0, u: null, run: null, hear: (f) => { ears.add(f); return () => void ears.delete(f); }, tell: () => ears.forEach((f) => f()) };
  return reel;
}
/** Steps of a run after so many seconds of its scene. The last round takes its time. */
export function stepsAt(run: Run, s: number, before = BEFORE): number {
  const n = run.steps.length;
  const x = Math.min(1, Math.max(0, (s - before) / lengthOf(run)));
  const slow = Math.min(0.5, 1.6 / n);
  // Even until just before the end, then half as fast.
  const k = 1 / (1 + slow);
  const cut = (1 - slow) * k;
  return n * (x < cut ? x / k : 1 - slow + (x - cut) / (2 * k));
}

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
export const counted = (x: number, exact: number) => (Math.abs(x - exact) < 0.05 ? Math.round(exact * 10) / 10 : Math.floor(x)).toLocaleString("en-GB");
/** The two lights at the head of a run, the line between them and what separates them. */
export function drawRun(ctx: CanvasRenderingContext2D, r: NonNullable<Renderer>, l: Layout, form: FormationId, x: RunNow, ink: { fg: string; mute: string; box: string; light?: boolean }, tones: readonly [string, string], fonts: { mono: string; sans: string }, now: number): void {
  const at = runAt(x.run, x.u);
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
    outline(step.say ? step.say[side] : `${counted(at.points[side], at.to.points[side])}${x.run.kind === "driver" && place ? `  P${place}` : ""}`, tx, y + 9);
  });
  if (p && q && x.run.kind !== "season" && at.done > 0) {
    const gap = Math.abs(at.points[0] - at.points[1]);
    const long = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (long > 90) {
      ctx.globalAlpha = fade;
      ctx.textAlign = "center";
      ctx.font = `850 ${Math.min(30, 16 + long * 0.04)}px ${fonts.sans}`;
      wide(true);
      ctx.fillStyle = ink.fg;
      outline(gap < 0.05 ? "level" : `+${counted(gap, Math.abs(at.to.points[0] - at.to.points[1]))}`, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
  }
  ctx.restore();
}

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const TURN = 2 * Math.PI;
/** Turns the camera the short way round. */
const face = (yaw: number, now: number) => yaw + Math.round((now - yaw) / TURN) * TURN;

/** Moves of the camera for scenes without a run, one after the other: closer from below, a sweep, down from above. */
const MOVES: { dist: [number, number]; pitch: [number, number]; yaw: number }[] = [
  { dist: [1.02, 0.7], pitch: [0.16, 0], yaw: 0.05 },
  { dist: [0.92, 0.78], pitch: [-0.06, -0.12], yaw: 0.16 },
  { dist: [0.72, 0.95], pitch: [-0.34, -0.04], yaw: -0.07 },
];
/** The first scene: from far outside, while the career comes in. */
const OPENING: (typeof MOVES)[number] = { dist: [1.65, 0.9], pitch: [-0.3, 0.05], yaw: 0.22 };
/** Points the camera at a scene: `share` of it has passed, `dt` seconds since the last call. `about` is the middle of what is lit. */
export function shoot(r: NonNullable<Renderer>, form: FormationId, at: number, share: number, dt: number, about: P3 | null) {
  const home = HOME[form];
  const flat = FRONT.has(form);
  const m = at < 0 ? OPENING : MOVES[at % MOVES.length];
  const e = ease(share);
  const k = flat ? 0.45 : 1;
  r.camera.dist = home.dist * (1 + (m.dist[0] + (m.dist[1] - m.dist[0]) * e - 1) * k);
  r.camera.pitch = home.pitch + (m.pitch[0] + (m.pitch[1] - m.pitch[0]) * e) * k;
  if (flat) r.camera.yaw = face(home.yaw + m.yaw * (share - 0.5) * 2.4, r.camera.yaw);
  else r.camera.yaw += m.yaw * dt;
  const near = about ? 0.5 * e : 0;
  r.camera.target = home.target.map((v, i) => v + ((about?.[i] ?? 0) - v) * near) as P3;
}
/** Follows the two lights of a run, close behind, and steps back once they are through. */
export function chase(r: NonNullable<Renderer>, form: FormationId, heads: [P3 | null, P3 | null], share: number, end: number) {
  const home = HOME[form];
  const both = heads.filter((p): p is P3 => !!p);
  if (!both.length) return;
  const mid = [0, 1, 2].map((i) => both.reduce((a, p) => a + p[i], 0) / both.length) as P3;
  const apart = both.length > 1 ? Math.hypot(...[0, 1, 2].map((i) => both[0][i] - both[1][i])) : 0;
  const near = ease(Math.min(1, share * 6)) * (1 - ease(end));
  const flat = FRONT.has(form);
  r.camera.target = home.target.map((v, i) => v + (mid[i] - v) * (0.22 + 0.5 * near)) as P3;
  r.camera.dist = home.dist * (0.96 - (flat ? 0.34 : 0.4) * near + Math.min(0.2, apart * 0.1) * near);
  r.camera.pitch = home.pitch + (flat ? 0 : 0.1) * near;
  const out = Math.hypot(mid[0], mid[2]);
  if (flat) r.camera.yaw = face(home.yaw + 0.16 * near * Math.sin(share * 3), r.camera.yaw);
  else if (out > 0.2) r.camera.yaw = face(Math.atan2(mid[0], mid[2]) - 0.42 + 0.3 * share, r.camera.yaw);
}

/** The middle of what a scene lights, in a shape: null when it is spread over all of it. */
export function middleOf(l: Layout, form: FormationId, points: readonly number[]): P3 | null {
  if (!points.length || points.length > 400) return null;
  const p = l.positions[form];
  const mid: P3 = [0, 0, 0];
  for (const i of points) for (const k of [0, 1, 2]) mid[k] += p[i * 3 + k] / points.length;
  return mid;
}
