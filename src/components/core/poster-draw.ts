import { onDark, onLight } from "@/lib/color";
import type { PosterData } from "@/lib/core/poster";

/** Sizes a poster can take, in the units it is drawn in. */
export const FORMATS = [
  { id: "portrait", label: "4:5", says: "Portrait, for a post", w: 1080, h: 1350 },
  { id: "square", label: "1:1", says: "Square", w: 1080, h: 1080 },
  { id: "phone", label: "9:16", says: "Wallpaper of a phone", w: 1080, h: 1920 },
  { id: "wide", label: "16:9", says: "Wallpaper of a screen", w: 1920, h: 1080 },
] as const;
export type FormatId = (typeof FORMATS)[number]["id"];
export type Ink = { paper: boolean; sans: string; mono: string; cut: string };

const TAU = Math.PI * 2;
const GOLD = "#ffcf5c";
const alpha = (hex: string, a: number) => `${hex}${Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0")}`;

/** Where the seal and the words stand in a format. */
export function frame(w: number, h: number, seal = false) {
  if (seal) return { cx: w / 2, cy: h / 2, r1: w * 0.43, left: 0, right: w, base: h, wide: false };
  if (w > h) return { cx: w * 0.685, cy: h * 0.5, r1: h * 0.375, left: w * 0.05, right: w * 0.4, base: h - 96, wide: true };
  const text = h / w > 1.6 ? 520 : 356;
  const r1 = Math.min(w * 0.385, (h - text - 150) / 2);
  return { cx: w / 2, cy: h / w > 1.6 ? (h - text) * 0.52 : 84 + r1, r1, left: 72, right: w - 72, base: h - (h / w > 1.6 ? 150 : 60), wide: false };
}
/** Angle of the middle of a slot: clockwise from the top, with a gap between seasons and one at the top. */
export function anglesOf(p: PosterData): { mid: number[]; half: number } {
  const breaks = p.arcs.length > 1 ? p.arcs.length : 0;
  const gap = Math.min(0.09, 0.5 / Math.max(1, breaks));
  const open = breaks ? breaks * gap : p.kind === "season" ? 0.34 : 0.2;
  const each = (TAU - open) / Math.max(1, p.slots.length);
  const at = p.slots.map((_, i) => (breaks ? p.arcs.findIndex((a) => i >= a.from && i <= a.to) : 0));
  return { mid: p.slots.map((_, i) => -Math.PI / 2 + (breaks ? gap / 2 + at[i] * gap : open / 2) + (i + 0.5) * each), half: each / 2 };
}
/** The slot under a point of the picture, or -1. */
export function slotAt(p: PosterData, w: number, h: number, x: number, y: number): number {
  const f = frame(w, h);
  const d = Math.hypot(x - f.cx, y - f.cy);
  if (d < f.r1 * 0.24 || d > f.r1 * 1.2) return -1;
  const { mid, half } = anglesOf(p);
  const a = Math.atan2(y - f.cy, x - f.cx);
  return mid.findIndex((m) => Math.abs(((a - m + Math.PI * 5) % TAU) - Math.PI) <= half);
}

/** `grow`: how much of it has been drawn, 0 to 1. `at`: the slot pointed at, or -1. `seal`: the round part alone, for a small picture. */
export function drawPoster(ctx: CanvasRenderingContext2D, w: number, h: number, p: PosterData, ink: Ink, grow = 1, at = -1, seal = false) {
  const f = frame(w, h, seal);
  const { cx, cy, r1 } = f;
  const r0 = r1 * 0.31;
  const paper = ink.paper;
  const [ground, fg, mute, line] = paper ? ["#f3f1ee", "#120e14", "#5d5560", "#120e1422"] : ["#050308", "#f6f2fa", "#a79fb0", "#ffffff1c"];
  const tint = (c: string | null) => (paper ? onLight : onDark)(c, paper ? "#8a1550" : "#ff4d8f");
  const main = tint(p.courses[0]?.color ?? p.rays.at(-1)?.color ?? null);
  const add: GlobalCompositeOperation = paper ? "multiply" : "lighter";
  const { mid, half } = anglesOf(p);
  const xy = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  const n = p.slots.length;
  /** How far a slot has come out. They follow each other round. */
  const out = (i: number) => { const t = Math.max(0, Math.min(1, (grow * 1.35 * n - i) / Math.max(1, n * 0.35))); return 1 - (1 - t) ** 3; };
  const far = (q: number | null) => r0 + (r1 - r0) * (q == null ? 0.02 : 0.08 + 0.92 * q);

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.textBaseline = "alphabetic";
  if (seal) ctx.clearRect(0, 0, w, h);
  else { ctx.fillStyle = ground; ctx.fillRect(0, 0, w, h); }
  const halo = (x: number, y: number, r: number, c: string, a: number) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(c, a)); g.addColorStop(0.45, alpha(c, a * 0.28)); g.addColorStop(1, alpha(c, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  ctx.globalCompositeOperation = add;
  halo(cx, cy, r1 * (seal ? 1.15 : 1.75), main, paper ? 0.08 : 0.2 * Math.min(1, grow * 2));

  // Rings of the places: first, tenth, last.
  ctx.lineWidth = 1;
  ctx.strokeStyle = line;
  for (const q of [1, 0.55, 0]) { ctx.beginPath(); ctx.arc(cx, cy, far(q), 0, TAU); ctx.stroke(); }

  /** Smooth line through places at the angles, cut where a season ends. */
  const trail = (q: (number | null)[], k: number, from: number, to: number) => {
    const steps = 8;
    const v = (i: number) => { const j = Math.max(from, Math.min(to, i)); return (far(q[j]) - r0) * out(j); };
    ctx.beginPath();
    for (let i = from; i <= to; i++)
      for (let s = i === from ? -steps / 2 : 0; s < (i === to ? steps / 2 + 1 : steps); s++) {
        const u = s / steps;
        const [a, b] = u < 0 ? [v(i), v(i)] : [v(i), v(i + 1)];
        const e = u < 0 ? 0 : u * u * (3 - 2 * u);
        const next = i < to ? mid[i + 1] : mid[i] + half * 2;
        const [x, y] = xy(mid[i] + (next - mid[i]) * u, r0 + (a + (b - a) * e) * k);
        if (i === from && s === -steps / 2) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
  };
  ctx.globalCompositeOperation = add;
  if (p.kind === "driver" || p.kind === "team") {
    // The best car of each race makes the outline; the lines inside are the same outline on its way there.
    const best = p.slots.map((_, i) => { const l = p.rays.filter((r) => r.slot === i && r.q != null).map((r) => r.q!); return l.length ? Math.max(...l) : null; });
    const parts = p.arcs.length ? p.arcs : [{ from: 0, to: n - 1 }];
    const WAVES = seal ? 12 : 30;
    for (const { from, to } of parts) {
      const hue = ctx.createConicGradient(-Math.PI / 2, cx, cy);
      const colours = p.slots.map((_, i) => tint(p.rays.find((r) => r.slot === i)?.color ?? null));
      mid.forEach((a, i) => hue.addColorStop(Math.max(0, Math.min(1, (a + Math.PI / 2) / TAU)), colours[i]));
      ctx.strokeStyle = hue;
      for (let k = 1; k <= WAVES; k++) {
        const t = k / WAVES;
        ctx.globalAlpha = (paper ? 0.1 : 0.08) + (paper ? 0.24 : 0.24) * t * t;
        ctx.lineWidth = k === WAVES ? 2.2 : seal ? 1.2 : 1;
        trail(best, t ** 0.86, from, to);
        ctx.stroke();
      }
      if (!paper) { ctx.globalAlpha = 0.1; ctx.lineWidth = 11; trail(best, 1, from, to); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }
  // One ray for each car and race.
  const cars = Math.max(1, ...Map.groupBy(p.rays, (r) => r.slot).values().map((l) => l.length));
  const seen = new Map<number, number>();
  const arc = half * 2 * r1;
  for (const r of p.rays) {
    const k = seen.get(r.slot) ?? 0;
    seen.set(r.slot, k + 1);
    const g = out(r.slot);
    if (g <= 0) continue;
    const c = tint(r.color);
    const a = mid[r.slot] + (cars > 1 ? ((k + 0.5) / cars - 0.5) * half * 1.1 : 0);
    const near = p.courses.length ? far(0.96) : r0;
    if (r.q == null) {
      ctx.globalAlpha = g;
      ctx.strokeStyle = paper ? "#c23a10" : "#ff7a45";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(...xy(a, r0 - 18)); ctx.lineTo(...xy(a, r0 - 8)); ctx.stroke();
      continue;
    }
    const tip = r0 + (far(r.q) - r0) * g;
    const wide = Math.max(1.4, Math.min(9, (arc * 0.34) / cars));
    const [p0, p1] = [xy(a, near), xy(a, tip)];
    const fade = ctx.createLinearGradient(...p0, ...p1);
    fade.addColorStop(0, alpha(c, 0));
    fade.addColorStop(1, alpha(c, r.place === 1 ? 1 : r.place! <= 3 ? 0.85 : 0.55));
    ctx.globalAlpha = at < 0 || at === r.slot ? 1 : 0.35;
    ctx.strokeStyle = fade;
    if (!paper && r.place! <= 3) { ctx.save(); ctx.globalAlpha *= 0.3; ctx.lineWidth = wide * 3.2; ctx.beginPath(); ctx.moveTo(...p0); ctx.lineTo(...p1); ctx.stroke(); ctx.restore(); }
    ctx.lineWidth = r.place === 1 ? wide : r.place! <= 3 ? wide * 0.7 : wide * 0.4;
    ctx.beginPath(); ctx.moveTo(...p0); ctx.lineTo(...p1); ctx.stroke();
    if (r.place! <= 3) {
      if (!paper) halo(...p1, wide * (r.place === 1 ? 4.6 : 2.6), c, r.place === 1 ? 0.8 : 0.4);
      ctx.fillStyle = r.place === 1 ? (paper ? c : "#ffffff") : c;
      ctx.beginPath(); ctx.arc(...p1, r.place === 1 ? Math.max(2.4, wide * 0.62) : Math.max(1.6, wide * 0.36), 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const l of [...p.courses].reverse()) {
    const c = tint(l.color);
    const strong = l.rank <= 3;
    // A race that was missed or not finished breaks the line.
    const known = l.q.flatMap((v, i) => (v == null ? [] : [i]));
    ctx.strokeStyle = c;
    const spans: [number, number][] = [];
    // So does the winter between two seasons.
    const begins = new Set(p.arcs.map((x) => x.from));
    for (const i of known) { const last = spans.at(-1); if (last && i - last[1] <= 1 && !begins.has(i)) last[1] = i; else spans.push([i, i]); }
    for (const [from, to] of spans) {
      if (!paper && strong) { ctx.globalAlpha = l.rank === 1 ? 0.24 : 0.12; ctx.lineWidth = l.rank === 1 ? 15 : 9; trail(l.q, 1, from, to); ctx.stroke(); }
      ctx.globalAlpha = l.rank === 1 ? 1 : strong ? 0.8 : paper ? 0.45 : 0.34;
      ctx.lineWidth = l.rank === 1 ? 4.4 : strong ? 2.6 : 1.3;
      trail(l.q, 1, from, to);
      ctx.stroke();
    }
    if (l.rank === 1) {
      ctx.lineWidth = 0.9;
      for (const [from, to] of spans) for (let k = 1; k < 26; k++) { ctx.globalAlpha = 0.03 + 0.13 * (k / 26) ** 2; trail(l.q, k / 26, from, to); ctx.stroke(); }
    }
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;

  // The rim: seasons of a career, races of a season.
  const curved = (text: string, a: number, r: number, font: string, colour: string) => {
    ctx.save();
    const under = Math.sin(a) > 0.2;
    ctx.translate(...xy(a, r + (under ? 9 : 0)));
    ctx.rotate(a + (under ? -Math.PI / 2 : Math.PI / 2));
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.textAlign = "center";
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  for (const s of p.arcs) {
    const [a, b] = [mid[s.from] - half * 0.8, mid[s.to] + half * 0.8];
    ctx.globalAlpha = Math.min(1, out(s.from) + 0.001);
    ctx.strokeStyle = s.champion ? (paper ? "#9a6b00" : GOLD) : mute;
    ctx.lineWidth = s.champion ? 4 : 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, r1 + (seal ? 14 : 20), a, b); ctx.stroke();
    if (!seal && (b - a) * r1 > 60) curved(`${s.label}${s.place != null ? `  P${s.place}` : ""}`, (a + b) / 2, r1 + 34, `700 19px ${ink.mono}`, s.champion ? (paper ? "#7a5400" : GOLD) : mute);
  }
  if (!seal && p.kind === "season" && arc > 26) p.slots.forEach((s, i) => { ctx.globalAlpha = out(i); curved(s.code, mid[i], r1 + 24, `700 ${Math.min(17, arc * 0.36)}px ${ink.mono}`, at === i ? fg : mute); });
  if (at >= 0) { ctx.globalAlpha = 0.9; ctx.strokeStyle = fg; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(...xy(mid[at], r0)); ctx.lineTo(...xy(mid[at], r1 + 12)); ctx.stroke(); }
  ctx.globalAlpha = 1;

  // The middle.
  const wideFont = (weight: number, px: number) => { ctx.font = `${weight} ${px}px ${ink.sans}`; if ("fontStretch" in ctx) (ctx as { fontStretch: string }).fontStretch = "expanded"; };
  const fit = (text: string, weight: number, px: number, room: number) => { let q = px; for (wideFont(weight, q); q > 14 && ctx.measureText(text).width > room; q -= 1) wideFont(weight, q); return q; };
  ctx.textAlign = "center";
  ctx.fillStyle = fg;
  const big = fit(p.centre.value, 800, r0 * 0.78, r0 * 1.35);
  ctx.fillText(p.centre.value, cx, cy + big * 0.24);
  if ("fontStretch" in ctx) (ctx as { fontStretch: string }).fontStretch = "normal";
  ctx.font = `500 ${Math.max(14, r0 * 0.15)}px ${ink.mono}`;
  ctx.fillStyle = mute;
  ctx.fillText(p.centre.label, cx, cy + big * 0.24 + r0 * 0.25);

  if (seal) return ctx.restore();

  // The words below, or on the left.
  ctx.textAlign = "left";
  const room = f.right - f.left;
  const words = p.title.split(" ");
  const lines = f.wide && words.length > 1 ? [words.slice(0, -1).join(" "), words.at(-1)!] : [p.title];
  const size = Math.min(...lines.map((l) => fit(l, 850, p.kind === "season" ? 200 : p.kind === "career" ? 150 : f.wide ? 128 : 118, room)));
  const cols = p.figures.length > 5 && f.wide ? 3 : p.figures.length;
  const rows = Math.ceil(p.figures.length / cols);
  const rowH = 74;
  const figY = f.base - 52 - (rows - 1) * rowH;
  const subY = figY - 78;
  const nameY = subY - 40;
  ctx.fillStyle = fg;
  wideFont(850, size);
  lines.forEach((l, i) => ctx.fillText(l, f.left - size * 0.04, nameY - (lines.length - 1 - i) * size * 0.98));
  if ("fontStretch" in ctx) (ctx as { fontStretch: string }).fontStretch = "normal";
  ctx.fillStyle = main;
  ctx.fillRect(f.left, nameY - (lines.length - 1) * size * 0.98 - size * 0.98, 56, 6);
  ctx.fillStyle = mute;
  let small = 23;
  for (ctx.font = `500 ${small}px ${ink.sans}`; small > 15 && ctx.measureText(p.sub).width > room; small--) ctx.font = `500 ${small}px ${ink.sans}`;
  let sub = p.sub;
  while (sub.length > 8 && ctx.measureText(sub).width > room) sub = `${sub.slice(0, -2).trimEnd()}…`;
  ctx.fillText(sub, f.left, subY);
  p.figures.forEach(([label, value], i) => {
    const x = f.left + ((i % cols) * room) / cols;
    const y = figY + Math.floor(i / cols) * rowH;
    ctx.fillStyle = mute;
    ctx.font = `500 16px ${ink.mono}`;
    let t = label;
    while (t.length > 3 && ctx.measureText(t).width > room / cols - 12) t = `${t.slice(0, -2)}…`;
    ctx.fillText(t, x, y - 34);
    ctx.fillStyle = fg;
    ctx.font = `700 30px ${ink.mono}`;
    ctx.fillText(value, x, y);
  });
  // The name of the application is written as in its bar.
  const y = f.base;
  let x = f.left;
  const put = (text: string, font: string, colour: string) => { ctx.font = font; ctx.fillStyle = colour; ctx.fillText(text, x, y); x += ctx.measureText(text).width; };
  put("BELACIK", `italic 800 17px ${ink.cut}`, fg);
  put(".COM ", `italic 400 17px ${ink.cut}`, fg);
  put("Fusion", `700 17px ${ink.sans}`, paper ? "#a3278f" : "#e056c8");
  ctx.textAlign = "right";
  ctx.font = `400 15px ${ink.sans}`;
  ctx.fillStyle = mute;
  if (x + 40 + ctx.measureText(p.foot).width < f.right) ctx.fillText(p.foot, f.right, y);
  ctx.restore();
}
