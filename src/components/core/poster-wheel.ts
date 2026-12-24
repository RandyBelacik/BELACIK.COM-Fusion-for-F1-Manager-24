import type { PosterData } from "@/lib/core/poster";
import { alpha, clamp, TAU } from "@/components/stage/light";
import { face, flat, glow, lit, mono, type Box, type Press } from "./poster-kit";
import type { Hit } from "./poster-designs";

/** Angle of the middle of a slot: clockwise from the top, with a gap between seasons and one at the top. */
function anglesOf(p: PosterData): { mid: number[]; half: number } {
  const breaks = p.arcs.length > 1 ? p.arcs.length : 0;
  const gap = Math.min(0.09, 0.5 / Math.max(1, breaks));
  const open = breaks ? breaks * gap : p.kind === "season" || p.kind === "race" ? 0.34 : 0.2;
  const each = (TAU - open) / Math.max(1, p.slots.length);
  const at = p.slots.map((_, i) => (breaks ? p.arcs.findIndex((a) => i >= a.from && i <= a.to) : 0));
  return { mid: p.slots.map((_, i) => -Math.PI / 2 + (breaks ? gap / 2 + at[i] * gap : open / 2) + (i + 0.5) * each), half: each / 2 };
}

/** Every race around one middle. `seal`: a small picture without words at the rim. */
export function wheel(k: Press, art: Box, seal = false): Hit {
  const { c: ctx, p, u, ink, grow, at } = k;
  const paper = ink.paper;
  const rim = seal ? 0.86 : p.arcs.length > 1 || p.kind === "season" || p.kind === "race" ? 0.84 : 0.88;
  const r1 = (Math.min(art.right - art.left, art.base - art.top) / 2) * rim;
  const [cx, cy] = [(art.left + art.right) / 2, (art.top + art.base) / 2];
  const r0 = r1 * 0.31;
  // Strokes follow the size of the wheel, not of the sheet.
  const s = r1 / 416;
  const { mid, half } = anglesOf(p);
  const xy = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  const n = p.slots.length;
  /** How far a slot has come out. They follow each other round. */
  const out = (i: number) => { const t = clamp((grow * 1.35 * n - i) / Math.max(1, n * 0.35)); return 1 - (1 - t) ** 3; };
  const far = (q: number | null) => r0 + (r1 - r0) * (q == null ? 0.02 : 0.08 + 0.92 * q);
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.textBaseline = "alphabetic";
  glow(k, cx, cy, r1 * (seal ? 1.15 : 1.75), k.main, 0.26 * Math.min(1, grow * 2));
  lit(k);

  // Rings of the places: first, tenth, last.
  ctx.globalAlpha = 1; ctx.lineWidth = s; ctx.strokeStyle = ink.line;
  for (const q of [1, 0.55, 0]) { ctx.beginPath(); ctx.arc(cx, cy, far(q), 0, TAU); ctx.stroke(); }

  /** Smooth line through places at the angles, cut where a season ends. */
  const trail = (q: (number | null)[], part: number, from: number, to: number) => {
    const steps = 8;
    const v = (i: number) => { const j = clamp(i, from, to); return (far(q[j]) - r0) * out(j); };
    ctx.beginPath();
    for (let i = from; i <= to; i++)
      for (let j = i === from ? -steps / 2 : 0; j < (i === to ? steps / 2 + 1 : steps); j++) {
        const t = j / steps;
        const [a, b] = t < 0 ? [v(i), v(i)] : [v(i), v(i + 1)];
        const e = t < 0 ? 0 : t * t * (3 - 2 * t);
        const next = i < to ? mid[i + 1] : mid[i] + half * 2;
        const [x, y] = xy(mid[i] + (next - mid[i]) * t, r0 + (a + (b - a) * e) * part);
        if (i === from && j === -steps / 2) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
  };
  const table = p.kind === "season" || p.kind === "career";
  if (!table) {
    // The best car of each race makes the outline; the lines inside are the same outline on its way there.
    const best = p.slots.map((_, i) => { const l = p.rays.filter((r) => r.slot === i && r.q != null).map((r) => r.q!); return l.length ? Math.max(...l) : null; });
    const parts = p.arcs.length ? p.arcs : [{ from: 0, to: n - 1 }];
    const WAVES = seal ? 12 : 30;
    const hue = ctx.createConicGradient(-Math.PI / 2, cx, cy);
    mid.forEach((a, i) => hue.addColorStop(clamp((a + Math.PI / 2) / TAU), k.hue(p.rays.find((r) => r.slot === i)?.color)));
    ctx.strokeStyle = hue;
    for (const { from, to } of parts) {
      for (let i = 1; i <= WAVES; i++) {
        const t = i / WAVES;
        ctx.globalAlpha = (paper ? 0.1 : 0.08) + 0.24 * t * t;
        ctx.lineWidth = (i === WAVES ? 2.2 : seal ? 1.2 : 1) * s;
        trail(best, t ** 0.86, from, to);
        ctx.stroke();
      }
      if (!paper) { ctx.globalAlpha = 0.1; ctx.lineWidth = 11 * s; trail(best, 1, from, to); ctx.stroke(); }
    }
  }
  // One ray for each car and race.
  const cars = Math.max(1, ...Map.groupBy(p.rays, (r) => r.slot).values().map((l) => l.length));
  const seen = new Map<number, number>();
  const arc = half * 2 * r1;
  for (const r of p.rays) {
    const j = seen.get(r.slot) ?? 0;
    seen.set(r.slot, j + 1);
    const g = out(r.slot);
    if (g <= 0) continue;
    const col = k.hue(r.color);
    const a = mid[r.slot] + (cars > 1 ? ((j + 0.5) / cars - 0.5) * half * 1.1 : 0);
    if (r.q == null) {
      ctx.globalAlpha = g; ctx.strokeStyle = k.bad; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(...xy(a, r0 - 18 * s)); ctx.lineTo(...xy(a, r0 - 8 * s)); ctx.stroke();
      continue;
    }
    const tip = r0 + (far(r.q) - r0) * g;
    const wide = clamp((arc * 0.34) / cars, 1.4 * s, 9 * s);
    const [p0, p1] = [xy(a, p.courses.length ? far(0.96) : r0), xy(a, tip)];
    const podium = r.place != null && r.place <= 3;
    const fade = ctx.createLinearGradient(...p0, ...p1);
    fade.addColorStop(0, alpha(col, 0)); fade.addColorStop(1, alpha(col, r.place === 1 ? 1 : podium ? 0.85 : 0.55));
    const dim = at < 0 || at === r.slot ? 1 : 0.35;
    ctx.strokeStyle = fade;
    const line = (w: number, o: number) => { ctx.globalAlpha = o * dim; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...p0); ctx.lineTo(...p1); ctx.stroke(); };
    if (!paper && podium) line(wide * 3.2, 0.3);
    line(r.place === 1 ? wide : podium ? wide * 0.7 : wide * 0.4, 1);
    if (podium) {
      glow(k, ...p1, wide * (r.place === 1 ? 5 : 2.6), col, (r.place === 1 ? 0.9 : 0.4) * dim);
      ctx.fillStyle = r.place === 1 && !paper ? k.hot : col;
      ctx.beginPath(); ctx.arc(...p1, r.place === 1 ? Math.max(2.4 * s, wide * 0.62) : Math.max(1.6 * s, wide * 0.36), 0, TAU); ctx.fill();
    }
  }
  // Between two seasons a line breaks, and so it does where a race was missed or not finished.
  const begins = new Set(p.arcs.map((x) => x.from));
  for (const l of [...p.courses].reverse()) {
    const [first, strong] = [l.rank === 1, l.rank <= 3];
    ctx.strokeStyle = k.hue(l.color);
    const spans: [number, number][] = [];
    l.q.forEach((v, i) => { if (v == null) return; const last = spans.at(-1); if (last && i - last[1] <= 1 && !begins.has(i)) last[1] = i; else spans.push([i, i]); });
    for (const [from, to] of spans) {
      if (!paper && strong) { ctx.globalAlpha = first ? 0.24 : 0.12; ctx.lineWidth = (first ? 15 : 9) * s; trail(l.q, 1, from, to); ctx.stroke(); }
      ctx.globalAlpha = first ? 1 : strong ? 0.8 : paper ? 0.45 : 0.34;
      ctx.lineWidth = (first ? 4.4 : strong ? 2.6 : 1.3) * s;
      trail(l.q, 1, from, to);
      ctx.stroke();
    }
    if (first) { ctx.lineWidth = 0.9 * s; for (const [from, to] of spans) for (let i = 1; i < 26; i++) { ctx.globalAlpha = 0.03 + 0.13 * (i / 26) ** 2; trail(l.q, i / 26, from, to); ctx.stroke(); } }
  }
  flat(k);

  // The rim: seasons of a career, races of a season, cars of a race.
  const curved = (text: string, a: number, r: number, size: number, colour: string) => {
    ctx.save();
    const under = Math.sin(a) > 0.2;
    ctx.translate(...xy(a, r + (under ? size * 0.5 : 0)));
    ctx.rotate(a + (under ? -Math.PI / 2 : Math.PI / 2));
    mono(k, size, 700); ctx.fillStyle = colour; ctx.textAlign = "center"; ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  for (const x of p.arcs) {
    const [a, b] = [mid[x.from] - half * 0.8, mid[x.to] + half * 0.8];
    ctx.globalAlpha = out(x.from);
    ctx.strokeStyle = x.champion ? ink.gold : ink.mute; ctx.lineWidth = (x.champion ? 4 : 1.5) * s;
    ctx.beginPath(); ctx.arc(cx, cy, r1 + (seal ? 14 : 20) * s, a, b); ctx.stroke();
    if (!seal && (b - a) * r1 > 60 * u) curved(`${x.label}${x.place != null ? `  P${x.place}` : ""}`, (a + b) / 2, r1 + 34 * s, 19 * s, x.champion ? ink.gold : ink.mute);
  }
  if (!seal && (p.kind === "season" || p.kind === "race") && arc > 26 * s) p.slots.forEach((x, i) => { ctx.globalAlpha = out(i); curved(x.code, mid[i], r1 + 24 * s, Math.min(17 * s, arc * 0.36), at === i ? ink.fg : ink.mute); });
  if (at >= 0) { ctx.globalAlpha = 0.9; ctx.strokeStyle = ink.fg; ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.moveTo(...xy(mid[at], r0)); ctx.lineTo(...xy(mid[at], r1 + 12 * s)); ctx.stroke(); }

  // The middle.
  flat(k);
  face(k, 800, 100);
  const big = Math.min(r0 * 0.78, ((r0 * 1.35) / Math.max(1, ctx.measureText(p.centre.value).width)) * 100);
  face(k, 800, big); ctx.textAlign = "center"; ctx.fillStyle = ink.fg; ctx.fillText(p.centre.value, cx, cy + big * 0.24);
  mono(k, Math.max(seal ? 14 : 12 * s, r0 * 0.15)); ctx.fillStyle = ink.mute; ctx.fillText(p.centre.label, cx, cy + big * 0.24 + r0 * 0.25);
  ctx.textAlign = "left";
  return (x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    if (d < r1 * 0.24 || d > r1 * 1.2) return -1;
    const a = Math.atan2(y - cy, x - cx);
    return mid.findIndex((m) => Math.abs(((a - m + Math.PI * 5) % TAU) - Math.PI) <= half);
  };
}
