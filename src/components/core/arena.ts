import { resolveSeriesColors } from "@/lib/color";
import { circuitOf, results } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { landed, leaders, runAt, type Run } from "@/lib/core/run";
import { code } from "@/lib/core/screens/base";
import { outlineOf, RING } from "@/lib/tracks";
import { textScale } from "@/lib/text-scale";
import { SERIES_COLORS, seriesOnLight } from "../charts/palette";
import { alpha, bloom, clamp, grain, halo, mix, out, outline, plain, shine, smooth, tube, word, type Ink, type Pen } from "../stage/light";
import { LAMPS, rayAt, SPARK, sparkFrom } from "./cues";
import { FAMILY_COLOR, SECOND_COLOR } from "./marks";
import { counted } from "./reel";

/**
 * The arena: a title fight as a scene in a room. Two sides hold one ground, and the border between them stands as far from the middle as
 * one of them leads in points; the blade of light on it is the higher the larger the lead. For every race a pillar rises on each side, as
 * high as the points it brought, white where the race was won, and the camera travels on with the front. It stands on the side of whoever
 * leads, goes over when the lead changes, comes close when it does, and is low where the fight is close. The two gold lines are the points
 * still to be won; once the border has crossed one of them the word Champion rises out of the ground at that race and stays behind there.
 * Over the horizon the circuit of the round is driven once. At the end the camera rises until every pillar lies as a row of a drawing
 * that can be read. Before the first race five pairs of lamps count down; whatever is heard goes by the same seconds (`cues.ts`).
 */
export type Tones = { dark: [string, string]; light: [string, string] };

/** The colours of both sides: those of their constructors, unless the two could not be told apart. */
export function tonesOf(core: Core, run: Run): Tones {
  if (run.kind === "season") return { dark: [FAMILY_COLOR.dark.track, SECOND_COLOR.dark], light: [FAMILY_COLOR.light.track, SECOND_COLOR.light] };
  const last = run.steps.at(-1)!.race;
  const team = (side: number) => (run.kind === "team" ? side : (results(core).findLast((r) => r.driverId === side && (run.season == null || r.seasonId === run.season || r.raceId === last))?.teamId ?? -1));
  const colors = resolveSeriesColors(run.sides.map((x) => ({ team: team(x), color: core.nodes[team(x)]?.c ?? null })), SERIES_COLORS).colors as [string, string];
  return { dark: colors, light: colors.map(seriesOnLight) as [string, string] };
}

const GATE = 96;
const gates = new Map<string, [number, number][]>();
/** An outline as places at even distances, in the middle of a square that reaches from -1 to 1. */
function gateOf(path: string): [number, number][] {
  const known = gates.get(path);
  if (known) return known;
  const { at, from, to } = outline(path);
  const half = Math.max(1, to[0] - from[0], to[1] - from[1]) / 2;
  const own = Array.from({ length: GATE }, (_, i): [number, number] => { const [x, y] = at(i / GATE); return [(x - (from[0] + to[0]) / 2) / half, -(y - (from[1] + to[1]) / 2) / half]; });
  gates.set(path, own);
  return own;
}
/** What stays the same while a run passes. */
type Shape = { gap: number[]; lead: (0 | 1)[]; /** The lead that reaches the end of the ground at each step. */ room: number[]; most: number; best: number; got: [number, number][]; codes: string[]; /** The outline of every round, 96 places in a square of 2. */ gates: [number, number][][]; /** Points still to be won after so many steps. */ open: number[] | null };
const shapes = new WeakMap<Run, Shape>();
function shapeOf(core: Core, run: Run): Shape {
  const known = shapes.get(run);
  if (known) return known;
  const gap = [0, ...run.steps.map(({ points: [a, b] }) => a - b)];
  // The ground has room for the lead so far and the next few races, and gets wider gently.
  const near = gap.map((_, i) => Math.max(26, ...gap.slice(0, i + 4).map(Math.abs)));
  const room = near.map((_, i) => { const l = near.slice(Math.max(0, i - 2), i + 3); return l.reduce((a, b) => a + b, 0) / l.length; });
  const got = run.steps.map(({ points }, i) => [points[0] - (run.steps[i - 1]?.points[0] ?? 0), points[1] - (run.steps[i - 1]?.points[1] ?? 0)] as [number, number]);
  const shape: Shape = {
    gap, lead: [0, ...leaders(run)], room, most: Math.max(26, ...gap.map(Math.abs)), best: Math.max(1, ...got.flat()), got,
    codes: run.steps.map((x) => (run.kind === "season" ? x.label.replace("Round ", "R") : (code(core, x.race) ?? ""))),
    gates: run.steps.map((x) => gateOf(outlineOf(core.nodes[circuitOf(core, x.race)]?.n ?? "")?.path ?? RING)),
    open: run.open?.length ? [run.open[0] + Math.max(...got[0]), ...run.open] : null,
  };
  shapes.set(run, shape);
  return shape;
}
const between = (l: readonly number[], u: number) => { const i = Math.min(l.length - 1, Math.max(0, Math.floor(u))); return mix(l[i], l[Math.min(l.length - 1, i + 1)], clamp(u - i)); };

export type Bout = {
  core: Core;
  run: Run;
  tones: [string, string];
  /** Steps that have passed. */
  u: number;
  /** How far the camera has stepped back to show all of it, 0 to 1. */
  back: number;
  /** Seconds since the first race began, less than 0 before it, and how many there are before it. */
  since?: number;
  before?: number;
  /** Rounds of the season, when more are to come than have been run. */
  rounds: number;
  /** The part of the canvas nothing else stands in: x, y, width, height. */
  box: [number, number, number, number];
};

const surname = (s: string) => s.toUpperCase();
/** How far the border may stand from the middle, as a share of half the ground. */
const REACH = 0.62;
/** How long the points of the best weekend are in the drawing at the end. */
const CORNER = 0.27;
/** How deep a race is, how far the camera stands behind the front, and how high the best weekend rises, where half the ground is 1. */
const [DEEP, AWAY, TALL] = [0.46, 2.1, 0.42];
/** Where a pillar stands beside the ground. */
const [IN, OUT] = [1.03, 1.17];

/** Where the camera is: `lean` from -1 (the first side leads by far) to 1, `near` and `up` from 0 to 1 for a step closer and a lift. */
export type Pose = { lean: number; near: number; up: number; sway: number };
/**
 * Where a place of the room is in the picture. `x`: rounds since the start, `side`: -1 at the left edge to 1 at the right, `y`: height. The
 * camera looks level, so that whatever stands upright stays upright. As it rises (`e`) the rounds spread evenly from top to bottom.
 */
export function roomOf([bx, by, bw, bh]: Bout["box"], u: number, n: number, e: number, { lean, near, up, sway }: Pose) {
  const away = AWAY * (1 - 0.2 * near);
  const f = Math.min(bw * 0.365, bh * 0.92) * AWAY;
  const hy = by + bh * 0.37;
  const high = ((bh * 0.545 * AWAY) / f) * mix(0.8, 1, Math.min(1, Math.abs(lean) * 1.4)) * (1 - 0.2 * near) + up * 1.7;
  const cam = lean * 0.5 + sway;
  const turn = Math.atan2(-lean * 0.16 - cam, away + 1.1);
  const [co, si] = [Math.cos(turn), Math.sin(turn)];
  const [cx, half, top, foot] = [bx + bw / 2, bw * 0.47, by + bh * 0.36, by + bh * 0.95];
  const at = (x: number, side: number, y = 0): [number, number, number] => {
    const [dx, dz] = [side - cam, (u - x) * DEEP + away];
    const k = 1 / Math.max(0.24, dz * co + dx * si);
    const [sx, sy] = [cx + f * (dx * co - dz * si) * k, hy - f * (y - high) * k];
    return e <= 0 ? [sx, sy, k * AWAY] : [mix(sx, cx + side * half * 0.98, e), mix(sy, top + (foot - top) * (x / Math.max(1, n)), e), mix(k * AWAY, 1, e)];
  };
  return { at, hy, /** The last round the camera still has in front of it. */ ahead: u + (away - 0.5) / DEEP };
}

/** Draws the arena on a canvas that lies over the dimmed Core: black (or white, on paper) lets it through. */
export function drawArena(el: HTMLCanvasElement, size: [number, number], ink: Ink, look: [number, number], t: number, bout: Bout): void {
  const c = el.getContext("2d", { alpha: false })!;
  // On a large window the arena is drawn larger with its words.
  const ui = textScale();
  const [w, h] = [size[0] / ui, size[1] / ui];
  const b: Bout = ui === 1 ? bout : { ...bout, box: bout.box.map((x) => x / ui) as Bout["box"] };
  const p: Pen = { c, w, h, grow: 1, t, at: -1, look, ink, narrow: b.box[2] < 620 };
  const k = el.width / w;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  c.fillStyle = ink.paper ? "#ffffff" : "#000000";
  c.fillRect(0, 0, w, h);
  const words = paintArena(p, b);
  if (!ink.paper) { bloom(el, c, 0.4); plain(p); grain(c); }
  plain(p);
  words();
  plain(p);
}

type P3 = [number, number, number];
function paintArena(p: Pen, { core, run, tones, u, back, box, since = 99, before = 1 }: Bout): () => void {
  const { c, ink, look, narrow } = p;
  const s = shapeOf(core, run);
  const n = run.steps.length;
  const at = runAt(run, u);
  const [bx, by, bw, bh] = box;
  const e = smooth(back);
  const season = run.kind === "season";
  /** The way in, 0 to 1: first the two names, then the ground. */
  const come = clamp(1 + since / before);
  const card = 1 - smooth((come - 0.74) / 0.26);
  const ground = 1 - card;
  const scale = mix(between(s.room, u), s.most, e);
  /** The lead of the first side at any moment, moving with the flag. */
  const gapAt = (x: number) => { const i = Math.min(n, Math.max(0, Math.floor(x))); return i >= n ? s.gap[n] : mix(s.gap[i], s.gap[i + 1], landed(x - i)); };
  const border = (x: number) => clamp(gapAt(x) / scale, -1.05, 1.05) * REACH;
  const now = gapAt(u);
  const ahead: 0 | 1 = Math.abs(now) < 0.05 ? s.lead[Math.min(n, at.done)] : now > 0 ? 0 : 1;
  /** Rounds since the title was decided; the last quarter of that round already counts, so that the word stands when the points do. */
  const crowned = run.decided != null && !season ? u - run.decided - 0.75 : -1;
  const over = smooth(crowned / 0.4);
  /** Rounds since the lead last changed hands: felt in the picture for a moment. */
  const taken = (() => { for (let i = at.done; i > 1; i--) if (s.lead[i] !== s.lead[i - 1]) return u - i; return 99; })();
  // The camera follows what has happened, a little late, so that it moves like something heavy.
  const mean = [0, 0.4, 0.8, 1.2, 1.6, 2].reduce((sum, d) => sum + gapAt(Math.max(0, u - d)), 0) / 6;
  const lean = -clamp((mean / scale) * 1.15, -1, 1) * (1 - e);
  const near = Math.max(smooth(taken / 0.25) * (1 - smooth((taken - 0.5) / 1.2)), smooth(crowned / 0.5) * (1 - smooth((crowned - 1.1) / 1.3))) * (1 - e);
  const room = roomOf(box, u, n, e, { lean, near, up: card ** 2 + smooth(e * 2) * 0.35, sway: (Math.sin(p.t * 0.21) * 0.05 + look[0] * 0.09) * (1 - e) });
  const { hy } = room;
  const put = (x: number, side: number, y = 0) => room.at(x, side, y);
  /** The past sinks into the dark, unless all of it is shown. */
  const lit = (x: number) => mix(clamp(1 - (u - x) / 17) ** 1.5, 1, e) * ground;
  /** When the camera rises every row comes on once more, with the tone that belongs to it. */
  const again = (i: number) => (back <= 0 || back >= 1 ? 1 : 0.45 + 0.55 * clamp((back - rayAt(i, n)) * 14) + 0.7 * clamp(1 - Math.abs(back - rayAt(i, n) - 0.04) * 18));
  const path = (l: readonly (readonly [number, number, number])[], close = false) => { l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
  const line = (l: readonly P3[], a: number, wide = 1) => { if (a <= 0.004) return; c.globalAlpha = a; c.lineWidth = wide; c.beginPath(); path(l); c.stroke(); };
  const first = e > 0 ? 0 : Math.max(0, u - 18);
  const step = Math.max(0.125, (u - first) / 170);
  const xs = Array.from({ length: Math.ceil((u - first) / step) + 1 }, (_, i) => Math.min(u, first + i * step));
  const share = (side: 0 | 1) => (side === ahead ? 1 : 0.62) * (side === ahead ? 1 : 1 - 0.7 * over);
  const bright = (side: 0 | 1) => (ink.paper ? tones[side] : mixHex(tones[side]));

  shine(p);
  const [y0, y1] = [put(first, 0)[1], put(u, 0)[1]];
  // The horizon: the light of both sides behind everything, the stronger that of whoever leads.
  if (ground > 0.01 && e < 1) {
    const mid = clamp((put(u, border(u))[0] - bx) / bw, 0.12, 0.88);
    const far = c.createLinearGradient(bx, 0, bx + bw, 0);
    far.addColorStop(0, alpha(tones[0], 0)); far.addColorStop(mid * 0.55, alpha(tones[0], 0.9 * share(0))); far.addColorStop(mid, alpha(ink.fg, 0.7)); far.addColorStop(1 - (1 - mid) * 0.55, alpha(tones[1], 0.9 * share(1))); far.addColorStop(1, alpha(tones[1], 0));
    c.fillStyle = far;
    for (const [tall, a] of ink.paper ? [[1, 0.6]] : [[1.2, 0.75], [10, 0.06], [34, 0.035], [90, 0.022]]) { c.globalAlpha = a * ground * (1 - e); c.fillRect(bx, hy - tall / 2, bw, tall); }
    c.globalAlpha = 1;
  }

  // The circuit of the round, large over the horizon, driven once while the race is run.
  const race = Math.min(n - 1, at.done);
  const part = at.done >= n ? 1 : at.part;
  const [gx, gy, gr] = [bx + bw / 2 - lean * bw * 0.02 - look[0] * 6, narrow ? by + bh * 0.255 : by + bh * 0.175, narrow ? Math.min(bh * 0.1, bw * 0.2) : Math.min(bh * 0.165, bw * 0.13)];
  const gate = (1 - smooth(e * 2.5)) * ground;
  if (gate > 0.01) {
    const own = s.gates[race];
    const won = run.steps[race].won;
    const tone = won >= 0 ? tones[won as 0 | 1] : ink.mute;
    const show = gate * (at.done >= n ? 1 : smooth(part * 9) * (1 - smooth((part - 0.93) / 0.07) * 0.85));
    const spot = (i: number): [number, number] => { const q = Math.floor(i); const [a, b] = [own[((q % GATE) + GATE) % GATE], own[(((q + 1) % GATE) + GATE) % GATE]]; return [gx + mix(a[0], b[0], i - q) * gr, gy - mix(a[1], b[1], i - q) * gr]; };
    c.lineJoin = "round"; c.strokeStyle = ink.mute; c.lineWidth = 1.2; c.globalAlpha = 0.4 * show;
    c.beginPath(); for (let i = 0; i <= GATE; i++) { const q = spot(i); if (i) c.lineTo(...q); else c.moveTo(...q); } c.stroke(); c.globalAlpha = 1;
    const way = smooth(clamp(part / 0.74)) * GATE;
    const known = smooth((part - 0.74) / 0.12);
    const drive = (from: number) => () => { for (let i = Math.max(0, from); i < way; i++) { const q = spot(i); if (i > Math.max(0, from)) c.lineTo(...q); else c.moveTo(...q); } c.lineTo(...spot(way)); };
    if (way > 0) tube(p, drive(0), known > 0.5 ? tone : ink.fg, 2.2, 0.28 + 0.5 * known, "#ffffff", show * 0.85);
    // Whoever drives it: a short bright trail.
    if (way > 0 && way < GATE) { tube(p, drive(way - 9), ink.fg, 3, 0.9, "#ffffff", show); const q = spot(way); halo(p, q[0], q[1], 16, "#ffffff", 0.55 * show); }
  }

  // The ground of both sides, a dark polished floor, brightest at the front.
  if (ground > 0.01 && u > 0) for (const side of [0, 1] as const) {
    const g = c.createLinearGradient(0, y0, 0, y1 + 1);
    const a = (ink.paper ? 0.34 : 0.27) * share(side) * ground * mix(1, 0.66, e);
    g.addColorStop(0, alpha(tones[side], a * mix(0.04, 0.8, e))); g.addColorStop(0.6, alpha(tones[side], a * mix(0.42, 0.9, e))); g.addColorStop(1, alpha(tones[side], a));
    c.fillStyle = g;
    c.beginPath(); path([...xs.map((x) => put(x, side ? 1 : -1)), ...[...xs].reverse().map((x) => put(x, border(x)))], true); c.fill();
  }
  c.strokeStyle = ink.fg;
  if (ground > 0.01) {
    for (const side of [-1, 1]) line([put(Math.min(room.ahead, u + 4), side), put(first, side)], 0.2 * ground * (1 - 0.4 * e));
    line([put(u, -1), put(u, 1)], 0.5 * ground);
    c.setLineDash([3, 8]); line([put(Math.min(room.ahead, mix(u + 2.4, n, e)), 0), put(first, 0)], 0.3 * ground); c.setLineDash([]);
  }
  // The points still to be won, on both sides of the middle. Ahead of the front they go on: that much is known before the race.
  const open = s.open;
  const limit = (x: number) => (open ? between(open, x) / scale : 9) * REACH;
  if (open && ground > 0.01) {
    const end = Math.min(n, e > 0 ? n : room.ahead);
    c.strokeStyle = ink.gold;
    for (const side of [-1, 1]) {
      const l = Array.from({ length: 121 }, (_, i) => first + ((end - first) * i) / 120).filter((x) => limit(x) <= 1);
      if (l.length < 2) continue;
      const pts = l.map((x) => put(x, side * limit(x)));
      if (!ink.paper) line(pts, 0.12 * ground, 6);
      line(pts, (ink.paper ? 0.95 : 0.85) * ground, 1.5);
    }
  }

  const em = (x: string) => { c.save(); c.font = `850 100px ${ink.sans}`; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded"; const { width } = c.measureText(x); c.restore(); return Math.max(1, width) / 100; };

  // One pillar: its face towards the reader, its side towards the middle, and the floor that gives it back.
  const pillar = (i: number, side: 0 | 1, show: number) => {
    const last = run.steps[i - 1];
    const points = s.got[i - 1][side] * (i <= at.done ? 1 : landed(at.part));
    if (points <= 0) return;
    const place = last.place[side];
    const won = place === 1 && !season;
    const tall = TALL * (points / s.best);
    const long = CORNER * (points / s.best);
    const z = side ? 1 : -1;
    const [a, b] = [put(i - 0.24, z * OUT), put(i - 0.24, z * IN)];
    const [t0, t1] = [put(i - 0.24, z * OUT, tall), put(i - 0.24, z * IN, tall)];
    // In the drawing at the end the pillar lies in the corner of its row.
    const flat = (row: number, x: number): P3 => put(row, z * x);
    const quad = e <= 0 ? [a, b, t1, t0] : (() => { const r = [flat(i - 0.14, 1), flat(i - 0.14, 1 - long), flat(Math.max(0, i - 0.82), 1 - long), flat(Math.max(0, i - 0.82), 1)]; return [a, b, t1, t0].map((q, j): P3 => [mix(q[0], r[j][0], e), mix(q[1], r[j][1], e), 1]); })();
    const col = won ? (ink.paper ? ink.fg : bright(side)) : tones[side];
    const strong = clamp((won ? 1 : place != null && place <= 3 ? 0.78 : 0.5) * show * (0.4 + 0.6 * share(side)));
    if (strong < 0.012) return;
    const [low, high] = [quad[0][1], quad[2][1]];
    const face = c.createLinearGradient(0, low, 0, high === low ? low - 1 : high);
    face.addColorStop(0, alpha(col, strong * mix(0.12, 0.92, e))); face.addColorStop(0.7, alpha(col, strong * mix(0.5, 0.92, e))); face.addColorStop(1, alpha(col, strong * 0.95));
    if (e < 0.6) {
      const k = 1 - e / 0.6;
      const [f, ft] = [put(i - 0.86, z * IN), put(i - 0.86, z * IN, tall)];
      const deep = c.createLinearGradient(0, f[1], 0, ft[1] === f[1] ? f[1] - 1 : ft[1]);
      deep.addColorStop(0, alpha(tones[side], strong * 0.05)); deep.addColorStop(1, alpha(tones[side], strong * 0.55));
      c.globalAlpha = k; c.fillStyle = deep; c.beginPath(); path([b, f, ft, t1], true); c.fill();
      c.strokeStyle = col; line([ft, t1], strong * 0.7 * k, 1);
      // The floor.
      const m = [put(i - 0.24, z * OUT, -tall * 0.75), put(i - 0.24, z * IN, -tall * 0.75)];
      const gone = c.createLinearGradient(0, a[1], 0, m[0][1] === a[1] ? a[1] + 1 : m[0][1]);
      gone.addColorStop(0, alpha(col, strong * (ink.paper ? 0.12 : 0.2))); gone.addColorStop(1, alpha(col, 0));
      c.globalAlpha = k; c.fillStyle = gone; c.beginPath(); path([a, b, m[1], m[0]], true); c.fill();
      // A win sends its light up for a moment.
      const age = u - i;
      if (won && !ink.paper && age > -0.12 && age < 1.1) {
        const up = [put(i - 0.24, z * OUT, tall + 0.5), put(i - 0.24, z * IN, tall + 0.5)];
        const ray = c.createLinearGradient(0, t0[1], 0, up[0][1]);
        ray.addColorStop(0, alpha(tones[side], 0.34)); ray.addColorStop(1, alpha(tones[side], 0));
        c.globalAlpha = k * smooth((age + 0.12) / 0.2) * (1 - smooth(age / 1.1)) * show; c.fillStyle = ray; c.beginPath(); path([t0, t1, up[1], up[0]], true); c.fill();
      }
    }
    c.globalAlpha = 1; c.fillStyle = face; c.beginPath(); path(quad, true); c.fill();
    if (e < 0.5) { c.strokeStyle = won ? (ink.paper ? ink.fg : "#ffffff") : col; line([t0, t1], clamp(strong * 1.2) * (1 - 2 * e), Math.max(1, 2.2 * t0[2])); }
  };

  // The word at the race that decides it: gold letters that rise out of the ground, stand there, and stay behind.
  const says = run.kind === "team" ? "CHAMPIONS" : "CHAMPION";
  const word3 = () => {
    const show = smooth(crowned / 0.12) * (1 - smooth(e * 3)) * ground;
    if (show <= 0.01) return;
    const spot = run.decided! + 0.35;
    const [l, r] = [put(spot, -0.93), put(spot, 0.93)];
    const px = Math.abs(r[0] - l[0]) / em(says);
    const [x, y] = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
    const cap = px * 0.7;
    const rise = out(crowned / 0.55);
    const slant = Math.atan2(r[1] - l[1], r[0] - l[0]);
    const fog = clamp(1.25 - (u - spot) / 9);
    if (fog <= 0.01) return;
    c.save();
    c.translate(x, y); c.rotate(slant);
    c.font = `850 ${px}px ${ink.sans}`;
    if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    const wide = Math.abs(r[0] - l[0]) * 0.56;
    // What stands before it is hidden by it, and it is given back by the floor.
    c.globalCompositeOperation = "source-over";
    c.save(); c.beginPath(); c.rect(-wide, -cap * 1.3, wide * 2, cap * 1.3); c.clip();
    c.globalAlpha = 0.72 * show * fog; c.fillStyle = ink.paper ? "#ffffff" : "#040206"; c.fillText(says, 0, cap * (1 - rise));
    const body = c.createLinearGradient(0, -cap, 0, 0);
    body.addColorStop(0, ink.paper ? ink.gold : "#fff0c4"); body.addColorStop(0.45, ink.gold); body.addColorStop(1, alpha(ink.gold, ink.paper ? 0.55 : 0.16));
    c.globalAlpha = show * fog; c.fillStyle = body; c.fillText(says, 0, cap * (1 - rise));
    // Light runs over it once.
    const run_ = clamp((crowned - 0.3) / 0.9);
    if (run_ > 0 && run_ < 1 && !ink.paper) {
      const sx = mix(-wide, wide, run_);
      const g = c.createLinearGradient(sx - cap, 0, sx + cap, cap * 0.5);
      g.addColorStop(0, "#ffffff00"); g.addColorStop(0.5, "#ffffff"); g.addColorStop(1, "#ffffff00");
      c.fillStyle = g; c.fillText(says, 0, cap * (1 - rise));
    }
    c.restore();
    c.save(); c.beginPath(); c.rect(-wide, 0, wide * 2, cap); c.clip(); c.scale(1, -1);
    const back_ = c.createLinearGradient(0, 0, 0, -cap * 0.8);
    back_.addColorStop(0, alpha(ink.gold, ink.paper ? 0.2 : 0.26)); back_.addColorStop(1, alpha(ink.gold, 0));
    c.globalAlpha = show * fog * rise; c.fillStyle = back_; c.fillText(says, 0, cap * (1 - rise)); c.restore();
    c.restore();
    shine(p);
  };

  // The border and the blade of light on it, as high as the lead.
  const blade = (from: number, to: number) => {
    const part_ = xs.filter((x) => x >= from - 1e-6 && x <= to + 1e-6);
    if (part_.length < 2) return;
    const pieces: { side: 0 | 1; l: number[] }[] = [];
    for (const x of part_) { const g = gapAt(x); const last = pieces.at(-1); const side: 0 | 1 = Math.abs(g) < 0.05 ? (last?.side ?? ahead) : g > 0 ? 0 : 1; if (!last || last.side !== side) pieces.push({ side, l: last ? [last.l.at(-1)!, x] : [x] }); else last.l.push(x); }
    const calm = ground * (0.8 + 0.2 * clamp(1 - taken));
    for (const { side, l } of pieces) {
      const foot = l.map((x) => put(x, border(x)));
      const g = (tone: string, a = 1) => { const x = c.createLinearGradient(0, y0, 0, y1 + 1); x.addColorStop(0, alpha(tone, a * mix(0.08, 1, e))); x.addColorStop(0.5, alpha(tone, a * mix(0.55, 1, e))); x.addColorStop(1, alpha(tone, a)); return x; };
      if (e < 0.5 && foot.length > 1) {
        const edge = l.map((x) => put(x, border(x), 0.03 + 0.3 * Math.min(1, Math.abs(gapAt(x)) / scale)));
        c.globalAlpha = calm * (1 - 2 * e); c.fillStyle = g(tones[side], ink.paper ? 0.26 : 0.3); c.beginPath(); path([...foot, ...[...edge].reverse()], true); c.fill();
        c.strokeStyle = g(bright(side), 0.8); line(edge, calm * (1 - 2 * e) * 0.8, 1.2);
      }
      tube(p, () => path(foot), g(tones[side]), mix(3, 2.4, e), 0.9, ink.paper ? tones[side] : g("#ffffff"), calm);
    }
  };

  const from = Math.max(1, Math.floor(first) + 1);
  const upTo = Math.min(n, Math.ceil(u));
  const tall = Math.abs(put(2, 0)[1] - put(1, 0)[1]);
  // From the horizon to the front, so that what is nearer stands before what is farther.
  const split = crowned > 0 ? Math.min(u, run.decided! + 0.35) : u;
  const rows = (lo: number, hi: number) => {
    for (let i = lo; i <= hi; i++) {
      const show = lit(i) * again(i - 1);
      if (show < 0.02) continue;
      const row = Math.min(i, u);
      const m = put(row, border(row));
      for (const side of [0, 1] as const) { c.strokeStyle = tones[side]; line([put(row, side ? 1 : -1), m], clamp(0.34 * show * share(side)), Math.max(0.6, m[2])); }
      for (const side of [0, 1] as const) pillar(i, side, show);
    }
  };
  if (ground > 0.01 && u > 0.02) {
    if (crowned > 0) { rows(from, Math.min(upTo, run.decided!)); blade(first, split); word3(); rows(Math.max(from, run.decided! + 1), upTo); blade(split, u); }
    else { rows(from, upTo); blade(first, u); }
    const [x, y, k] = put(u, border(u));
    // Where the two stand now, and a wave over the floor when the lead has changed hands.
    halo(p, x, y, bh * 0.085, tones[ahead], 0.32 * ground * (1 - 0.6 * e));
    if (!ink.paper) { c.globalAlpha = 1; c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x, y, 3.2 * Math.min(1.4, k), 0, Math.PI * 2); c.fill(); }
    if (taken < 1.1 && e <= 0) for (const late of [0, 0.16]) {
      const f = clamp((taken - late) / 0.9);
      if (f <= 0 || f >= 1) continue;
      const r = 1.5 * out(f);
      const ring = Array.from({ length: 73 }, (_, i): P3 => { const a = (i / 72) * Math.PI * 2; return put(u - taken + (Math.sin(a) * r) / DEEP, border(u - taken) + Math.cos(a) * r); }).filter((q) => q[2] < 6);
      c.strokeStyle = bright(ahead); line(ring, 0.55 * (1 - f) ** 1.5 * ground, 2);
    }
    // The race at which the border crossed a gold line stays marked in the drawing.
    if (run.decided != null && open && e > 0.5) { const q = put(run.decided + 1, border(run.decided + 1)); c.strokeStyle = ink.gold; line(Array.from({ length: 33 }, (_, i): P3 => [q[0] + Math.cos((i / 32) * Math.PI * 2) * 9, q[1] + Math.sin((i / 32) * Math.PI * 2) * 9, 1]), 2 * e - 1, 1.8); }
  }

  // The points fly from the circuit to the pillar they build, each with a short tail.
  if (gate > 0.01 && !season && at.done < n) for (const side of [0, 1] as const) for (let i = 0; i < s.got[race][side]; i++) {
    const fly = (d: number): [number, number] | null => { const f = (part - d - sparkFrom(i, side)) / SPARK; if (f <= 0 || f >= 1) return null; const m = smooth(f); const [tx, ty] = put(race + 0.6, (side ? 1 : -1) * mix(IN, OUT, (i % 5) / 4), TALL * (s.got[race][side] / s.best) * landed(part)); return [mix(gx, tx, m), mix(gy + gr * 0.4, ty, m ** 1.7)]; };
    const [a, b] = [fly(0), fly(0.014)];
    if (!a) continue;
    c.strokeStyle = bright(side); c.lineCap = "round";
    line([[...(b ?? a), 1], [...a, 1]], gate * 0.75, 1.6);
  }
  c.globalAlpha = 1;

  const names = run.short.map(surname);
  const wide = names.map(em);
  const widest = Math.max(...wide);

  // Before the first race: the gantry with its five pairs of lamps over the two names.
  if (card > 0.01) {
    const size = Math.min(bh * 0.034, bw * 0.024);
    const gap = size * 3.5;
    const top = by + bh * 0.15;
    LAMPS.forEach((from_, i) => {
      const on = come >= from_ && since < 0 && come < 0.9;
      const x = bx + bw / 2 + (i - 2) * gap;
      const a = card * smooth(come * 9 - i * 0.4);
      plain(p);
      c.globalAlpha = a; c.fillStyle = ink.paper ? "#17131a" : "#100c14"; c.fillRect(x - size * 1.45, top - size * 1.5, size * 2.9, size * 5.6);
      c.strokeStyle = ink.mute; c.globalAlpha = 0.35 * a; c.lineWidth = 1; c.strokeRect(x - size * 1.45, top - size * 1.5, size * 2.9, size * 5.6);
      for (const j of [0, 1]) {
        const y = top + j * size * 2.6;
        const g = c.createRadialGradient(x, y - size * 0.2, 0, x, y, size);
        if (on) { g.addColorStop(0, "#ffd2c4"); g.addColorStop(0.35, "#ff3b22"); g.addColorStop(1, "#c20f04"); } else { g.addColorStop(0, "#2b2130"); g.addColorStop(1, "#1a141f"); }
        c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(x, y, size, 0, Math.PI * 2); c.fill();
        if (on && !ink.paper) { shine(p); halo(p, x, y, size * 4.6, "#ff2a1e", 0.34 * a); plain(p); }
      }
    });
    c.globalAlpha = 1;
    shine(p);
  }

  return () => {
    const points = counted(at).points;
    const gap = counted(at).gap;
    const pad = narrow ? 14 : bw * 0.026;
    const size = Math.min(bh * 0.066, (bw * (narrow ? 0.4 : 0.27)) / widest, 60);
    const figure = narrow ? size * 1.9 : size * 2.05;
    const small = narrow ? 12 : clamp(bh * 0.021, 13, 20);
    // On the way in the names fill the room, one under the other.
    const large = Math.min(bh * 0.27, (bw * 0.86) / widest);
    const f = smooth(ground * 1.6 - 0.6);
    const count = (k: number, most: number) => run.steps.slice(0, at.done).filter((x) => x.place[k] != null && x.place[k]! <= most).length;
    for (const side of [0, 1] as const) {
      const [sx, align] = side ? [bx + bw - pad, "right" as const] : [bx + pad, "left" as const];
      const slide = out((come - side * 0.07) / 0.42);
      const drift = (side ? 1 : -1) * bw * (0.16 * (1 - slide) - 0.012 * come) * card;
      const z = mix(size, large, card);
      const x = mix(sx, bx + bw * (side ? 0.955 : 0.045), card) + drift;
      const y = mix(by + size * 0.7, by + bh * (side ? 0.81 : 0.545), card);
      const calm = mix(1, side === ahead ? 1 : 0.5, over);
      const show = calm * smooth((come - side * 0.07) / 0.16);
      if (card > 0.02) {
        // Each name comes out of the light of its side.
        const long = z * wide[side];
        const g = c.createLinearGradient(side ? x : x, 0, side ? x - long : x + long, 0);
        g.addColorStop(0, mix(0, 1, card) > 0.5 ? tones[side] : ink.fg); g.addColorStop(clamp(0.75 - come * 0.5, 0.05, 1), ink.fg); g.addColorStop(1, ink.fg);
        c.save(); c.globalAlpha = show; c.font = `850 ${z}px ${ink.sans}`; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
        c.textAlign = align; c.textBaseline = "middle"; c.fillStyle = g; c.fillText(names[side], x, y); c.restore();
      } else word(p, names[side], x, y, { size: z, face: "sans", weight: 850, color: ink.fg, align, a: show });
      if (f <= 0.01) continue;
      word(p, points[side], sx, by + size * 1.32 + figure * 0.54, { size: figure, face: "sans", weight: 850, color: tones[side], align, a: f * calm });
      const [wins, podiums] = [count(side, 1), count(side, 3)];
      const title = crowned > 0 && side === ahead;
      const turned = side === ahead && taken < 1.2 && u < n;
      const text = title ? (run.kind === "team" ? "Champions" : "Champion") : turned ? "takes the lead" : season ? (run.steps[race].say?.[side] ?? "") : `${wins} ${wins === 1 ? "win" : "wins"}${narrow ? "" : `, ${podiums} ${podiums === 1 ? "podium" : "podiums"}`}`;
      word(p, text, sx, by + size * 1.42 + figure * 1.1 + small * 0.6, { size: title ? small * 1.5 : small, face: title || turned ? "sans" : "mono", weight: title || turned ? 750 : 500, color: title ? ink.gold : turned ? tones[side] : ink.mute, align, a: f });
      // What the race brought rides on its pillar.
      if (season || e > 0 || ground < 1) continue;
      for (const i of [at.done, at.done + 1]) {
        if (i < 1 || i > n) continue;
        const live = i > at.done;
        const got = s.got[i - 1][side];
        const a = (live ? smooth((part - 0.24) / 0.16) : 1 - smooth(part / 0.3)) * calm;
        if (a <= 0.01) continue;
        const h_ = TALL * (got / s.best) * (live ? landed(part) : 1);
        const [px, py, k] = put(i - 0.24, (side ? 1 : -1) * (IN + OUT) / 2, h_);
        const place = run.steps[i - 1].place[side];
        const big = clamp(26 * k, 14, narrow ? 17 : 40) * (narrow ? 0.9 : 1);
        const tx = clamp(px, bx + big * 1.4, bx + bw - big * 1.4);
        word(p, place != null ? `P${place}` : run.steps[i - 1].at[side] ? "Out" : "Absent", tx, Math.min(py, by + bh * 0.86) - big * 1.25, { size: big, face: "sans", weight: 850, align: "center", a });
        if (got) word(p, `+${got.toLocaleString("en-GB")}`, tx, Math.min(py, by + bh * 0.86) - big * 0.46, { size: Math.max(12, big * 0.56), weight: 700, color: bright(side), align: "center", a });
      }
    }
    // The lead stands on the ground beside the border; at the end above the whole season.
    if (f > 0.01 && u > 0.2) {
      const y = put(u, 0)[1];
      const px = mix(Math.min(bh * 0.115, bw * (narrow ? 0.105 : 0.13), 104), Math.min(bh * 0.16, bw * (narrow ? 0.15 : 0.11), 150), e);
      const beside = xs.map((q) => put(q, border(q))).filter((q) => q[1] > y - px * 1.5).map((q) => q[0]);
      const x = ahead ? Math.max(...beside) : Math.min(...beside);
      const level = gap === "level";
      const lx = mix(x + (level || ahead ? 1 : -1) * px * 0.42, bx + bw / 2, e);
      const ly = mix(y - px * 0.72, by + bh * (narrow ? 0.26 : 0.15), e);
      const align = e > 0.5 || level ? (e > 0.5 ? "center" : "left") : ahead ? "left" : "right";
      word(p, gap, lx, ly, { size: level ? px * 0.6 : px, face: "sans", weight: 850, color: level ? ink.fg : mixTo(ink.paper ? tones[ahead] : ink.fg, tones[ahead], e), align, a: f * (e > 0 && e < 1 ? Math.abs(e - 0.5) * 2 : 1) * (crowned > -0.1 && e <= 0 ? smooth((crowned - 1) / 0.5) : 1) });
      if (e > 0.5) word(p, level ? "Level on points" : "points ahead", bx + bw / 2, by + bh * (narrow ? 0.26 : 0.15) + px * 0.68, { size: small, color: ink.mute, align: "center", a: (e - 0.5) * 2 });
    }
    // Which race a row is, as many as there is room for.
    const every = Math.max(1, Math.ceil((small * 1.05) / Math.max(1, tall)));
    if (f > 0.01 && e > 0.5) for (let i = from; i <= Math.min(upTo, at.done || 0); i++) {
      const [x, y] = put(i - 0.47, -1);
      if ((i - 1) % every || (narrow && every > 1)) continue;
      const a = f * lit(i) * (2 * e - 1);
      // Rows thinner than a word have their names beside the ground.
      const out_ = every > 1;
      word(p, s.codes[i - 1], out_ ? x - 8 : x + 7, y, { align: out_ ? "right" : "left", size: Math.min(small, tall * every * 0.8, 15), weight: 700, color: s.got[i - 1][0] > 0 && !out_ ? (ink.paper ? "#ffffff" : "#0b0710") : ink.mute, a });
      if (narrow || out_ || season) continue;
      for (const k of [0, 1] as const) {
        const place = run.steps[i - 1].place[k];
        const long = CORNER * (s.got[i - 1][k] / s.best);
        const q = put(i - 0.47, k ? 1 - long : -1 + long);
        if (place != null) word(p, `P${place}`, q[0] + (k ? -8 : 8) + (k ? 0 : s.got[i - 1][0] > 0 ? 0 : 34), q[1], { size: Math.min(small, tall * 0.8, 15), color: ink.fg, weight: run.steps[i - 1].won === k ? 700 : 500, align: k ? "right" : "left", a: a * (run.steps[i - 1].won === k ? 1 : 0.7) });
      }
    }
    // What the gold lines are, where one of them comes into the ground.
    if (open && f > 0.01 && !season && at.done < n && crowned <= 0) {
      const left = Math.round(between(open, at.done));
      const x = [u + 0.3, u, u - 1].find((q) => q >= 0 && limit(q) < 0.96);
      if (x != null) { const [qx, qy] = put(x, limit(x)); word(p, `${left} still to win`, qx + 10, qy + (narrow ? 12 : 2), { size: small, color: ink.gold, align: "left", a: f * 0.95 * (1 - smooth(e * 3)) }); }
    }
  };
}
const mixTo = (a: string, b: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), t)).toString(16).padStart(2, "0")).join("")}`;
/** A colour half way to white: what burns brighter than its surroundings. */
const mixHex = (hex: string) => `#${[1, 3, 5].map((i) => Math.round(mix(parseInt(hex.slice(i, i + 2), 16), 255, 0.72)).toString(16).padStart(2, "0")).join("")}`;
