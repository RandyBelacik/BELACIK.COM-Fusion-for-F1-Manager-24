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
 * The arena: two sides, one ground, and a border between them. The ground on the left belongs to the first side, the ground on the right to
 * the second, and the border stands as far from the middle as one of them leads in points: whoever leads holds more of it. Every race adds a
 * row at the front, in its corner the points each side brought home, and the rows before it run back to the horizon. The two gold lines are the points
 * still to be won: they close in with every race, and once the border has crossed one of them nobody can catch up. Above the horizon the
 * circuit of the round is driven once. At the end the camera rises until the whole season lies there as a drawing that can be read row by row.
 * Five lamps before the first race count down to it; whatever is heard goes by the same seconds (`cues.ts`).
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
/** How far the border may stand from the middle, as a share of half the ground. The rest is for the points of a weekend. */
const REACH = 0.6;
/** How long the points of the best weekend are in their corner. */
const CORNER = 0.27;

/**
 * Where a place of the ground is in the picture. `x`: rounds since the start, `side`: -1 at the left edge to 1 at the right. The newest row
 * is at the front and everything before it runs back to the horizon; as the camera rises (`e`), the rows spread evenly from top to bottom.
 */
export function groundOf([bx, by, bw, bh]: Bout["box"], u: number, n: number, e: number, tilt = 0) {
  const [cx, half] = [bx + bw / 2, bw * 0.47];
  const [far, front] = [by + bh * (0.36 + tilt), by + bh * 0.97];
  const [top, foot] = [by + bh * 0.36, by + bh * 0.99];
  return (x: number, side: number): [number, number, number] => {
    const p = 1 / Math.max(0.3, 1 + 0.36 * (u - x));
    const s = mix(p, 1, e);
    return [cx + side * half * mix(p, 0.98, e), mix(far + (front - far) * p, top + (foot - top) * (x / Math.max(1, n)), e), s];
  };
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
  if (!ink.paper) { bloom(el, c, 0.34); plain(p); grain(c); }
  plain(p);
  words();
  plain(p);
}

function paintArena(p: Pen, { core, run, tones, u, back, box, since = 99, before = 1 }: Bout): () => void {
  const { c, ink, look, narrow, w, h } = p;
  const s = shapeOf(core, run);
  const n = run.steps.length;
  const at = runAt(run, u);
  const [bx, by, bw, bh] = box;
  const e = smooth(back);
  /** The way in, 0 to 1: first the two names, then the ground. */
  const come = clamp(1 + since / before);
  const card = 1 - smooth((come - 0.72) / 0.28);
  const ground = 1 - card;
  const see = groundOf(box, u, n, e, look[1] * 0.012);
  const put = (x: number, side: number): [number, number, number] => { const q = see(x, side); return [q[0] - look[0] * 10 * (1 - q[2]) * (1 - e), q[1], q[2]]; };
  const scale = mix(between(s.room, u), s.most, e);
  /** The lead of the first side at any moment, moving with the flag. */
  const gapAt = (x: number) => { const i = Math.min(n, Math.max(0, Math.floor(x))); return i >= n ? s.gap[n] : mix(s.gap[i], s.gap[i + 1], landed(x - i)); };
  const border = (x: number) => clamp(gapAt(x) / scale, -1.05, 1.05) * REACH;
  const now = gapAt(u);
  const ahead: 0 | 1 = Math.abs(now) < 0.05 ? s.lead[Math.min(n, at.done)] : now > 0 ? 0 : 1;
  /** Rounds since the title was decided; the last quarter of that round already counts, so that the word stands when the points do. */
  const crowned = run.decided != null && run.kind !== "season" ? u - run.decided - 0.75 : -1;
  const over = smooth(crowned / 0.4);
  /** Rounds since the lead last changed hands: felt in the picture for a moment. */
  const taken = (() => { for (let i = at.done; i > 1; i--) if (s.lead[i] !== s.lead[i - 1]) return u - i; return 99; })();
  /** The past sinks into the dark, unless all of it is shown. */
  const lit = (x: number) => mix(clamp(1 - (u - x) / 15) ** 1.4, 1, e) * ground;
  /** When the camera rises every row comes on once more, with the tone that belongs to it. */
  const again = (i: number) => (back <= 0 || back >= 1 ? 1 : 0.45 + 0.55 * clamp((back - rayAt(i, n)) * 14) + 0.7 * clamp(1 - Math.abs(back - rayAt(i, n) - 0.04) * 18));
  const path = (l: readonly (readonly [number, number, number])[], close = false) => { l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
  const first = e > 0 ? 0 : Math.max(0, u - 16);
  const step = Math.max(0.125, (u - first) / 160);
  const xs = Array.from({ length: Math.ceil((u - first) / step) + 1 }, (_, i) => Math.min(u, first + i * step));
  const share = (side: 0 | 1) => (side === ahead ? 1 : 0.5) * (side === ahead ? 1 : 1 - 0.72 * over);

  shine(p);
  // The ground of both sides, brightest at the front.
  const [y0, y1] = [put(first, 0)[1], put(u, 0)[1]];
  if (ground > 0.01 && u > 0) for (const side of [0, 1] as const) {
    const g = c.createLinearGradient(0, y0, 0, y1 + 1);
    const a = (ink.paper ? 0.3 : 0.24) * share(side) * ground * mix(1, 0.7, e);
    g.addColorStop(0, alpha(tones[side], a * mix(0.05, 0.75, e)));
    g.addColorStop(1, alpha(tones[side], a));
    c.fillStyle = g;
    c.beginPath();
    path([...xs.map((x) => put(x, side ? 1 : -1)), ...[...xs].reverse().map((x) => put(x, border(x)))], true);
    c.fill();
  }
  // The edges of the ground, from the front to the horizon, before anything stands on it.
  if (ground > 0.01) { c.strokeStyle = ink.mute; c.lineWidth = 1; c.globalAlpha = 0.3 * ground * (1 - e); c.beginPath(); for (const side of [-1, 1]) path([put(u + 1.2, side), put(u - 40, side)]); path([put(u - 40, -1.6), put(u - 40, 1.6)]); path([put(u, -1), put(u, 1)]); c.stroke(); c.globalAlpha = 1; }
  // The points still to be won, on both sides of the middle. Ahead of the front they go on: that much is known before the race.
  const open = s.open;
  const limit = (x: number) => (open ? between(open, x) / scale : 9) * REACH;
  if (open && ground > 0.01) for (const side of [-1, 1]) {
    const end = Math.min(n, u + (e > 0 ? n : 1.4));
    const l = Array.from({ length: 97 }, (_, i) => first + ((end - first) * i) / 96).filter((x) => limit(x) <= 1);
    if (l.length < 2) continue;
    c.strokeStyle = ink.gold;
    c.lineWidth = 1.6;
    c.globalAlpha = (ink.paper ? 0.9 : 0.75) * ground;
    c.beginPath(); path(l.map((x) => put(x, side * limit(x)))); c.stroke();
    c.globalAlpha = 1;
  }
  // The middle: level on points.
  if (ground > 0.01) { c.setLineDash([3, 7]); c.strokeStyle = ink.mute; c.lineWidth = 1; c.globalAlpha = 0.4 * ground; c.beginPath(); path([put(first, 0), put(Math.min(n, u + 1.4 * (1 - e)), 0)]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }

  // The rows: a line across for every race, and in its corners what each side brought home, a win in white.
  const from = Math.max(1, Math.floor(first) + 1);
  const upTo = Math.min(n, Math.ceil(u));
  const tall = Math.abs(put(2, 0)[1] - put(1, 0)[1]);
  for (let i = from; i <= upTo; i++) {
    const part = clamp(u - (i - 1));
    const show = lit(i) * again(i - 1);
    if (show < 0.02) continue;
    const row = Math.min(i, u);
    const [l, m, r] = [put(row, -1), put(row, border(row)), put(row, 1)];
    c.lineWidth = Math.max(0.6, 1.2 * m[2]);
    for (const side of [0, 1] as const) {
      c.strokeStyle = tones[side];
      c.globalAlpha = clamp(0.3 * show * share(side));
      c.beginPath(); path(side ? [m, r] : [l, m]); c.stroke();
      const points = s.got[i - 1][side] * (i <= at.done ? 1 : landed(part));
      if (points <= 0) continue;
      const place = run.steps[i - 1].place[side];
      const long = CORNER * (points / s.best);
      const [a, b] = [put(row - 0.14, side ? 1 : -1), put(row - 0.14, side ? 1 - long : -1 + long)];
      const [d, f] = [put(Math.max(0, row - 0.8), side ? 1 - long : -1 + long), put(Math.max(0, row - 0.8), side ? 1 : -1)];
      const won = place === 1 && run.kind !== "season";
      c.globalAlpha = clamp((won ? 0.95 : place != null && place <= 3 ? 0.72 : 0.42) * show * (0.45 + 0.55 * share(side)));
      c.fillStyle = won ? (ink.paper ? ink.fg : mixHex(tones[side])) : tones[side];
      c.beginPath(); path([a, b, d, f], true); c.fill();
    }
    c.globalAlpha = 1;
  }

  // The border, in the colour of whoever leads.
  if (ground > 0.01 && u > 0.02) {
    const pieces: { side: 0 | 1; l: [number, number, number][] }[] = [];
    for (const x of xs) { const g = gapAt(x); const last = pieces.at(-1); const side: 0 | 1 = Math.abs(g) < 0.05 ? (last?.side ?? ahead) : g > 0 ? 0 : 1; const q = put(x, border(x)); if (!last || last.side !== side) pieces.push({ side, l: last ? [last.l.at(-1)!, q] : [q] }); else last.l.push(q); }
    const calm = ground * (0.75 + 0.25 * clamp(1 - taken));
    const g = (tone: string) => { const x = c.createLinearGradient(0, y0, 0, y1 + 1); x.addColorStop(0, alpha(tone, mix(0.12, 1, e))); x.addColorStop(0.5, alpha(tone, mix(0.7, 1, e))); x.addColorStop(1, tone); return x; };
    for (const { side, l } of pieces) tube(p, () => path(l), g(tones[side]), mix(3.4, 2.4, e), 0.9, ink.paper ? tones[side] : g("#ffffff"), calm);
    const [x, y] = put(u, border(u));
    halo(p, x, y, bh * 0.1, tones[ahead], 0.34 * calm * (1 - 0.6 * e));
    if (!ink.paper) { c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x, y, 3.4, 0, Math.PI * 2); c.fill(); }
    // The moment the border crosses a gold line stays marked.
    if (run.decided != null && open && u > run.decided + 0.9) {
      const q = put(run.decided + 1, border(run.decided + 1));
      c.strokeStyle = ink.gold; c.lineWidth = 1.8; c.globalAlpha = lit(run.decided + 1);
      c.beginPath(); c.arc(q[0], q[1], mix(16 * q[2], 9, e), 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
    }
  }

  // The circuit of the round, driven once while it is run.
  const [gx, gy, gr] = [bx + bw / 2, by + bh * (narrow ? 0.3 : 0.165), Math.min(bh * (narrow ? 0.075 : 0.145), bw * 0.12)];
  const race = Math.min(n - 1, at.done);
  const part = at.done >= n ? 1 : at.part;
  const gate = (1 - e) * ground;
  if (gate > 0.01) {
    const own = s.gates[race];
    const won = run.steps[race].won;
    const tone = won >= 0 ? tones[won as 0 | 1] : ink.mute;
    const show = gate * (at.done >= n ? 1 : smooth(part * 9));
    const spot = (i: number): [number, number] => { const [x, y] = own[((i % GATE) + GATE) % GATE]; return [gx + x * gr, gy - y * gr]; };
    c.lineJoin = "round"; c.strokeStyle = ink.mute; c.lineWidth = 1.2; c.globalAlpha = 0.45 * show;
    c.beginPath(); for (let i = 0; i <= GATE; i++) { const q = spot(i); if (i) c.lineTo(...q); else c.moveTo(...q); } c.stroke(); c.globalAlpha = 1;
    const way = clamp(part / 0.72);
    const known = smooth((part - 0.72) / 0.14);
    const drive = () => { const k = way * GATE; for (let i = 0; i <= Math.floor(k); i++) { const q = spot(i); if (i) c.lineTo(...q); else c.moveTo(...q); } };
    if (way > 0) tube(p, drive, known > 0.5 ? tone : ink.fg, 2.2, 0.35 + 0.4 * known, "#ffffff", show * 0.9);
    if (way < 1) { const q = spot(Math.floor(way * GATE)); halo(p, q[0], q[1], 13, "#ffffff", 0.6 * show); }
    // Its points come down to the row they belong to.
    if (run.kind !== "season" && at.done < n) for (const side of [0, 1] as const) for (let i = 0; i < s.got[race][side]; i++) {
      const f = (part - sparkFrom(i, side)) / SPARK;
      if (f <= 0 || f >= 1) continue;
      const m = smooth(f);
      const [tx, ty] = put(u, (side ? 1 : -1) * (1 - CORNER * 0.5 * ((i % 7) / 7)));
      const [x, y] = [mix(gx, tx, m), mix(gy + gr, ty, m * m)];
      c.fillStyle = ink.paper ? tones[side] : mixHex(tones[side]); c.globalAlpha = show * Math.min(1, f * 6, (1 - f) * 5);
      c.beginPath(); c.arc(x, y, 1.9, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  }

  const em = (x: string) => { c.save(); c.font = `850 100px ${ink.sans}`; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded"; const { width } = c.measureText(x); c.restore(); return Math.max(1, width) / 100; };
  const [names, wide] = [run.short.map(surname), run.short.map((x) => em(surname(x)))];
  const widest = Math.max(...wide);

  // Before the first race: the two names, a cut between them, and the lamps on it.
  if (card > 0.01) {
    const [mx, lean, my] = [bx + bw / 2, bh * 0.11, by + bh * 0.5];
    const open_ = out(come / 0.4);
    for (const side of [0, 1] as const) {
      const edge = side ? w : 0;
      const g = c.createLinearGradient(mx, 0, edge, 0);
      g.addColorStop(0, alpha(tones[side], (ink.paper ? 0.34 : 0.2) * card * open_)); g.addColorStop(1, alpha(tones[side], 0.02));
      c.fillStyle = g; c.beginPath(); c.moveTo(mx + lean * (my / (bh * 0.5)), 0); c.lineTo(mx - lean * ((h - my) / (bh * 0.5)), h); c.lineTo(edge, h); c.lineTo(edge, 0); c.closePath(); c.fill();
    }
    const cut = out(come / 0.3);
    const [cy0, cy1] = [my - cut * bh * 0.52, my + cut * bh * 0.2];
    tube(p, () => { c.moveTo(mx + lean * ((my - cy0) / (bh * 0.5)), cy0); c.lineTo(mx - lean * ((cy1 - my) / (bh * 0.5)), cy1); }, ink.paper ? ink.fg : "#ffffff", 2, 0.5, "#ffffff", card);
    LAMPS.forEach((from_, i) => {
      const on = come >= from_ && since < 0;
      const y = my + bh * (0.25 + 0.052 * i);
      const x = mx - lean * ((y - my) / (bh * 0.5));
      if (on) halo(p, x, y, bh * 0.045, "#ff2a1e", 0.6 * card);
      c.fillStyle = on ? "#ff2a1e" : ink.mute; c.globalAlpha = (on ? 1 : 0.4) * card; c.beginPath(); c.arc(x, y, bh * 0.016, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    });
  }

  return () => {
    const points = counted(at).points;
    const gap = counted(at).gap;
    const pad = narrow ? 14 : bw * 0.03;
    const size = Math.min(bh * 0.105, (bw * (narrow ? 0.4 : 0.31)) / widest, 92);
    const figure = narrow ? size * 1.3 : size * 1.42;
    const line = narrow ? 11 : clamp(bh * 0.017, 12, 18);
    const large = Math.min(bh * 0.26, (bw * (narrow ? 0.4 : 0.42)) / widest, 230);
    const f = smooth(ground * 1.6 - 0.6);
    const wins = [0, 1].map((k) => run.steps.slice(0, at.done).filter((x) => x.won === k).length);
    const podiums = [0, 1].map((k) => run.steps.slice(0, at.done).filter((x) => x.place[k] != null && x.place[k]! <= 3).length);
    for (const side of [0, 1] as const) {
      const [sx, align] = side ? [bx + bw - pad, "right" as const] : [bx + pad, "left" as const];
      const slide = (side ? 1 : -1) * bw * 0.1 * (1 - out((come - 0.06 - side * 0.08) / 0.4));
      const z = mix(size, large, card);
      const hub = bx + bw / 2 + (side ? 1 : -1) * (bw * 0.045 + large * wide[side] * (side ? 1 : 1));
      const x = mix(sx, side ? hub : hub, card) + slide * card;
      const y = mix(by + size * 0.55, by + bh * (side ? 0.6 : 0.42), card);
      const calm = mix(1, side === ahead ? 1 : 0.5, over);
      word(p, names[side], x, y, { size: z, face: "sans", weight: 850, color: ink.fg, align, a: calm * out((come - side * 0.08) / 0.25) });
      if (f <= 0.01) continue;
      word(p, points[side], sx, by + size * 1.1 + figure * 0.56, { size: figure, face: "sans", weight: 850, color: tones[side], align, a: f * calm });
      const says = crowned > 0 && side === ahead ? (run.kind === "team" ? "Champions" : "Champion") : side === ahead && taken < 1 && u < n ? "takes the lead" : run.kind === "season" ? (run.steps[race].say?.[side] ?? "") : narrow ? `${wins[side]} ${wins[side] === 1 ? "win" : "wins"}` : `${wins[side]} ${wins[side] === 1 ? "win" : "wins"}, ${podiums[side]} ${podiums[side] === 1 ? "podium" : "podiums"}`;
      const gold = says.startsWith("Champion");
      word(p, says, sx, by + size * 1.2 + figure * 1.12 + line * 0.6, { size: gold ? line * 1.7 : line, face: gold ? "sans" : "mono", weight: gold ? 850 : 500, color: gold ? ink.gold : says === "takes the lead" ? tones[side] : ink.mute, align, a: f });
      // What the race brought, beside its circuit.
      const got = s.got[race][side];
      const known = gate * smooth((part - 0.2) / 0.2);
      const place = run.steps[race].place[side];
      if (known > 0.01 && run.kind !== "season") {
        const gap_ = gr + (narrow ? 12 : 26);
        const tx = gx + (side ? gap_ : -gap_);
        word(p, place != null ? `P${place}` : run.steps[race].at[side] ? "Out" : "Absent", tx, gy - gr * 0.12, { size: narrow ? 15 : clamp(bh * 0.05, 20, 46), face: "sans", weight: 850, color: ink.fg, align: side ? "left" : "right", a: known });
        word(p, `+${got.toLocaleString("en-GB")}`, tx, gy + gr * 0.42, { size: narrow ? 11 : clamp(bh * 0.026, 14, 24), color: got ? tones[side] : ink.mute, weight: 700, align: side ? "left" : "right", a: known });
      }
    }
    // The lead, beside the border at the front; at the end above the whole season.
    if (f > 0.01 && u > 0.2) {
      const px = Math.min(bh * 0.17, bw * (narrow ? 0.15 : 0.11), 150);
      const y = put(u, 0)[1];
      // Beside the border over its whole height, so that the line never runs through the figure.
      const beside = xs.map((q) => put(q, border(q))).filter((q) => q[1] > y - px * 1.3).map((q) => q[0]);
      const x = ahead ? Math.max(...beside) : Math.min(...beside);
      const level = gap === "level";
      const lx = mix(x + (level || ahead ? 1 : -1) * px * 0.3, gx, e);
      const ly = mix(y - px * 0.75, by + bh * (narrow ? 0.26 : 0.17), e);
      const align = e > 0.5 || level ? (e > 0.5 ? "center" : "left") : ahead ? "left" : "right";
      word(p, gap, lx, ly, { size: level ? px * 0.6 : px, face: "sans", weight: 850, color: level ? ink.fg : tones[ahead], align, a: f * (e > 0 && e < 1 ? Math.abs(e - 0.5) * 2 : 1) });
      if (e > 0.5) word(p, level ? "Level on points" : "points ahead", gx, by + bh * (narrow ? 0.26 : 0.17) + px * 0.66, { size: line, color: ink.mute, align: "center", a: (e - 0.5) * 2 });
    }
    // Which race a row is, at the left edge; in the overview as many as there is room for.
    const every = e > 0.5 ? Math.max(1, Math.ceil((line * 1.05) / Math.max(1, tall))) : 1;
    if (f > 0.01) for (let i = from; i <= Math.min(upTo, at.done || 0); i++) {
      const [x, y, z] = put(i - 0.47, -1);
      if ((e <= 0.5 && z < 0.36) || (e > 0.5 && (i - 1) % every)) continue;
      const a = f * lit(i) * (e > 0 && e < 1 ? Math.abs(e - 0.5) * 2 : 1);
      // Rows thinner than a word have their names beside the ground.
      const beside = every > 1;
      word(p, s.codes[i - 1], beside ? x - 8 : x + 7, y, { align: beside ? "right" : "left", size: mix(clamp(16 * z, 10, 16), Math.min(line, tall * every * 0.8, 15), e), weight: 700, color: s.got[i - 1][0] > 0 && !beside ? (ink.paper ? "#ffffff" : "#0b0710") : ink.mute, a });
      if (narrow || beside || run.kind === "season") continue;
      const place = (k: 0 | 1) => { const q = run.steps[i - 1].place[k]; return q != null ? `P${q}` : ""; };
      for (const k of [0, 1] as const) {
        const long = CORNER * (s.got[i - 1][k] / s.best);
        const q = put(i - 0.47, k ? 1 - long : -1 + long);
        word(p, place(k), q[0] + (k ? -8 : 8) + (k ? 0 : s.got[i - 1][0] > 0 ? 0 : 34), q[1], { size: mix(clamp(15 * z, 10, 15), Math.min(line, tall * every * 0.8, 15), e), color: ink.fg, weight: run.steps[i - 1].won === k ? 700 : 500, align: k ? "right" : "left", a: a * (run.steps[i - 1].won === k ? 1 : 0.7) });
      }
    }
    // What the gold lines are, where the first of them comes into the ground.
    if (open && f > 0.01 && run.kind !== "season" && at.done < n && crowned <= 0) {
      const left = Math.round(between(open, at.done));
      const x = [u + 0.2, u, u - 1].find((q) => q >= 0 && limit(q) < 0.98);
      if (x != null) { const [qx, qy] = put(x, limit(x)); word(p, `${left} still to win`, qx - 8, qy - 14, { size: line, color: ink.gold, align: "right", a: f * 0.95 * (1 - e) }); }
    }
    // The race that decides it: the word itself, in gold across the ground.
    const o = crowned <= 0 ? 0 : u < n ? 1 - smooth((crowned - 1.1) / 0.6) : 1 - smooth(e * 2.4);
    if (o > 0.01) {
      const says = run.kind === "team" ? "CHAMPIONS" : "CHAMPION";
      const px = (bw * 0.86) / em(says);
      const [x, y] = [bx + bw / 2, by + bh * 0.62];
      const sweep = clamp(crowned / 0.9);
      const g = c.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, ink.gold); g.addColorStop(clamp(sweep - 0.12), ink.gold); g.addColorStop(sweep, ink.paper ? ink.gold : "#ffffff"); g.addColorStop(clamp(sweep + 0.12), alpha(ink.gold, 0.4)); g.addColorStop(1, alpha(ink.gold, sweep >= 1 ? 1 : 0.15));
      c.save();
      c.font = `850 ${px}px ${ink.sans}`;
      if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
      c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
      c.globalAlpha = 0.55 * o; c.fillStyle = ink.paper ? "#ffffff" : "#050308"; c.fillText(says, x, y);
      c.globalAlpha = o; c.strokeStyle = g; c.lineWidth = clamp(px * 0.014, 1.4, 3); c.strokeText(says, x, y);
      c.restore();
    }
  };
}
/** A colour half way to white: what burns brighter than its surroundings. */
const mixHex = (hex: string) => `#${[1, 3, 5].map((i) => Math.round(mix(parseInt(hex.slice(i, i + 2), 16), 255, 0.72)).toString(16).padStart(2, "0")).join("")}`;
