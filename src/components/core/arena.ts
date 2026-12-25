import { textScale } from "@/lib/text-scale";
import { resolveSeriesColors } from "@/lib/color";
import { circuitOf, results } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { noise } from "@/lib/core/layout";
import { landed, leaders, runAt, type Run } from "@/lib/core/run";
import { outlineOf, RING } from "@/lib/tracks";
import { code } from "@/lib/core/screens/base";
import { SERIES_COLORS, seriesOnLight } from "../charts/palette";
import { alpha, bloom, clamp, eyeOf, grain, halo, mix, out, outline, plain, shine, smooth, tint, tube, word, type Ink, type Pen } from "../stage/light";
import { FAMILY_COLOR, SECOND_COLOR } from "./marks";
import { LAMPS, rayAt, SPARK, sparkFrom } from "./cues";
import { counted } from "./reel";

/**
 * The arena: two sides on their way through the same races. The distance between the two strands is the lead in points, the light
 * between them has the colour of whoever leads, and where they cross the lead changes hands. Upright lights are the points of a weekend.
 * Every round is a gate in the outline of its circuit: its line is drawn while the race is run, and keeps the colour of the side that won.
 * On the floor the rest of the championship falls behind, as far away as it is short of points. The two gold lines are the points still to
 * be won: once the lead stands outside of them, nobody can catch up. The streaks around them are the results of everyone else, as high as the
 * place at the flag. At the end every round is a ray around the leader, as long as its points, with the circuit at its tip where it was won.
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

/** What stays the same while a run passes: heights, who leads, how much room the lead needs around each step. */
type Shape = { gap: number[]; lead: (0 | 1)[]; room: number[]; most: number; best: number; won: [number, number][]; codes: string[];
  /** The outline of every round, 96 places in a square of 2, upright. */ gates: [number, number][][];
  /** Everyone else of the season: points behind the leader after each step, and the colour of their car. */ field: { lost: number[]; color: string | null }[]; /** Most points anybody was behind by then. */ far: number[];
  /** What everyone else brought home in each round: place, colour of the car, and where to the side it passes. */ others: { high: number; color: string | null; z: number; x: number }[][] };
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
/** The rest of the table while the two fight: only within one season, where everyone runs for the same title. */
function fieldOf(core: Core, run: Run): Shape["field"] {
  if (run.kind === "season") return [];
  const key = run.kind === "team" ? ("teamId" as const) : ("driverId" as const);
  const at = new Map(run.steps.map((x, i) => [x.race, i]));
  const list = results(core).filter((r) => at.has(r.raceId));
  if (new Set(list.map((r) => r.seasonId)).size !== 1) return [];
  const all = [...Map.groupBy(list, (r) => r[key])].map(([id, own]) => {
    const got = run.steps.map(() => 0);
    for (const r of own) got[at.get(r.raceId)!] += r.points;
    let sum = 0;
    return { id, sums: got.map((x) => (sum += x)), color: core.nodes[own.at(-1)!.teamId].c ?? null };
  });
  const top = run.steps.map((_, i) => Math.max(...all.map((x) => x.sums[i])));
  return all.filter((x) => !run.sides.includes(x.id)).map((x) => ({ lost: [0, ...x.sums.map((y, i) => top[i] - y)], color: x.color }));
}
const shapes = new WeakMap<Run, Shape>();
function shapeOf(core: Core, run: Run): Shape {
  const known = shapes.get(run);
  if (known) return known;
  const n = run.steps.length;
  const gap = [0, ...run.steps.map(({ points: [a, b] }) => a - b)];
  const lead: (0 | 1)[] = [0, ...leaders(run)];
  // Wide enough for the lead of the last races and the next one, and changing gently.
  const near = gap.map((_, i) => Math.max(12, ...gap.slice(Math.max(0, i - 6), i + 2).map(Math.abs)));
  const room = near.map((_, i) => { const l = near.slice(Math.max(0, i - 2), i + 3); return l.reduce((a, b) => a + b, 0) / l.length; });
  let before: [number, number] = [0, 0];
  const got = run.steps.map(({ points }) => { const x = [points[0] - before[0], points[1] - before[1]] as [number, number]; before = points; return x; });
  const field = fieldOf(core, run);
  const others: Shape["others"] = run.steps.map(() => []);
  if (run.kind !== "season") {
    const round = new Map(run.steps.map((x, i) => [x.race, i]));
    results(core).forEach((r, j) => {
      const i = r.session === "race" && r.finishPosition != null && !run.sides.includes(run.kind === "team" ? r.teamId : r.driverId) ? round.get(r.raceId) : undefined;
      if (i != null) others[i].push({ high: 1 - Math.min(1, (r.finishPosition! - 1) / 21), color: core.nodes[r.teamId]?.c ?? null, z: (noise(j * 2) < 0.7 ? -1 : 1) * (2.4 + 3.4 * noise(j * 2 + 1)), x: noise(j * 5 + 2) - 0.5 });
    });
  }
  const shape: Shape = {
    gap, lead, room, most: Math.max(12, ...gap.map(Math.abs)), best: Math.max(1, ...got.flat()),
    won: got, codes: run.steps.slice(0, n).map((x) => (run.kind === "season" ? x.label.replace("Round ", "R") : (code(core, x.race) ?? ""))),
    gates: run.steps.map((x) => gateOf(outlineOf(core.nodes[circuitOf(core, x.race)]?.n ?? "")?.path ?? RING)), field, others, far: gap.map((_, i) => Math.max(12, ...field.map((x) => x.lost[i]))),
  };
  shapes.set(run, shape);
  return shape;
}
const between = (l: readonly number[], u: number) => { const i = Math.min(l.length - 1, Math.floor(u)); return mix(l[i], l[Math.min(l.length - 1, i + 1)], u - i); };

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
  const { words, air } = paintArena(p, b);
  if (!ink.paper) bloom(el, c, 0.6);
  // The light of the room comes last: the soft picture would spread it over everything and turn the dark grey.
  shine(p);
  air();
  plain(p);
  if (!ink.paper) grain(c);
  words();
  plain(p);
}

function paintArena(p: Pen, { core, run, tones, u, back, rounds, box, since = 99, before = 1 }: Bout): { words: () => void; air: () => void } {
  const { c, ink, look, t, narrow } = p;
  const s = shapeOf(core, run);
  const n = run.steps.length;
  const at = runAt(run, u);
  const [bx, by, bw, bh] = box;
  const e = smooth(back);
  /** The way in, 0 to 1: the camera comes down from far above to the start. */
  const come = clamp(1 + since / before);
  const v = Math.max(e, 0.62 * (1 - out(come)));
  const long = Math.max(n, rounds);

  // The words stand at the far side of the room; everything left of them belongs to the picture.
  const em = (x: string) => { c.save(); c.font = `850 100px ${ink.sans}`; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded"; const { width } = c.measureText(x); c.restore(); return Math.max(1, width) / 100; };
  const widest = Math.max(...run.short.map((x) => em(surname(x))));
  /** As wide as the longest lead of the run, so that the figure does not change its size with its digits. */
  const longest = em(`+${Math.round(s.most)}`);
  const [bigW, midW] = [Math.min(bh * 0.115, (bw * 0.34) / widest, 104), Math.min(bh * 0.36, (bw * 0.33) / longest, 270)];
  const edge = bx + bw - Math.max(bigW * widest, midW * longest) - 28;

  /** Rounds since the lead last changed hands, and since somebody of the two last won: both are felt in the camera for a moment. */
  const taken = (() => { for (let i = at.done; i > 1; i--) if (s.lead[i] !== s.lead[i - 1]) return u - i; return 99; })();
  const won_ = at.done > 0 && u < n && run.steps[at.done - 1].won >= 0 ? u - at.done : 99;
  const hit = (1 - e) * clamp(1 - taken / 0.7) ** 2;
  const jolt = bh * (0.011 * hit + 0.004 * (1 - e) * clamp(1 - won_ / 0.4) ** 2);
  const shake = [Math.sin(t * 71) * jolt, Math.cos(t * 59) * jolt];
  /** The hub of the wheel that stands at the end. */
  const hub = narrow ? 13 : clamp(bh * 0.044, 20, 42);
  // The camera: beside the heads while they run, far enough back for all of it at the end.
  const near = narrow ? 5 : 7.5;
  // At the end all rounds that were run fill the picture; those still to come go on behind the words.
  const whole = narrow ? long : Math.max(8, n);
  const span = mix(near * 0.86, Math.max(6, Math.min(whole, e > 0 ? whole : 24)), v);
  const zoom = (bw * mix(narrow ? 0.8 : 0.66, narrow ? 0.47 : clamp((edge - 110 - bx) / bw / 1.02, 0.4, 0.62), e)) / span * (1 + 0.05 * hit);
  const tall = bh * mix(0.5, 0.56, e);
  const sy = tall / zoom / mix(between(s.room, u), s.most, v);
  const deep = 0.55;
  const middle = mix(u - near * 0.34, whole / 2, v);
  const eye = eyeOf({
    yaw: mix(narrow ? 0.78 : 0.86, 0.22, e) - 0.55 * (1 - out(come)) + look[0] * 0.05 + Math.sin(t * 0.31) * 0.012,
    pitch: mix(0.2, 0.12, e) + 0.42 * (1 - out(come)) - look[1] * 0.03, far: mix(near * 1.75, whole * 2.4, v), zoom,
    x: 0, y: by + bh * (narrow ? 0.5 : 0.47),
  });
  // Wherever the camera is, the nearer of the two heads stands at the same place, and the words beside it.
  const front = (narrow ? bx + bw * mix(0.42, 0.5, e) : edge - mix(run.kind === "season" ? 64 : clamp(bw * 0.1, 80, 170), hub * 3.3 + 48, e)) - Math.max(eye(u - middle, 0, deep)[0], eye(u - middle, 0, -deep)[0]);
  const see = (x: number, y: number, z: number): [number, number, number] => { const q = eye(x, y, z); return [q[0] + front + shake[0], q[1] + shake[1], q[2]]; };
  /** A place: steps, points away from the middle, side to side. */
  const put = (x: number, y: number, z: number) => see(x - middle, y * sy, z * deep);
  /** The lead of the first side at any moment, moving with the flag. */
  const gapAt = (x: number) => { const i = Math.min(n, Math.floor(x)); return i >= n ? s.gap[n] : mix(s.gap[i], s.gap[i + 1], landed(x - i)); };
  const strand = (side: 0 | 1, x: number) => put(x, (side ? -1 : 1) * gapAt(x) * 0.5, side ? -1 : 1);
  /** The past sinks into the dark behind the heads, unless all of it is shown. */
  const lit = (x: number) => mix(clamp(1 - (u - x) / (near * 1.35)) ** 1.2, 1, e);

  /** Rounds since the title was decided; the last quarter of that round already counts, so that the word stands when the points do. */
  const crowned = run.decided != null && run.kind !== "season" ? u - run.decided - 0.75 : -1;
  /** The moment the title is won: the word itself, as large as the room, in gold behind the two. */
  const climax = () => {
    const o = crowned <= 0 ? 0 : u < n ? 1 - smooth((crowned - 1.15) / 0.7) : 1 - smooth(e * 2.2);
    if (o <= 0.01) return;
    const come = out(clamp(crowned / 0.35));
    const says = run.kind === "team" ? "CHAMPIONS" : "CHAMPION";
    const room = (narrow ? bw : edge - bx) * 0.94;
    const px = (room / em(says)) * mix(1.22, 1, come);
    const [x, y] = [bx + (narrow ? bw : edge - bx) / 2, by + bh * 0.5];
    halo(p, x, y, room * 0.7, ink.gold, 0.1 * o * come);
    c.save();
    c.font = `850 ${px}px ${ink.sans}`;
    if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    // The light runs once through the word, from the first letter to the last.
    const sweep = clamp(crowned / 1.1);
    const g = c.createLinearGradient(x - room / 2, 0, x + room / 2, 0);
    g.addColorStop(0, alpha(ink.gold, 0.75)); g.addColorStop(clamp(sweep - 0.16), alpha(ink.gold, 0.8)); g.addColorStop(sweep, ink.paper ? ink.gold : "#ffffff"); g.addColorStop(clamp(sweep + 0.16), alpha(ink.gold, 0.8)); g.addColorStop(1, alpha(ink.gold, 0.75));
    c.globalAlpha = 0.16 * o * come; c.fillStyle = g; c.fillText(says, x, y);
    c.globalAlpha = o * come; c.strokeStyle = g; c.lineWidth = clamp(px * 0.012, 1.2, 2.6); c.strokeText(says, x, y);
    c.restore();
  };

  shine(p);
  // The room has the light of whoever leads, the stronger the larger the lead is for this fight.
  const air = () => { const now = between(s.gap, u); const side = now >= 0 ? 0 : 1; halo(p, bx + bw * (narrow ? 0.42 : 0.5), by + bh * 0.44, Math.max(bw, bh) * 0.6, tones[side], 0.05 + 0.1 * Math.min(1, Math.abs(now) / s.most)); };
  climax();
  const FLOOR = -(bh * mix(0.4, 0.34, e)) / zoom;
  const onFloor = (x: number, z: number) => see(x - middle, FLOOR, z);
  const path = (l: readonly (readonly [number, number, number])[]) => { c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };
  const sees = (x: number) => clamp(1 - Math.abs(x - u) / (near * mix(1.15, 9, e)));
  // The floor: a line across for every round, and along it everyone else, as far back as they are short of points.
  const [f0, f1] = [Math.max(0, Math.floor(u - near * mix(1.2, 99, e))), Math.min(long, Math.ceil(u + near * mix(1.2, 99, e)))];
  c.lineWidth = 1;
  for (let i = f0; i <= f1; i++) {
    c.strokeStyle = i > 0 && i <= at.done && run.steps[i - 1].won >= 0 ? tones[run.steps[i - 1].won as 0 | 1] : ink.mute;
    c.globalAlpha = sees(i) * (ink.paper ? 0.3 : 0.26);
    path([onFloor(i, 1.6), onFloor(i, s.field.length ? -6.6 : -2.4)]);
    c.stroke();
  }
  if (s.field.length) {
    const furthest = between(s.far, u);
    const depth = (l: number[], x: number) => { const i = Math.min(n, Math.floor(x)); return -1.3 - 5.2 * ((i >= n ? l[n] : mix(l[i], l[i + 1], landed(x - i))) / furthest); };
    const ways = Array.from({ length: Math.max(0, Math.ceil(u) - f0) + 1 }, (_, i) => Math.min(u, f0 + i));
    for (const { lost, color } of s.field) {
      const tone = tint(color, ink);
      const line = ways.map((x) => onFloor(x, depth(lost, x)));
      c.strokeStyle = tone;
      c.lineWidth = 1.2;
      c.globalAlpha = ink.paper ? 0.5 : mix(0.42, 0.34, e);
      path(line);
      c.stroke();
      const [x, y, z] = line.at(-1)!;
      c.globalAlpha = 0.9;
      c.fillStyle = tone;
      c.beginPath(); c.arc(x, y, 1.9 * z, 0, Math.PI * 2); c.fill();
    }
  }
  // The results of everyone else fly by on both sides, as high as their place.
  const [o0, o1] = [Math.max(1, Math.floor(u - near * 1.1)), Math.min(n, Math.ceil(u + near * 0.9))];
  const lift = (bh * mix(0.62, 0.5, e)) / zoom;
  c.lineCap = "round";
  if (e < 0.98) for (let i = o0; i <= o1; i++) for (const { high, color, z, x } of s.others[i - 1]) {
    const o = (1 - e) * sees(i + x) * out(clamp(come * 1.5 - 0.3)) * (i + x > u ? 0.55 : 1);
    if (o < 0.03) continue;
    const y = FLOOR * 0.8 + high * lift;
    const [q, r] = [see(i + x - middle, y, z), see(i + x + 0.34 - middle, y, z)];
    if (r[2] <= 0 || q[2] > 3.4 || q[2] <= 0) continue;
    c.globalAlpha = o * (ink.paper ? 0.42 : 0.5) * clamp(1.6 - q[2] * 0.4);
    c.strokeStyle = tint(color, ink);
    c.lineWidth = clamp(1.3 * q[2], 0.6, 3);
    path([q, r]);
    c.stroke();
  }
  // The gates: one for every round, in the outline of its circuit. The one that is being run is drawn by the light that goes round it.
  const size = (bh * (narrow ? 0.3 : 0.4)) / zoom;
  const gate = (i: number) => { const l = s.gates[i - 1].map(([z, y]) => see(i - middle, y * size, z * size)); l.push(l[0]); return l; };
  if (e < 0.98 && run.kind !== "season") for (let i = Math.min(n, Math.ceil(u + near * 0.62)); i >= Math.max(1, Math.floor(u - 1)); i--) {
    const ahead = i - u;
    // On the way in they come up one behind the other.
    const o = (1 - e) * out(clamp(come * 2.2 - ahead * 0.16)) * (ahead > 0 ? clamp(1 - ahead / (near * 0.62)) ** 1.3 : clamp(1 + ahead / 1.5) ** 1.4);
    if (o < 0.02) continue;
    const l = gate(i);
    const { won } = run.steps[i - 1];
    const tone = won >= 0 ? tones[won as 0 | 1] : ink.fg;
    if (ahead <= 0) { tube(p, () => l.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))), won >= 0 ? tone : ink.mute, won >= 0 ? 2.2 : 1.1, won >= 0 ? 0.95 : 0.25, "#ffffff", o); continue; }
    c.globalAlpha = o * (ink.paper ? 0.5 : 0.32);
    c.strokeStyle = ink.mute;
    c.lineWidth = 1.1;
    path(l);
    c.stroke();
    if (ahead >= 1 || at.part <= 0) continue;
    const way = clamp(at.part / 0.92) * GATE;
    const done = l.slice(0, Math.floor(way) + 1);
    const [q, r] = [l[Math.min(GATE, Math.floor(way))], l[Math.min(GATE, Math.floor(way) + 1)]];
    const head = [mix(q[0], r[0], way % 1), mix(q[1], r[1], way % 1), 1] as const;
    const run_ = [...done, head];
    tube(p, () => run_.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))), ink.accent, 1.8, 0.8, "#ffffff", o);
    halo(p, head[0], head[1], 22, ink.paper ? ink.accent : "#ffffff", o);
  }
  // What can still be won. While the lead stays between the two lines, the other side can still catch up.
  const { open } = run;
  if (open) {
    const door = (sign: 1 | -1) => { const l: [number, number, number][] = []; for (let i = Math.max(1, f0); i <= Math.min(n, f1); i++) { const q = put(i, (sign * open[i - 1]) / 2, 0); if (Math.abs(q[1] - (by + bh / 2)) < p.h * 1.5) l.push(q); } return l; };
    for (const sign of [1, -1] as const) { const l = door(sign); if (l.length > 1) tube(p, () => l.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))), ink.gold, 1.2, 0.45, "#ffffff", mix(0.5, 0.85, e)); }
  }
  // The level line, and the rounds that are still to come.
  const far = Math.min(long, Math.ceil(u + near * mix(0.6, 9, e)));
  const first = Math.max(0, Math.floor(u - near * mix(1.5, 99, e)));
  const rail = (x0: number, x1: number, o: number) => { const [q, r] = [put(x0, 0, 0), put(x1, 0, 0)]; c.globalAlpha = o; c.strokeStyle = ink.line; c.lineWidth = 1; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(r[0], r[1]); c.stroke(); };
  rail(first, far, ink.paper ? 0.5 : 0.8);
  for (let i = Math.floor(u) + 1; i <= far; i++) { const [q, r] = [put(i, 0, -1), put(i, 0, 1)]; c.globalAlpha = 0.7 * clamp(1 - (i - u) / (near * mix(0.7, 9, e))); c.strokeStyle = ink.mute; c.lineWidth = 1; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(r[0], r[1]); c.stroke(); }

  // The light between the two: threads from one strand to the other, in the colour of whoever leads.
  const fine = n > 60 ? 6 : 12;
  const xs: number[] = [];
  for (let i = first; i < u; i++) for (let q = 0; q < fine; q++) { const x = i + q / fine; if (x < u) xs.push(x); }
  xs.push(u);
  const ends = xs.map((x) => [strand(0, x), strand(1, x)] as const);
  const colorAt = (x: number) => tones[gapAt(x) > 0 ? 0 : gapAt(x) < 0 ? 1 : s.lead[Math.min(n, Math.floor(x))]];
  for (let i = 1; i < xs.length; i++) {
    const o = lit(xs[i]);
    if (o < 0.02) continue;
    const [q, r] = [ends[i - 1], ends[i]];
    c.globalAlpha = o * (ink.paper ? 0.16 : 0.13);
    c.fillStyle = colorAt((xs[i - 1] + xs[i]) / 2);
    c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.lineTo(r[0][0], r[0][1]); c.lineTo(r[1][0], r[1][1]); c.lineTo(q[1][0], q[1][1]); c.fill();
  }
  const threads = narrow ? 7 : 11;
  for (let j = 1; j < threads; j++) {
    const m = j / threads;
    c.lineWidth = 0.9;
    for (let i = 1; i < xs.length; ) {
      // One stroke for as long as nothing changes but the depth.
      const tone = colorAt(xs[i]);
      const o = lit(xs[i]);
      c.beginPath();
      const start = i - 1;
      c.moveTo(mix(ends[start][0][0], ends[start][1][0], m), mix(ends[start][0][1], ends[start][1][1], m));
      while (i < xs.length && colorAt(xs[i]) === tone && i - start <= fine) { c.lineTo(mix(ends[i][0][0], ends[i][1][0], m), mix(ends[i][0][1], ends[i][1][1], m)); i++; }
      if (i === start + 1) i++;
      if (o < 0.02) continue;
      c.strokeStyle = tone;
      c.globalAlpha = o * (ink.paper ? 0.5 : 0.34);
      c.stroke();
    }
  }

  // Every weekend: a rung between the two, and outward from each strand the points of that weekend, white-hot when it was won.
  for (let i = Math.max(1, first); i <= at.done; i++) {
    const o = lit(i);
    if (o < 0.02) continue;
    const [q, r] = [strand(0, i), strand(1, i)];
    const { won } = run.steps[i - 1];
    const fresh = clamp(1 - (u - i) / 0.9) * (1 - e);
    c.globalAlpha = o * 0.5;
    c.strokeStyle = tones[s.lead[i]];
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(r[0], r[1]); c.stroke();
    for (const side of [0, 1] as const) {
      const got = s.won[i - 1][side];
      const [x, y, z] = side ? r : q;
      const up = (s.lead[i] === side ? -1 : 1) * z;
      const size = bh * mix(0.2, 0.17, e) * (got / s.best);
      const hot = won === side;
      if (got > 0) tube(p, () => { c.moveTo(x, y); c.lineTo(x, y + up * size); }, tones[side], (hot ? 2.6 : 1.5) * z, hot ? 1 : 0.42, hot ? "#ffffff" : tones[side], o);
      if (hot) halo(p, x, y + up * size, 26 * z * (1 + fresh * 2.2), tones[side], o * (0.5 + 0.5 * fresh));
      if (hot && fresh > 0) {
        // The moment of a win: a light over the whole height, and a ring that runs out.
        const g = c.createLinearGradient(0, y - bh * 0.5, 0, y + bh * 0.5);
        g.addColorStop(0, alpha(tones[side], 0)); g.addColorStop(0.5, alpha(tones[side], 0.75 * fresh ** 2)); g.addColorStop(1, alpha(tones[side], 0));
        c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - 1.5, y - bh * 0.5, 3, bh);
        c.globalAlpha = fresh * 0.8; c.strokeStyle = tones[side]; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 8 + bh * 0.22 * out(1 - fresh), 0, Math.PI * 2); c.stroke();
      }
    }
    if (i - 1 === run.decided) tube(p, () => { const [m, l] = [put(i, s.most * 0.62, 0), put(i, -s.most * 0.62, 0)]; c.moveTo(m[0], m[1]); c.lineTo(l[0], l[1]); }, ink.gold, 1.4, 0.5 + 0.5 * fresh, "#ffffff", o);
  }

  // The strands themselves, thinner and dimmer the farther back.
  for (const side of [0, 1] as const)
    for (let i = fine; i < xs.length + fine; i += fine) {
      const l = ends.slice(i - fine, Math.min(ends.length, i + 1)).map((x) => x[side]);
      const o = lit(xs[Math.min(xs.length - 1, i)]);
      if (l.length < 2 || o < 0.02) continue;
      tube(p, () => l.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))), tones[side], mix(1.4, 3.6, o) * (narrow ? 0.8 : 1), 0.3 + 0.7 * o, "#ffffff", o);
    }
  // And once more in the floor, faintly.
  if (!ink.paper) for (const side of [0, 1] as const) {
    c.strokeStyle = tones[side];
    c.lineWidth = 2.2;
    for (let i = fine; i < xs.length + fine; i += fine) {
      const l = xs.slice(i - fine, Math.min(xs.length, i + 1)).map((x) => see(x - middle, 2 * FLOOR - (side ? -1 : 1) * gapAt(x) * 0.5 * sy, side ? -deep : deep));
      c.globalAlpha = 0.2 * lit(xs[Math.min(xs.length - 1, i)]);
      path(l);
      c.stroke();
    }
  }
  const heads = [strand(0, u), strand(1, u)] as const;
  // The points of the weekend: one spark for each, from the outline of the circuit to whoever takes it.
  if (at.done < n && run.kind !== "season" && at.part > 0.3) {
    const l = gate(at.done + 1);
    for (const side of [0, 1] as const) {
      const got = Math.round(s.won[at.done][side]);
      c.fillStyle = ink.paper ? tones[side] : "#ffffff";
      for (let i = 0; i < got; i++) {
        const way = clamp((at.part - sparkFrom(i, side)) / SPARK);
        if (way <= 0 || way >= 1) continue;
        const [x, y] = l[Math.floor(((i + 0.5) / got) * GATE)];
        const [hx_, hy] = heads[side];
        const k = way * way;
        const bend = Math.sin(way * Math.PI) * 26 * (noise(i + 40) - 0.5);
        c.globalAlpha = Math.sin(way * Math.PI) ** 0.5;
        c.beginPath(); c.arc(mix(x, hx_, k) + bend, mix(y, hy, k) - bend, 1.7, 0, Math.PI * 2); c.fill();
      }
    }
  }
  // A season that is over: one spark for every point of whoever won it.
  if (e > 0.3 && (run.over ?? run.kind === "season")) {
    const side = s.lead[n];
    const all = Math.min(900, Math.round(run.steps[n - 1].points[side]));
    const [x0, h0] = heads[side];
    for (let i = 0; i < all; i++) {
      const [q, r, v] = [noise(i * 3 + 1), noise(i * 3 + 2), noise(i * 3 + 3)];
      // Thrown up out of the wheel; it comes round again every few seconds.
      const age = ((t * (0.11 + 0.05 * v) + q) % 1);
      const a = -Math.PI / 2 + (r - 0.5) * 2.5;
      const go = bh * (0.2 + 0.42 * v) * out(age);
      c.globalAlpha = smooth((e - 0.3) * 1.5) * (1 - age) ** 1.5 * (0.35 + 0.65 * Math.abs(Math.sin(t * 3 + i)));
      c.fillStyle = i % 3 ? ink.gold : tones[side];
      const w = 1 + 1.4 * v;
      c.fillRect(x0 + Math.cos(a) * go * 1.25, h0 + Math.sin(a) * go + bh * 0.34 * age * age, w, w);
    }
  }
  // The end: every round as a ray around whoever is ahead, clockwise from the first, as long as its points and white when it was won.
  const first_ = s.lead[n];
  const wheel = smooth((e - 0.35) / 0.65);
  if (wheel > 0) for (let i = 0; i < n; i++) {
    const got = s.won[i][first_] / s.best;
    const come = out(clamp((back - rayAt(i, n)) / 0.1));
    if (got <= 0 || come <= 0) continue;
    const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2;
    const [x, y] = heads[first_];
    const long_ = hub + hub * 2.3 * got * come;
    const hot = run.steps[i].won === first_;
    tube(p, () => { c.moveTo(x + Math.cos(a) * hub, y + Math.sin(a) * hub); c.lineTo(x + Math.cos(a) * long_, y + Math.sin(a) * long_); }, run.decided != null && first_ === 0 && i === run.decided ? ink.gold : tones[first_], clamp((hub * 2.4) / n, 0.8, 2.4), hot ? 0.6 : 0.3, hot ? "#ffffff" : tones[first_], come);
    // The circuits that were won stand at the tips of their rays, while there is room for them.
    if (hot && n <= 30 && !narrow && run.kind !== "season") {
      const [r, m] = [clamp((hub * 11) / n, 4, 11), hub * 3.3 + 16];
      const [gx, gy] = [x + Math.cos(a) * m, y + Math.sin(a) * m];
      c.globalAlpha = come; c.strokeStyle = ink.fg; c.lineWidth = 1.2; c.lineJoin = "round";
      c.beginPath(); s.gates[i].forEach(([q, w], j) => (j ? c.lineTo(gx + q * r, gy - w * r) : c.moveTo(gx + q * r, gy - w * r))); c.closePath(); c.stroke();
    }
    if (come < 1) halo(p, x + Math.cos(a) * long_, y + Math.sin(a) * long_, hub * 1.4, tones[first_], 1 - come);
  }
  // Both lights arrive out of the dark and stand ready when the last lamp is on.
  const here = out(clamp(come * 1.7 - 0.25));
  heads.forEach(([x, y], side) => {
    if (come < 1) tube(p, () => { const q = strand(side as 0 | 1, 0); const far = see(-middle - 9 * (1 - here) - 0.6, 0, side ? -deep : deep); c.moveTo(q[0], q[1]); c.lineTo(mix(far[0], q[0], here), mix(far[1], q[1], here)); }, tones[side], 3, 1, "#ffffff", here * (1 - come * 0.5));
    if (since > 0 && since < 0.9 && u < n) halo(p, x, y, bh * 0.3 * (0.4 + since), tones[side], 0.9 * (1 - since / 0.9) ** 2);
    // The wheel at the end has a light of its own; the head steps back into it.
    const calm = side === first_ ? 1 - 0.7 * wheel : 1;
    halo(p, x, y, clamp(bw * 0.09, 40, 90), tones[side], 0.55 * here * calm);
    halo(p, x, y, narrow ? 12 : 18, ink.paper ? tones[side] : "#ffffff", 0.9 * here * calm);
  });

  // The words: names, points and the lead between them. Whoever takes the lead rises past the other.
  const order = (i: number) => (s.lead[Math.min(n, i)] ? -1 : 1);
  const s_ = at.done >= n ? order(n) : mix(order(at.done), order(at.done + 1), smooth((landed(at.part) - 0.35) / 0.3));
  const { points, lead, gap } = counted(at);
  const ledBy = lead > 0 ? 0 : lead < 0 ? 1 : null;
  const hx = Math.max(heads[0][0], heads[1][0]);
  const left = narrow ? Math.min(hx + 54, bx + bw * 0.62) : edge;
  const free = bx + bw - left - (narrow ? 14 : 24);
  const big = narrow ? Math.min(bh * 0.092, free / widest) : bigW;
  const text = lead || at.done ? gap : "vs";
  const mid = Math.min(narrow ? bh * 0.29 : midW, free / Math.max(em(text), longest));
  const y0 = by + bh * (narrow ? 0.5 : 0.47);
  const off = mid * 0.42 + big * 1.35;
  const champion = e > 0.4 && run.decided != null && run.over;
  const says = (side: 0 | 1) => {
    if (champion && side === 0) return "Champion";
    if (taken < 1.1 && e < 0.4 && s.lead[at.done] === side) return "takes the lead";
    if (run.kind === "season") return at.from?.say?.[side] ?? "";
    const own = run.steps.slice(0, at.done);
    const wins = own.filter((x) => x.won === side).length;
    const podiums = own.filter((x) => x.place[side] != null && x.place[side]! <= 3).length;
    return [`${wins} ${wins === 1 ? "win" : "wins"}`, run.kind === "driver" && !narrow && `${podiums} ${podiums === 1 ? "podium" : "podiums"}`].filter(Boolean).join(", ");
  };
  const block = ([0, 1] as const).map((side) => { const v = side ? -s_ : s_; return { side, v, y: y0 - v * off }; });
  for (const { side, y } of block) {
    // A fine line leads from the head to its name.
    const [x0, h0] = heads[side];
    c.globalAlpha = 0.55; c.strokeStyle = tones[side]; c.lineWidth = 1.25;
    c.beginPath(); c.moveTo(x0 + 8, h0); c.bezierCurveTo(mix(x0, left, 0.6), h0, mix(x0, left, 0.4), y, left - 12, y); c.stroke();
  }
  // The moment the lead changes hands: both lights flare up where they crossed.
  if (taken < 1 && e < 0.5) {
    const [q, r] = [strand(0, u - taken - 0.4), strand(1, u - taken - 0.4)];
    const k = (1 - taken) ** 2;
    const tone = tones[s.lead[at.done]];
    halo(p, (q[0] + r[0]) / 2, (q[1] + r[1]) / 2, bh * 0.34 * (0.6 + taken), tone, 0.8 * k);
    c.globalAlpha = k * 0.9; c.strokeStyle = tone; c.lineWidth = 2;
    c.beginPath(); c.ellipse((q[0] + r[0]) / 2, (q[1] + r[1]) / 2, bh * 0.5 * out(taken) * 0.5, bh * 0.5 * out(taken), 0, 0, Math.PI * 2); c.stroke();
  }
  // Five lamps come on one after the other; the race begins when they go out.
  if (since < 0.35 && u < n) {
    const [r, x0, y1] = [clamp(bh * 0.026, 9, 20), narrow ? bx + bw * 0.42 : bx + (left - bx) * 0.5, by + bh * (narrow ? 0.12 : 0.16)];
    LAMPS.forEach((from, i) => {
      const x = x0 + (i - 2) * r * 3.1;
      const lit = clamp((come - from) / 0.03) * (since > 0 ? 1 - since / 0.35 : 1);
      c.globalAlpha = 0.55 * clamp(come * 6) * (since > 0 ? 1 - since / 0.35 : 1);
      c.strokeStyle = ink.mute; c.lineWidth = 1.2;
      c.beginPath(); c.arc(x, y1, r, 0, Math.PI * 2); c.stroke();
      if (lit <= 0) return;
      c.globalAlpha = lit; c.fillStyle = "#ff2d2d";
      c.beginPath(); c.arc(x, y1, r * 0.86, 0, Math.PI * 2); c.fill();
      halo(p, x, y1, r * 3.4 * (1 + 0.5 * clamp(1 - (come - from) / 0.1)), "#ff2d2d", 0.7 * lit);
    });
  }
  /** The names come in from the side, the second a moment after the first. */
  const enter = (side: 0 | 1) => out(clamp(come * 5 - side * 0.7));
  /** Along each name the points of every round so far, white where it was won; a dot for a round to come. */
  const form = (side: 0 | 1, x: number, y: number, wide: number, way: 1 | -1, o: number) => {
    if (narrow || o <= 0.01 || long > 90) return;
    const each = wide / long;
    const high = big * 0.46;
    plain(p);
    for (let i = 0; i < long; i++) {
      const got = i < n ? s.won[i][side] : 0;
      const come = i < at.done ? 1 : i === at.done && i < n ? landed(at.part) : 0;
      const hot = i < n && run.steps[i].won === side;
      const tall_ = Math.max(1.5, high * (got / s.best) * come);
      c.globalAlpha = o * (come > 0 ? (hot ? 1 : 0.75) : 0.45);
      c.fillStyle = come > 0 ? (hot ? ink.fg : tones[side]) : ink.mute;
      c.fillRect(x + i * each, way < 0 ? y - tall_ : y, Math.max(1, each * 0.62), tall_);
    }
  };
  /** Before the first race both names stand across the room; then each goes to its place beside the lights. */
  const card = 1 - smooth((come - 0.5) / 0.42);
  return { air, words: () => {
    const fits = (i: number) => (n <= 26 || i % Math.ceil(n / 26) === 0);
    // Names of the rounds along the lower side.
    for (let i = Math.max(1, first); i <= at.done; i++) {
      const o = lit(i);
      const [x, y, z] = strand(s.lead[i] ? 0 : 1, i);
      const size = clamp(11 * z, 0, 13);
      if (e > 0.5 ? fits(i) && zoom * z > 15 : o > 0.25) word(p, s.codes[i - 1], x, y + bh * mix(0.2, 0.17, e) * (s.won[i - 1][s.lead[i] ? 0 : 1] / s.best) * z + 14, { size: Math.max(10, size), color: ink.mute, align: "center", a: e > 0.5 ? smooth((e - 0.5) * 2) : o * (1 - e * 2) });
    }
    if (run.decided != null && at.done > run.decided) { const [x, y] = put(run.decided + 1, s.most * 0.62, 0); word(p, "decided", x, e > 0.5 ? by + (narrow ? 2 : 12) : Math.max(by + 12, y - 10), { size: 12, color: ink.gold, align: "center", a: lit(run.decided + 1) }); }
    if (open && at.done > 0 && (run.decided == null || at.done <= run.decided) && !narrow) {
      const l = open[at.done - 1];
      word(p, `${l.toLocaleString("en-GB")} points still to win`, left + 3, y0 + mid * 0.5 + 2, { size: clamp(bh * 0.0165, 13, 19), color: ink.gold, a: (1 - e) * Math.abs(s_) });
    }
    if (e < 0.5 && at.done < n && run.kind !== "season") { const l = gate(at.done + 1); const low = l.reduce((a, b) => (b[1] > a[1] ? b : a)); word(p, s.codes[at.done], low[0], low[1] + 16, { size: 13, color: ink.fg, align: "center", a: (1 - e * 2) * clamp(at.part * 6) }); }
    const still = Math.abs(s_);
    word(p, text, mix(left, bx + bw / 2 - (em(text) * bh * 0.09) / 2, card), mix(y0, by + bh * 0.52, card), { size: mix(mid, bh * 0.09, card), face: "sans", weight: 850, color: ledBy == null ? ink.fg : tones[ledBy], a: still ** 2 * clamp(come * 5 - 0.7) });
    for (const { side, v, y } of [...block].sort((x, q) => x.v - q.v)) {
      const above = v > 0;
      // Name outside, points next to the lead.
      const o = (above ? 1 : still ** 2) * enter(side);
      const f = above ? -1 : 1;
      const own = em(surname(run.short[side]));
      const large = Math.min((bw * 0.8) / own, bh * 0.2);
      // One comes in from each side.
      const x_ = (side ? bx + bw * 0.95 - own * large : bx + bw * 0.05) + (side ? 1 : -1) * bw * 0.16 * (1 - enter(side));
      const left_ = mix(left, x_, card);
      const settled = clamp((come - 0.8) / 0.2);
      const now = mix(big, large, card);
      const y_ = mix(y + f * big * 0.52, by + bh * (side ? 0.7 : 0.35), card);
      if (card > 0.01) { const x1 = left_ + own * now; plain(p); c.globalAlpha = o * card ** 0.5; c.fillStyle = tones[side]; c.fillRect(side ? left_ : mix(left_, bx, card), y_ + now * 0.5, side ? mix(x1, bx + bw, card) - left_ : x1 - mix(left_, bx, card), Math.max(2, bh * 0.005)); }
      form(side, left, y + f * big * 1.02, Math.min(free, own * big), f, o * settled);
      word(p, surname(run.short[side]), left_, y_, { size: now, face: "sans", weight: 850, color: ink.fg, a: o });
      word(p, points[side], left_, y - f * big * 0.42, { size: big * 0.86, face: "sans", weight: 850, color: tones[side], a: o * settled });
      const [say, x0] = [says(side), left_ + em(points[side]) * big * 0.86 + 12];
      if (say === "Champion") word(p, say, x0, y - f * big * 0.42, { size: Math.min(big * 0.5, (bx + bw - x0 - 8) / em(say)), face: "sans", weight: 850, color: ink.gold, a: o * smooth((e - 0.4) * 2) });
      else word(p, say, x0, y - f * big * 0.42, { size: narrow ? 11 : clamp(bh * 0.0165, 13, 19), color: say === "takes the lead" ? tones[side] : ink.mute, a: o * settled });
    }
  } };
}
