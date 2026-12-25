import { shinesFull } from "@/lib/appearance";
import { onDark, onLight } from "@/lib/color";

/**
 * Painting with light on a 2D canvas: what the stages of the pages share. In the dark look light is added up, on paper the same
 * strokes take light away. Every mark stands for something stored; glow only makes what is there brighter.
 */
export type Ink = { paper: boolean; bg: string; fg: string; mute: string; line: string; accent: string; second: string; gold: string; sans: string; mono: string };

/** What a picture is painted with. Sizes are CSS pixels. */
export type Pen = {
  c: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** How much of it has come out, 0 to 1. A finished or resting picture gets 1. */
  grow: number;
  /** Seconds since it began; stands still under reduced motion. */
  t: number;
  /** What is pointed at, or -1. */
  at: number;
  /** Where the pointer is, -1 to 1 from the middle; 0, 0 without one. */
  look: [number, number];
  ink: Ink;
  /** The words stand above the picture instead of beside it. */
  narrow: boolean;
};

export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
/** Fast at first, then settles. */
export const out = (x: number) => 1 - (1 - clamp(x)) ** 4;
/** The share of `grow` that belongs to item `i` of `n`: they follow one another, each taking `each` of the whole time. */
export const turn = (grow: number, i: number, n: number, each = 0.4) => clamp((grow - (i / Math.max(1, n - 1 || 1)) * (1 - each)) / each);

export const alpha = (hex: string, a: number) => `${hex.slice(0, 7)}${Math.round(clamp(a) * 255).toString(16).padStart(2, "0")}`;
/** A stored colour as light, or as ink on paper. */
export const tint = (hex: string | null | undefined, ink: Ink, fallback?: string) => (ink.paper ? onLight(hex, fallback ?? "#665c66") : onDark(hex, fallback ?? "#a89db0"));

/** From here on light adds up (or, on paper, ink does). */
export const shine = (p: Pen) => { p.c.globalCompositeOperation = p.ink.paper ? "multiply" : "lighter"; };
export const plain = (p: Pen) => { p.c.globalCompositeOperation = "source-over"; p.c.globalAlpha = 1; };

/** A soft round light. */
export function halo({ c, ink, narrow }: Pen, x: number, y: number, r: number, color: string, a = 1) {
  if (r <= 0 || a <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  // On a small picture the same lights lie closer together, so each gives less.
  const k = ink.paper ? a * 0.35 : (narrow ? a * 0.6 : a) * (shinesFull() ? 1 : 0.75);
  g.addColorStop(0, alpha(color, k));
  g.addColorStop(0.35, alpha(color, k * 0.34));
  g.addColorStop(1, alpha(color, 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A tube of light along a path: a wide dim skirt, a body in its colour, a white-hot core. `heat` 0 to 1; `all` weakens the whole of it. */
export function tube({ c, ink, narrow }: Pen, path: () => void, color: string | CanvasGradient, width: number, heat = 1, core: string | CanvasGradient = "#ffffff", all = 1) {
  c.lineCap = "round";
  c.lineJoin = "round";
  const pass = (w: number, a: number, s: string | CanvasGradient) => { if (a * all <= 0.003) return; c.globalAlpha = a * all; c.lineWidth = w; c.strokeStyle = s; c.beginPath(); path(); c.stroke(); };
  if (ink.paper) { pass(width * 1.5, 0.3 + 0.6 * heat, color); c.globalAlpha = 1; return; }
  const skirt = narrow ? 0.5 : 1;
  pass(width * 7, 0.045 * heat * skirt, color);
  pass(width * 3.2, 0.11 * heat * skirt, color);
  pass(width * 1.25, 0.35 + 0.6 * heat, color);
  pass(Math.max(0.6, width * 0.42), (shinesFull() ? 0.85 : 0.6) * heat * heat, core);
  c.globalAlpha = 1;
}

/** A name or figure in the picture. The size is that of the page, never below 11 px. */
export function word({ c, ink }: Pen, text: string, x: number, y: number, { size = 11, color = ink.fg, align = "left", face = "mono", weight = 500, a = 1, base = "middle" }: { size?: number; color?: string; align?: CanvasTextAlign; face?: "mono" | "sans"; weight?: number; a?: number; base?: CanvasTextBaseline } = {}) {
  if (a <= 0.01) return;
  c.save();
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = a;
  // Half steps: a size that changes by a hair in every frame would have each letter drawn anew.
  c.font = `${weight} ${Math.round(size * 2) / 2}px ${face === "mono" ? ink.mono : ink.sans}`;
  if (face === "sans" && "fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
  c.textAlign = align;
  c.textBaseline = base;
  c.fillStyle = color;
  c.fillText(text, x, y);
  c.restore();
}

/** Points at even distances along an SVG outline of `M x y L x y …`, closed, with the length up to each. */
export function outline(path: string): { p: [number, number][]; at: (share: number) => [number, number]; from: [number, number]; to: [number, number] } {
  const p = [...path.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m): [number, number] => [Number(m[1]), Number(m[2])]);
  if (p.length && (p[0][0] !== p.at(-1)![0] || p[0][1] !== p.at(-1)![1])) p.push([...p[0]]);
  const run = [0];
  for (let i = 1; i < p.length; i++) run.push(run[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const all = run.at(-1) || 1;
  const at = (share: number): [number, number] => {
    const d = (((share % 1) + 1) % 1) * all;
    let [lo, hi] = [0, run.length - 1];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (run[m] <= d) lo = m; else hi = m; }
    const k = (d - run[lo]) / Math.max(1e-6, run[hi] - run[lo]);
    return [mix(p[lo][0], p[hi][0], k), mix(p[lo][1], p[hi][1], k)];
  };
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return { p, at, from: [Math.min(...xs), Math.min(...ys)], to: [Math.max(...xs), Math.max(...ys)] };
}

const sheets = new WeakMap<HTMLCanvasElement, HTMLCanvasElement[]>();
/**
 * Bright places shine over their surroundings: the picture made small in steps and laid back over itself, wide and soft. Copying a whole
 * canvas is the dearest thing a stage does, so the first copy is a quarter as wide and as high, and everything after it works on that; all of it comes back
 * in one copy.
 */
export function bloom(el: HTMLCanvasElement, c: CanvasRenderingContext2D, power: number, /** The light of the last frame counts again: at rest nobody sees that it is one frame old. */ again = false, /** Where the mouse carries a light, from 0 to 1 across and down, and how strong it is. */ torch?: readonly [number, number, number], /** The colour of the ground. It is taken out of the soft picture, so that only light shines and the dark stays dark. */ ground?: string) {
  if (power <= 0) return;
  const full = shinesFull();
  if (!full) power *= 0.6;
  let steps = sheets.get(el);
  if (!steps) sheets.set(el, (steps = [4, 8, 16, 32, 16, 8, 4].map(() => document.createElement("canvas"))));
  const [flare, near, sum] = [steps[4], steps[5], steps[6]];
  const soft = steps.slice(0, 4);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  let from: HTMLCanvasElement = el;
  const old = again && soft[0].width === Math.max(1, el.width >> 2) && soft[0].height === Math.max(1, el.height >> 2);
  if (!old) soft.forEach((s, i) => {
    const [w, h] = [Math.max(1, el.width >> (i + 2)), Math.max(1, el.height >> (i + 2))];
    if (s.width !== w || s.height !== h) [s.width, s.height] = [w, h];
    const x = s.getContext("2d", { alpha: false })!;
    x.globalCompositeOperation = "copy";
    x.imageSmoothingQuality = "low";
    x.drawImage(from, 0, 0, w, h);
    if (i === 0 && ground) { x.globalCompositeOperation = "difference"; x.fillStyle = ground; x.fillRect(0, 0, w, h); }
    from = s;
  });
  // Back up through every size, so that no edge of the small picture can be seen.
  if (!old) for (let i = soft.length - 1; i > 0; i--) {
    const x = steps[i - 1].getContext("2d")!;
    x.globalCompositeOperation = "lighter";
    x.globalAlpha = 0.85;
    x.drawImage(steps[i], 0, 0, steps[i - 1].width, steps[i - 1].height);
    x.globalAlpha = 1;
  }
  // What burns brightest draws a thin line of light to both sides, as in the lens of a film camera: the soft picture times itself, twice, pulled wide.
  const [fw, fh] = [soft[2].width, soft[2].height];
  if (!old || flare.width !== fw) {
    if (flare.width !== fw || flare.height !== fh) [flare.width, flare.height] = [fw, fh];
    const x = flare.getContext("2d", { alpha: false })!;
    x.globalCompositeOperation = "copy";
    x.drawImage(soft[2], 0, 0);
    x.globalCompositeOperation = "multiply";
    x.drawImage(flare, 0, 0);
    x.drawImage(flare, 0, 0);
    x.globalCompositeOperation = "lighter";
    for (const far of [1, 2, 4, 8]) { x.globalAlpha = 0.42; x.drawImage(flare, far, 0); x.drawImage(flare, -far, 0); }
    x.globalAlpha = 1;
  }
  // What is laid over the picture is put together small.
  if (sum.width !== soft[0].width || sum.height !== soft[0].height) [sum.width, sum.height] = [soft[0].width, soft[0].height];
  const all = sum.getContext("2d", { alpha: false })!;
  all.imageSmoothingQuality = "low";
  all.globalCompositeOperation = "copy";
  all.drawImage(soft[0], 0, 0);
  all.globalCompositeOperation = "lighter";
  all.globalAlpha = full ? 0.34 : 0.14;
  all.drawImage(flare, 0, 0, sum.width, sum.height);
  if (torch && torch[2] > 0.01) {
    const [w, h] = [soft[1].width, soft[1].height];
    if (near.width !== w || near.height !== h) [near.width, near.height] = [w, h];
    const x = near.getContext("2d")!;
    x.globalCompositeOperation = "copy";
    x.drawImage(soft[0], 0, 0, w, h);
    x.globalCompositeOperation = "destination-in";
    const [cx, cy] = [torch[0] * w, torch[1] * h];
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, h * 0.42);
    g.addColorStop(0, "rgb(0 0 0)");
    g.addColorStop(0.45, "rgb(0 0 0 / 0.42)");
    g.addColorStop(1, "transparent");
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    all.globalAlpha = torch[2];
    all.drawImage(near, 0, 0, sum.width, sum.height);
  }
  all.globalAlpha = 1;
  c.globalCompositeOperation = "lighter";
  c.imageSmoothingQuality = "low";
  c.globalAlpha = power;
  c.drawImage(sum, 0, 0, el.width, el.height);
  c.restore();
}

/** What the picture of a canvas throws into the room: its light, small and already soft. */
export const spread = (el: HTMLCanvasElement): HTMLCanvasElement | undefined => sheets.get(el)?.[2];

let speck: HTMLCanvasElement | null = null;
/** A breath of grain, one or two steps of 255: near black, a soft light would otherwise show its edges. */
export function grain(c: CanvasRenderingContext2D) {
  if (!speck) {
    speck = document.createElement("canvas");
    speck.width = speck.height = 256;
    const x = speck.getContext("2d")!;
    const d = x.createImageData(256, 256);
    let s = 7;
    const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.floor((next() + next()) * 2); d.data.set([v, v, v, 255], i); }
    x.putImageData(d, 0, 0);
  }
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 1;
  c.fillStyle = c.createPattern(speck, "repeat")!;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
}

export type Eye = { /** Turned about the upright axis, radians. */ yaw: number; /** Looked down on: 0 from the side, π/2 from above. */ pitch: number; /** Distance in the units of the scene. Smaller: stronger perspective. */ far: number; /** Pixels of one unit at the middle. */ zoom: number; x: number; y: number };
/** How far a picture is turned by hand while it is painted or asked what stands at a place. `used`: it has an eye that can be turned. */
export const hand = { yaw: 0, pitch: 0, used: false };
/** What is painted once and kept is painted as if nobody had turned it. */
export function unturned<T>(f: () => T): T {
  const { yaw, pitch } = hand;
  [hand.yaw, hand.pitch] = [0, 0];
  try { return f(); } finally { [hand.yaw, hand.pitch] = [yaw, pitch]; }
}

/** A place in a scene (x right, y up, z towards the reader) as a place on the canvas, and how large things are there: 1 at the middle. */
export function eyeOf({ yaw, pitch, far, zoom, x: cx, y: cy }: Eye) {
  hand.used = true;
  if (hand.pitch) pitch = clamp(pitch + hand.pitch, Math.min(pitch, -0.12), Math.max(pitch, 1.5));
  yaw += hand.yaw;
  const [cy_, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return (x: number, y: number, z: number): [number, number, number] => {
    const [rx, rz] = [x * cy_ + z * sy, -x * sy + z * cy_];
    const [ry, d] = [y * cp - rz * sp, y * sp + rz * cp];
    const k = far / Math.max(far * 0.1, far - d);
    return [cx + rx * zoom * k, cy - ry * zoom * k, k];
  };
}
