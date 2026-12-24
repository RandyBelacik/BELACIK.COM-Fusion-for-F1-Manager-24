import { resolveSeriesColors } from "@/lib/color";
import { results } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { landed, leaders, runAt, type Run } from "@/lib/core/run";
import { code } from "@/lib/core/screens/base";
import { SERIES_COLORS, seriesOnLight } from "../charts/palette";
import { alpha, bloom, clamp, eyeOf, grain, halo, mix, out, plain, shine, smooth, tube, word, type Ink, type Pen } from "../stage/light";
import { FAMILY_COLOR, SECOND_COLOR } from "./marks";
import { counted } from "./reel";

/**
 * The arena: two sides on their way through the same races. The distance between the two strands is the lead in points, the light
 * between them has the colour of whoever leads, and where they cross the lead changes hands. Upright lights are the points of a weekend.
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
type Shape = { gap: number[]; lead: (0 | 1)[]; room: number[]; most: number; best: number; won: [number, number][]; codes: string[] };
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
  const shape: Shape = {
    gap, lead, room, most: Math.max(12, ...gap.map(Math.abs)), best: Math.max(1, ...got.flat()),
    won: got, codes: run.steps.slice(0, n).map((x) => (run.kind === "season" ? x.label.replace("Round ", "R") : (code(core, x.race) ?? ""))),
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
  /** Rounds of the season, when more are to come than have been run. */
  rounds: number;
  /** The part of the canvas nothing else stands in: x, y, width, height. */
  box: [number, number, number, number];
};

const surname = (s: string) => s.toUpperCase();

/** Draws the arena on a canvas that lies over the dimmed Core: black (or white, on paper) lets it through. */
export function drawArena(el: HTMLCanvasElement, size: [number, number], ink: Ink, look: [number, number], t: number, b: Bout): void {
  const c = el.getContext("2d", { alpha: false })!;
  const [w, h] = size;
  const p: Pen = { c, w, h, grow: 1, t, at: -1, look, ink, narrow: b.box[2] < 620 };
  const k = el.width / w;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  c.fillStyle = ink.paper ? "#ffffff" : "#000000";
  c.fillRect(0, 0, w, h);
  const words = paintArena(p, b);
  if (!ink.paper) bloom(el, c, 0.6);
  plain(p);
  if (!ink.paper) grain(c);
  words();
  plain(p);
}

function paintArena(p: Pen, { core, run, tones, u, back, rounds, box }: Bout): () => void {
  const { c, ink, look, t, narrow } = p;
  const s = shapeOf(core, run);
  const n = run.steps.length;
  const at = runAt(run, u);
  const [bx, by, bw, bh] = box;
  const e = smooth(back);
  const long = Math.max(n, rounds);

  // The camera: beside the heads while they run, far enough back for all of it at the end.
  const near = narrow ? 5 : 7.5;
  const span = mix(near, Math.max(6, long), e);
  const zoom = (bw * mix(narrow ? 0.8 : 0.62, narrow ? 0.47 : 0.5, e)) / span;
  const tall = bh * mix(0.5, 0.56, e);
  const sy = tall / zoom / mix(between(s.room, u), s.most, e);
  const deep = 0.55;
  const middle = mix(u - near * 0.34, long / 2, e);
  const eye = eyeOf({
    yaw: mix(0.62, 0.22, e) + look[0] * 0.05 + Math.sin(t * 0.31) * 0.012,
    pitch: mix(0.16, 0.1, e) - look[1] * 0.03, far: mix(near * 1.9, long * 2.4, e), zoom,
    x: 0, y: by + bh * (narrow ? 0.5 : 0.47),
  });
  // Wherever the camera is, the nearer of the two heads stands at the same place, and the words beside it.
  const front = bx + bw * (narrow ? 0.5 : 0.52) - Math.max(eye(u - middle, 0, deep)[0], eye(u - middle, 0, -deep)[0]);
  const see = (x: number, y: number, z: number): [number, number, number] => { const q = eye(x, y, z); return [q[0] + front, q[1], q[2]]; };
  /** A place: steps, points away from the middle, side to side. */
  const put = (x: number, y: number, z: number) => see(x - middle, y * sy, z * deep);
  /** The lead of the first side at any moment, moving with the flag. */
  const gapAt = (x: number) => { const i = Math.min(n, Math.floor(x)); return i >= n ? s.gap[n] : mix(s.gap[i], s.gap[i + 1], landed(x - i)); };
  const strand = (side: 0 | 1, x: number) => put(x, (side ? -1 : 1) * gapAt(x) * 0.5, side ? -1 : 1);
  /** The past sinks into the dark behind the heads, unless all of it is shown. */
  const lit = (x: number) => mix(clamp(1 - (u - x) / (near * 1.35)) ** 1.2, 1, e);

  shine(p);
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
  const heads = [strand(0, u), strand(1, u)] as const;
  heads.forEach(([x, y], side) => {
    halo(p, x, y, clamp(bw * 0.09, 40, 90), tones[side], 0.55);
    halo(p, x, y, narrow ? 12 : 18, ink.paper ? tones[side] : "#ffffff", 0.9);
  });

  // The words: names, points and the lead between them. Whoever takes the lead rises past the other.
  const order = (i: number) => (s.lead[Math.min(n, i)] ? -1 : 1);
  const s_ = at.done >= n ? order(n) : mix(order(at.done), order(at.done + 1), landed(at.part));
  const points = at.points.map((x, i) => counted(x, at.to.points[i]));
  const lead = at.points[0] - at.points[1];
  const ledBy = lead > 0.04 ? 0 : lead < -0.04 ? 1 : null;
  const hx = Math.max(heads[0][0], heads[1][0]);
  const left = Math.min(hx + (narrow ? 20 : 64), bx + bw * 0.62);
  const free = bx + bw - left - (narrow ? 8 : 24);
  const em = (x: string) => { c.save(); c.font = `850 100px ${ink.sans}`; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded"; const { width } = c.measureText(x); c.restore(); return Math.max(1, width) / 100; };
  const widest = Math.max(...run.short.map((x) => em(surname(x))));
  const big = Math.min(bh * 0.092, free / widest, 88);
  const text = lead ? `+${counted(Math.abs(lead), Math.abs(at.to.points[0] - at.to.points[1]))}` : at.done ? "level" : "vs";
  // As wide as the longest lead of the run, so that the figure does not change its size with its digits.
  const mid = Math.min(bh * 0.29, free / Math.max(em(text), em(`+${Math.round(s.most)}`)), 230);
  const y0 = by + bh * (narrow ? 0.5 : 0.47);
  const off = mid * 0.42 + big * 1.35;
  const says = (side: 0 | 1) => {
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
  return () => {
    const fits = (i: number) => (n <= 26 || i % Math.ceil(n / 26) === 0);
    // Names of the rounds along the lower side.
    for (let i = Math.max(1, first); i <= at.done; i++) {
      const o = lit(i);
      const [x, y, z] = strand(s.lead[i] ? 0 : 1, i);
      const size = clamp(11 * z, 0, 13);
      if (e > 0.5 ? fits(i) && zoom * z > 15 : o > 0.25) word(p, s.codes[i - 1], x, y + bh * mix(0.2, 0.17, e) * (s.won[i - 1][s.lead[i] ? 0 : 1] / s.best) * z + 14, { size: Math.max(10, size), color: ink.mute, align: "center", a: e > 0.5 ? smooth((e - 0.5) * 2) : o * (1 - e * 2) });
    }
    if (run.decided != null && at.done > run.decided) { const [x, y] = put(run.decided + 1, s.most * 0.62, 0); word(p, "decided", x, Math.max(by + 12, y - 10), { size: 12, color: ink.gold, align: "center", a: lit(run.decided + 1) }); }
    const still = Math.abs(s_);
    word(p, text, left, y0, { size: mid, face: "sans", weight: 850, color: ledBy == null ? ink.fg : tones[ledBy], a: still ** 2 });
    for (const { side, v, y } of [...block].sort((x, q) => x.v - q.v)) {
      const above = v > 0;
      // Name outside, points next to the lead.
      const o = above ? 1 : mix(0.35, 1, still);
      const f = above ? -1 : 1;
      word(p, surname(run.short[side]), left, y + f * big * 0.52, { size: big, face: "sans", weight: 850, color: ink.fg, a: o });
      word(p, points[side], left, y - f * big * 0.42, { size: big * 0.86, face: "sans", weight: 850, color: tones[side], a: o });
      word(p, says(side), left + em(points[side]) * big * 0.86 + 12, y - f * big * 0.42, { size: narrow ? 11 : 13, color: ink.mute, a: o });
    }
  };
}
