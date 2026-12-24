import { inkOn, luminance, onDark, onLight } from "@/lib/color";
import type { PosterData } from "@/lib/core/poster";
import { alpha, halo, type Pen } from "@/components/stage/light";

/** What a poster is printed on. */
export const GROUNDS = [
  { id: "night", label: "Night", says: "Light on black" },
  { id: "deep", label: "Dusk", says: "Light on the dark shade of its colour" },
  { id: "colour", label: "Colour", says: "One ink on the colour itself" },
  { id: "paper", label: "Paper", says: "Ink on paper" },
] as const;
export type GroundId = (typeof GROUNDS)[number]["id"];
/** Colours that can stand in for those of the constructors. */
export const LIGHTS = [
  { id: "own", label: "Colours of the constructors", hex: null },
  { id: "plasma", label: "Plasma", hex: "#ff4a8d" }, { id: "violet", label: "Violet", hex: "#a06bff" }, { id: "blue", label: "Blue", hex: "#4f8dff" }, { id: "cyan", label: "Cyan", hex: "#2fd0ee" },
  { id: "green", label: "Green", hex: "#2fe08a" }, { id: "gold", label: "Gold", hex: "#ffc247" }, { id: "ember", label: "Ember", hex: "#ff6a3d" }, { id: "white", label: "White", hex: "#f2eef7" },
] as const;
export type LightId = (typeof LIGHTS)[number]["id"];
export type WordsId = "large" | "small" | "none";
export type Fonts = { sans: string; mono: string; cut: string };
export type Box = { left: number; right: number; top: number; base: number };

/** What a poster is drawn with: the pen of the stages, and what a poster adds to it. */
export type Press = Pen & {
  p: PosterData;
  /** A thousandth of the shorter side, or nearly: sizes follow the format. */
  u: number;
  ground: GroundId;
  /** The colour it is about, readable on its ground. */
  main: string;
  /** A stored colour as it stands on this ground. */
  hue: (c: string | null | undefined) => string;
  /** The brightest a mark can be: a win. */
  hot: string;
  bad: string;
  cut: string;
  /** Wider than high: the words stand beside or below in one line. */
  wide: boolean;
};

const shade = (hex: string, to: string, t: number) => { const [a, b] = [hex, to].map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16))); return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`; };

export function pressOf(c: CanvasRenderingContext2D, w: number, h: number, p: PosterData, ground: GroundId, light: LightId, f: Fonts, grow: number, at: number): Press {
  const one = LIGHTS.find((l) => l.id === light)?.hex ?? null;
  const lead = p.courses[0]?.color ?? (p.kind === "race" ? p.rays[0]?.color : p.rays.at(-1)?.color) ?? null;
  const raw = one ?? (lead && luminance(lead) != null ? lead : "#ff4a8d");
  const dark = ground === "colour" && inkOn(raw) === "#ffffff";
  const paper = ground === "paper" || (ground === "colour" && !dark);
  const fg = ground === "colour" ? (dark ? "#ffffff" : "#0a0508") : paper ? "#120e14" : "#f7f3fb";
  const hue = (x: string | null | undefined) => (ground === "colour" ? fg : (paper ? onLight : onDark)(one ?? x, paper ? "#8a1550" : "#ff4d8f"));
  const bg = ground === "colour" ? raw : paper ? "#f3f1ee" : ground === "deep" ? shade(raw, "#050308", 0.86) : "#050308";
  const mute = ground === "colour" ? alpha(fg, 0.72) : paper ? "#5d5560" : "#a79fb0";
  return {
    c, w, h, p, grow, at, t: 0, look: [0, 0], narrow: h > w, wide: w > h * 1.2, u: Math.max(Math.min(w, h) / 1080, Math.max(w, h) / 2600), ground, hue, main: hue(raw), hot: paper ? fg : "#ffffff", bad: ground === "colour" ? fg : paper ? "#c23a10" : "#ff7a45", cut: f.cut,
    ink: { paper, bg, fg, mute, line: alpha(fg, paper ? 0.16 : 0.14), accent: hue(raw), second: mute, gold: ground === "colour" ? fg : paper ? "#7a5400" : "#ffcf5c", sans: f.sans, mono: f.mono },
  };
}

/** The ground, from edge to edge. */
export function prime(k: Press) {
  const { c, w, h, ink, ground } = k;
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
  c.fillStyle = ink.bg; c.fillRect(0, 0, w, h);
  if (ground === "deep") {
    const g = c.createLinearGradient(w * 0.7, 0, w * 0.3, h);
    g.addColorStop(0, shade(ink.accent, "#050308", 0.7)); g.addColorStop(0.55, ink.bg); g.addColorStop(1, "#050308");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }
}
/** Light adds up on dark grounds, ink on the others. */
export const lit = (k: Press) => { k.c.globalCompositeOperation = k.ink.paper ? "multiply" : "lighter"; };
export const flat = (k: Press) => { k.c.globalCompositeOperation = "source-over"; k.c.globalAlpha = 1; };
export const glow = (k: Press, x: number, y: number, r: number, color: string, a: number) => { if (k.ground === "colour" || k.ink.paper) return; k.c.globalAlpha = 1; halo(k, x, y, r, color, a); };

type Wide = CanvasRenderingContext2D;
export const face = (k: Press, weight: number, px: number, stretch: CanvasFontStretch = "expanded") => { k.c.font = `${weight} ${px}px ${k.ink.sans}`; if ("fontStretch" in k.c) (k.c as Wide).fontStretch = stretch; };
export const mono = (k: Press, px: number, weight = 500) => { if ("fontStretch" in k.c) (k.c as Wide).fontStretch = "normal"; k.c.font = `${weight} ${px}px ${k.ink.mono}`; };
/** The largest size, up to `most`, at which a line fits. */
export const fit = (k: Press, text: string, most: number, room: number, weight = 850) => { face(k, weight, 100); const w = k.c.measureText(text).width || 1; return Math.min(most, (room / w) * 100); };
/** A small label in the picture, on a breath of its ground so that it can be read over light. */
export function tag(k: Press, text: string, x: number, y: number, { size = 17, color = k.ink.fg, align = "center", weight = 700, a = 1 }: { size?: number; color?: string; align?: CanvasTextAlign; weight?: number; a?: number } = {}) {
  if (a <= 0.02) return;
  const { c } = k;
  c.save(); flat(k); c.globalAlpha = a; mono(k, size * k.u, weight); c.textAlign = align; c.textBaseline = "alphabetic"; c.lineJoin = "round";
  c.strokeStyle = alpha(k.ink.bg, 0.75); c.lineWidth = size * k.u * 0.32; c.strokeText(text, x, y);
  c.fillStyle = color; c.fillText(text, x, y);
  c.restore();
}

/** A title on one line, or on two where that makes it clearly larger. */
function titled(k: Press, title: string, room: number, most: number): { lines: string[]; size: number } {
  const one = fit(k, title, most, room);
  const words = title.split(" ");
  let best = { lines: [title], size: one };
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const size = Math.min(...lines.map((l) => fit(k, l, most, room)));
    if (size > best.size * (best.lines.length === 1 ? 1.3 : 1)) best = { lines, size };
  }
  return best;
}
const cutTo = (c: CanvasRenderingContext2D, text: string, room: number) => { let t = text; while (t.length > 3 && c.measureText(t).width > room) t = `${t.slice(0, -2).trimEnd()}…`; return t; };

/** BELACIK.COM Fusion as the bar writes it. Gives the place where it ends. */
function signed(k: Press, x: number, y: number, align: "left" | "right" = "left") {
  const { c, u, ink } = k;
  const parts: [string, string, string][] = [["BELACIK", `italic 800 ${17 * u}px ${k.cut}`, ink.fg], [".COM ", `italic 400 ${17 * u}px ${k.cut}`, ink.fg], ["Fusion", `700 ${17 * u}px ${ink.sans}`, k.ground === "colour" ? ink.fg : ink.paper ? "#a3278f" : "#e056c8"]];
  if ("fontStretch" in c) (c as Wide).fontStretch = "normal";
  c.textAlign = "left";
  const wide = parts.map(([t, f]) => { c.font = f; return c.measureText(t).width; });
  let at = align === "left" ? x : x - wide.reduce((a, b) => a + b, 0);
  parts.forEach(([t, f, col], i) => { c.font = f; c.fillStyle = col; c.fillText(t, at, y); at += wide[i]; });
  return at;
}

/**
 * The words: a stroke in the colour, the name as large as the room allows, one line about it, the figures and the signature.
 * `line`: in one row along the foot of a wide picture. Gives the height they begin at; with `dry` nothing is drawn.
 */
export function words(k: Press, box: Box, mode: WordsId, { sub, figures, line, named, dry }: { sub: string; figures: [string, string][]; line: boolean; /** The picture itself is the name: below it stands small. */ named: boolean; dry?: boolean }): number {
  const { c, p, u, ink } = k;
  const room = box.right - box.left;
  flat(k); c.textBaseline = "alphabetic"; c.textAlign = "left";
  // A career that was made up says so whatever else is left out.
  if (mode === "none") { if (!dry && p.foot.includes("fictional")) { mono(k, 14 * u); c.fillStyle = ink.mute; c.fillText(p.foot, box.left, box.base); } return box.base; }
  const small = mode === "small";
  const say = (text: string, x: number, y: number, wide: number, most: number) => {
    let px = most * u;
    const set = () => { if ("fontStretch" in c) (c as Wide).fontStretch = "normal"; c.font = `500 ${px}px ${ink.sans}`; };
    for (set(); px > most * 0.68 * u && c.measureText(text).width > wide; px -= u) set();
    c.fillStyle = ink.mute; c.fillText(cutTo(c, text, wide), x, y);
  };
  const cells = (list: [string, string][], x: number, y: number, wide: number, right = false) => {
    const each = wide / list.length;
    list.forEach(([label, value], i) => {
      const at = right ? x + (i + 1) * each : x + i * each;
      c.textAlign = right ? "right" : "left";
      mono(k, 16 * u); c.fillStyle = ink.mute; c.fillText(cutTo(c, label, each - 12 * u), at, y - 36 * u);
      let px = 32 * u;
      for (mono(k, px, 700); px > 18 * u && c.measureText(value).width > each - 26 * u; px -= u) mono(k, px, 700);
      c.fillStyle = ink.fg; c.fillText(value, at, y);
    });
    c.textAlign = "left";
  };
  if (line) {
    const list = small ? [] : figures.slice(0, 6);
    const left = list.length ? room * 0.46 : room * 0.7;
    const size = fit(k, p.title, (small || named ? 54 : 132) * u, left);
    const base = box.base - 56 * u;
    const top = base - size * 0.74 - 30 * u;
    if (dry) return top;
    face(k, 850, size); c.fillStyle = ink.fg; c.fillText(p.title, box.left - size * 0.04, base);
    c.fillStyle = k.main; c.fillRect(box.left, base - size * 0.74 - 28 * u, 56 * u, 6 * u);
    say(sub, box.left, box.base - 14 * u, left, 22);
    if (list.length) cells(list, box.left + room * 0.5, base, room * 0.5, true);
    const from = signed(k, box.right, box.base - 14 * u, "right");
    void from;
    mono(k, 14 * u); c.fillStyle = ink.mute; c.textAlign = "right";
    if (room > 1500 * u) c.fillText(p.foot, box.right - 210 * u, box.base - 14 * u);
    c.textAlign = "left";
    return top;
  }
  const list = small ? [] : figures.slice(0, 6);
  const cols = list.length > 4 && room < 760 * u ? 3 : list.length;
  const rows = list.length ? Math.ceil(list.length / cols) : 0;
  const { lines, size } = titled(k, p.title, room, (small || named ? 56 : p.title.length <= 6 ? 250 : 150) * u);
  const figures0 = box.base - 56 * u - Math.max(0, rows - 1) * 84 * u;
  const subY = rows ? figures0 - 88 * u : box.base - 46 * u;
  // Letters that reach below the line keep clear of what stands under them.
  const base = subY - Math.max(40 * u, size * (/[gjpqyçQ,]/.test(lines.at(-1)!) ? 0.2 : 0) + 30 * u);
  const top = base - (lines.length - 1) * size * 0.94 - size * 0.74 - 30 * u;
  if (dry) return top;
  face(k, 850, size); c.fillStyle = ink.fg;
  lines.forEach((l, i) => c.fillText(l, box.left - size * 0.04, base - (lines.length - 1 - i) * size * 0.94));
  c.fillStyle = k.main; c.fillRect(box.left, top, 56 * u, 6 * u);
  say(sub, box.left, subY, room, 23);
  for (let r = 0; r < rows; r++) cells(list.slice(r * cols, (r + 1) * cols), box.left, figures0 + r * 84 * u, (room / cols) * Math.min(cols, list.length - r * cols));
  const end = signed(k, box.left, box.base);
  mono(k, 14 * u); c.textAlign = "right"; c.fillStyle = ink.mute;
  if (end + 40 * u + c.measureText(p.foot).width < box.right) c.fillText(p.foot, box.right, box.base);
  c.textAlign = "left";
  return top;
}
