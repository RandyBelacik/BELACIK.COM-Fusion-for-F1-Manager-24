import { crowdOf, type Climb, type Course, type fightOf } from "@/lib/core/poster";
import { fmtCell } from "@/lib/core/model";
import { alpha, clamp, mix, out, outline, smooth, TAU, tube, turn } from "@/components/stage/light";
import { face, flat, glow, lit, mono, tag, type Box, type Press } from "./poster-kit";

/** Which slot of the poster stands at a point of the picture, or -1. */
export type Hit = (x: number, y: number) => number;
export type More = { crowd?: ReturnType<typeof crowdOf>; fight?: ReturnType<typeof fightOf>; climb?: { lines: Climb[]; rounds: number } };

const outlines = new Map<string, ReturnType<typeof outline>>();
const lineOf = (path: string) => outlines.get(path) ?? (outlines.set(path, outline(path)), outlines.get(path)!);
export const isMany = (k: Press) => k.p.kind === "season" || k.p.kind === "career";
const many = isMany;
/** The best result at every race: of the two cars of a constructor the better one. */
export const bestAt = (k: Press) => k.p.slots.map((_, i) => { const l = k.p.rays.filter((r) => r.slot === i); return l.length ? l.reduce((a, b) => ((b.q ?? -1) > (a.q ?? -1) ? b : a)) : null; });

/** Storeys of the towers: places it was ahead of, or the wins its winner had by then. */
export function storeys(k: Press) {
  const wins = new Map<number, number>();
  const field = Math.max(20, ...k.p.rays.map((r) => r.place ?? 0));
  return k.p.rays.map((r) => {
    if (many(k)) { const n = (wins.get(r.who) ?? 0) + 1; wins.set(r.who, n); return n; }
    return r.place == null ? 0 : field - r.place + 1;
  });
}

/** Races as towers on the rim of a dark world; the words stand in its night. */
export function city(k: Press, art: Box): Hit {
  const { c, w, h, p, u, ink } = k;
  const n = p.slots.length;
  const cx = (art.left + art.right) / 2;
  const spread = k.wide ? 0.26 : 0.36;
  // They lean outwards: the rim is as wide as lets the last roof on either side still stand in the picture.
  let [half, foot, high] = [(art.right - art.left) / 2, 0, 0];
  for (let i = 0; i < 5; i++) { foot = art.base - half * Math.tan(spread / 2) - (p.arcs.length > 1 ? 44 : 26) * u; high = foot - art.top - 60 * u; half = Math.min((art.right - art.left) / 2, w / 2 - 34 * u - high * Math.sin(spread) * 0.94); }
  const R = half / Math.sin(spread);
  const cy = foot + R;
  const breaks = p.arcs.length > 1 ? p.arcs.length - 1 : 0;
  const gap = Math.min(0.03, 0.12 / Math.max(1, breaks));
  const each = (spread * 2 - gap * breaks) / n;
  const angle = (i: number) => -spread + (i + 0.5) * each + (breaks ? p.arcs.findIndex((a) => i >= a.from && i <= a.to) * gap : 0);
  const count = storeys(k);
  const most = Math.max(many(k) ? 8 : 20, ...count);
  const at = (a: number, r: number): [number, number] => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];

  // The world: a rim that glows where it is turned to the light, and nothing below it.
  flat(k);
  if (k.ground !== "colour") {
    const air = c.createRadialGradient(cx, cy, R * 0.985, cx, cy, R + high * 1.05);
    air.addColorStop(0, alpha(k.main, ink.paper ? 0.2 : 0.34)); air.addColorStop(0.12, alpha(k.main, ink.paper ? 0.09 : 0.14)); air.addColorStop(0.5, alpha(k.main, 0.035)); air.addColorStop(1, alpha(k.main, 0));
    c.fillStyle = air; c.fillRect(0, 0, w, h);
  }
  const cars = Math.max(1, ...Map.groupBy(p.rays, (r) => r.slot).values().map((l) => l.length));
  const seen = new Map<number, number>();
  const step = high / most;
  const last = new Map<number, number>();
  p.rays.forEach((r, i) => { last.set(r.who, i); });
  p.rays.forEach((r, i) => {
    const j = seen.get(r.slot) ?? 0;
    seen.set(r.slot, j + 1);
    const g = out(turn(k.grow, r.slot, n, 0.35));
    if (g <= 0) return;
    const a = angle(r.slot);
    const full = each * R * (cars > 1 ? 0.78 / cars : 0.66);
    const x = cars > 1 ? ((j + 0.5) / cars - 0.5) * each * R * 0.86 : 0;
    const col = k.hue(r.color);
    const tall = count[i] * step * g;
    const dim = k.at >= 0 && k.at !== r.slot;
    c.save();
    c.translate(...at(a, R)); c.rotate(a);
    if (!count[i]) { flat(k); c.globalAlpha = g * (dim ? 0.3 : 1); c.strokeStyle = k.bad; c.lineWidth = 2.4 * u; const s = Math.min(6 * u, full * 0.4); c.beginPath(); c.moveTo(x - s, -s * 2.4); c.lineTo(x + s, -s * 0.4); c.moveTo(x + s, -s * 2.4); c.lineTo(x - s, -s * 0.4); c.stroke(); c.restore(); return; }
    const win = r.place === 1 && !many(k);
    const strong = win || many(k) ? 1 : r.place! <= 3 ? 0.86 : r.place! <= 10 ? 0.55 : 0.34;
    lit(k);
    c.globalAlpha = dim ? 0.28 : 1;
    const body = c.createLinearGradient(0, 0, 0, -tall);
    body.addColorStop(0, alpha(col, 0.05)); body.addColorStop(0.55, alpha(col, 0.42 * strong)); body.addColorStop(1, alpha(col, strong));
    c.fillStyle = body; c.fillRect(x - full / 2, -tall, full, tall);
    // One side turned away from the light.
    flat(k); c.globalAlpha = dim ? 0.28 : 1;
    if (full > 7 * u) { c.fillStyle = alpha(ink.bg, 0.42); c.fillRect(x + full * 0.16, -tall, full * 0.34, tall); }
    if (step > 5 * u) { c.fillStyle = alpha(ink.bg, 0.8); for (let s = 1; s <= count[i] * g; s++) c.fillRect(x - full / 2 - 0.5, -s * step - 0.5, full + 1, Math.max(1, Math.min(2.6 * u, step * 0.14))); }
    lit(k);
    if (win || (many(k) && last.get(r.who) === i && count[i] > 1)) {
      const beam = c.createLinearGradient(0, -tall, 0, -tall - high * 0.5);
      beam.addColorStop(0, alpha(k.hot, 0.7 * g)); beam.addColorStop(0.3, alpha(col, 0.26 * g)); beam.addColorStop(1, alpha(col, 0));
      c.fillStyle = beam; c.fillRect(x - 1.1 * u, -tall - high * 0.5, 2.2 * u, high * 0.5);
      glow(k, x, -tall, Math.max(20 * u, full * 1.6), col, 0.62 * (dim ? 0.3 : 1));
    }
    flat(k); c.globalAlpha = (dim ? 0.3 : 1) * (win ? 1 : strong); c.fillStyle = win ? k.hot : col;
    c.fillRect(x - full / 2, -tall, full, Math.max(2 * u, Math.min(5 * u, full * 0.2)));
    c.restore();
  });
  // The rim hides the feet of the towers.
  flat(k);
  const night = c.createLinearGradient(0, foot, 0, h);
  night.addColorStop(0, ink.bg); night.addColorStop(1, ink.bg);
  c.fillStyle = night; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
  if (!ink.paper) { const under = c.createRadialGradient(cx, cy, R - 120 * u, cx, cy, R); under.addColorStop(0, alpha(k.main, 0)); under.addColorStop(1, alpha(k.main, k.ground === "colour" ? 0 : 0.16)); c.save(); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.clip(); c.fillStyle = under; c.fillRect(0, foot, w, h - foot); c.restore(); }
  lit(k);
  const rim = c.createLinearGradient(0, 0, w, 0);
  rim.addColorStop(0, alpha(k.main, 0.05)); rim.addColorStop(0.5, k.hot); rim.addColorStop(1, alpha(k.main, 0.05));
  if (!ink.paper) { c.strokeStyle = alpha(k.main, 0.35); c.lineWidth = 8 * u; c.globalAlpha = 0.5; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2 - spread * 1.5, -Math.PI / 2 + spread * 1.5); c.stroke(); }
  c.globalAlpha = 1; c.strokeStyle = rim; c.lineWidth = 1.8 * u; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2 - spread * 1.5, -Math.PI / 2 + spread * 1.5); c.stroke();
  // Seasons below the rim, and in a season who won most over their last tower.
  const curved = (text: string, a: number, r: number, color: string, size: number) => { c.save(); flat(k); c.translate(...at(a, r)); c.rotate(a); mono(k, size * u, 700); c.textAlign = "center"; c.fillStyle = color; c.globalAlpha = smooth(k.grow * 2); c.fillText(text, 0, 0); c.restore(); };
  if (p.arcs.length > 1) for (const s of p.arcs) {
    const [a, b] = [angle(s.from) - each * 0.4, angle(s.to) + each * 0.4];
    flat(k); c.globalAlpha = smooth(k.grow * 2); c.strokeStyle = s.champion ? ink.gold : ink.mute; c.lineWidth = (s.champion ? 4 : 1.4) * u;
    c.beginPath(); c.arc(cx, cy, R - 12 * u, a - Math.PI / 2, b - Math.PI / 2); c.stroke();
    if ((b - a) * R > 70 * u) curved(`${s.label}${s.place != null && (b - a) * R > 110 * u ? `  P${s.place}` : ""}`, (a + b) / 2, R - 36 * u, s.champion ? ink.gold : ink.mute, 17);
  }
  if (p.kind === "race") p.slots.forEach((s, i) => curved(s.code, angle(i), R - 26 * u, k.at === i ? ink.fg : ink.mute, Math.min(15, (each * R) / u / 3)));
  if (many(k)) {
    const said: [number, number, number][] = [];
    for (const [who, i] of [...last].sort((a, b) => count[b[1]] - count[a[1]]).slice(0, 5)) {
      if (count[i] < 2) continue;
      const r = p.rays[i];
      const [x, y] = at(angle(r.slot), R + count[i] * step + 22 * u);
      const text = `${r.short} ${count[i]}`;
      mono(k, 19 * u, 700);
      const wide = c.measureText(text).width;
      const px = clamp(x, art.left + wide / 2, art.right - wide / 2);
      if (said.some(([sx, sy, sw]) => Math.abs(sx - px) < (sw + wide) / 2 + 10 * u && Math.abs(sy - y) < 26 * u)) continue;
      said.push([px, y, wide]); void who;
      tag(k, text, px, y, { size: 19, a: smooth(k.grow * 3 - 2) });
    }
  }
  return (x, y) => { const d = Math.hypot(x - cx, y - cy); if (d < R - 40 * u || d > R + high + 60 * u) return -1; const a = Math.atan2(x - cx, cy - y); return p.slots.findIndex((_, i) => Math.abs(a - angle(i)) <= each / 2); };
}

/** Splits a name into lines of letters that fill a box, each as wide as the box. */
function set(k: Press, title: string, room: number, high: number) {
  const { c } = k;
  const STRETCH: CanvasFontStretch[] = ["condensed", "semi-condensed", "normal", "semi-expanded", "expanded"];
  const text = title.toUpperCase();
  const words = text.split(/\s+/);
  // A name of several words is broken between them; a single one wherever the letters come out best.
  const long = words.join("");
  const options: [string[], number][] = [[words, 0]];
  for (let n = 1; n <= Math.min(5, long.length); n++) options.push([Array.from({ length: n }, (_, i) => long.slice(Math.round((i * long.length) / n), Math.round(((i + 1) * long.length) / n))), words.length > 1 ? 1.2 : 0]);
  const gap = 26 * k.u;
  let best: { lines: { text: string; stretch: CanvasFontStretch; size: number; sx: number; cap: number }[]; score: number } | null = null;
  for (const [lines, more] of options) {
    const cap = (high - gap * (lines.length - 1)) / lines.length;
    const size = cap / 0.7;
    let score = more;
    const done = lines.map((t) => {
      const l = STRETCH.map((stretch) => { face(k, 900, size, stretch); const w = c.measureText(t).width || 1; return { text: t, stretch, size, sx: room / w, cap }; }).sort((a, b) => Math.abs(Math.log(a.sx)) - Math.abs(Math.log(b.sx)))[0];
      score += Math.abs(Math.log(l.sx)) * (l.sx > 1 ? 1 : 1.5) / lines.length;
      return l;
    });
    if (!best || score < best.score) best = { lines: done, score };
  }
  return { lines: best!.lines, gap };
}
let veil: HTMLCanvasElement | null = null;
const drawn = new Map<string, HTMLCanvasElement>();
/** A part of the picture that is the same in every frame, drawn once. Those of a large print are let go at once. */
function once(name: string, [w, h]: [number, number], draw: (x: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const key = `${name} ${w} ${h}`;
  const known = drawn.get(key);
  if (known) return known;
  const el = document.createElement("canvas");
  [el.width, el.height] = [w, h];
  draw(el.getContext("2d")!);
  if (w * h > 8e6) return el;
  if (drawn.size > 3) drawn.delete(drawn.keys().next().value!);
  drawn.set(key, el);
  return el;
}
/** The name itself, its letters filled with races: read from left to right and line by line, like a text. */
export function letters(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const title = p.word;
  const room = art.right - art.left;
  // Letters keep a shape that can be read: a name of one short line does not fill a high room.
  const high = Math.min(art.base - art.top, room * (title.length <= 4 && p.kind !== "career" ? 0.95 : 1.15));
  const top = art.top + (art.base - art.top - high) / 2;
  const { lines, gap } = set(k, title, room, high);
  const n = p.slots.length;
  const m = lines.length;
  const y = (i: number) => top + i * (lines[0].cap + gap);
  const cap = lines[0].cap;
  const per = n / m;
  const best = p.slots.map((_, i) => { const l = p.rays.filter((r) => r.slot === i); return l.length ? l.reduce((a, b) => ((b.q ?? -1) > (a.q ?? -1) ? b : a)) : null; });
  const write = (x: CanvasRenderingContext2D) => lines.forEach((l, i) => {
    x.save(); x.font = `900 ${l.size}px ${ink.sans}`; x.fontStretch = l.stretch; x.textAlign = "left"; x.textBaseline = "alphabetic";
    const box = x.measureText(l.text);
    const wide = box.actualBoundingBoxRight + box.actualBoundingBoxLeft || box.width;
    const tall = box.actualBoundingBoxAscent || l.cap;
    x.translate(art.left, y(i) + cap); x.scale(room / wide, cap / tall); x.fillText(l.text, box.actualBoundingBoxLeft, 0); x.restore();
  });
  const [px, py] = [c.canvas.width, c.canvas.height];
  veil ??= document.createElement("canvas");
  if (veil.width !== px || veil.height !== py) [veil.width, veil.height] = [px, py];
  const v = veil.getContext("2d")!;
  v.setTransform(1, 0, 0, 1, 0, 0); v.globalCompositeOperation = "source-over"; v.globalAlpha = 1; v.clearRect(0, 0, px, py);
  v.setTransform(c.getTransform());
  // A quiet body, so that the letters are whole where a race went badly.
  v.fillStyle = alpha(ink.fg, k.ground === "colour" ? 0.16 : ink.paper ? 0.12 : 0.09); v.fillRect(art.left, top - 4 * u, room, high + 8 * u);
  best.forEach((r, i) => {
    const row = Math.min(m - 1, Math.floor(i / per));
    const from = art.left + ((i - row * per) / per) * room;
    const wide = room / per;
    // A slot can begin in one line and end in the next: it is drawn in both.
    const draw = (x0: number, base: number) => {
      if (!r) return;
      const g = out(turn(k.grow, i, n, 0.3));
      const q = many(k) || p.kind === "race" ? 1 : (r.q ?? 0);
      const strong = many(k) ? 0.92 : p.kind === "race" ? 0.35 + 0.65 * (r.q ?? 0) : r.place === 1 ? 1 : r.place != null && r.place <= 3 ? 0.9 : 0.62;
      const tall = Math.max(0.03, r.q == null ? 0.03 : 0.12 + 0.88 * q) * cap * g;
      const col = r.q == null ? k.bad : k.hue(r.color);
      const f = v.createLinearGradient(0, base, 0, base - tall);
      const win = r.place === 1 && !many(k) && p.kind !== "race";
      f.addColorStop(0, alpha(col, strong * 0.42)); f.addColorStop(0.7, alpha(col, strong)); f.addColorStop(1, alpha(win ? k.hot : col, strong));
      v.globalAlpha = k.at >= 0 && k.at !== i ? 0.3 : 1;
      v.fillStyle = f; v.fillRect(x0 + wide * 0.07, base - tall, wide * 0.86, tall);
      if (win) { v.fillStyle = k.hot; v.globalAlpha *= 0.85; v.fillRect(x0 + wide * 0.28, base - tall, wide * 0.44, tall); }
    };
    draw(from, y(row) + cap);
    if (from + wide > art.right + 1 && row + 1 < m) draw(from - room, y(row + 1) + cap);
  });
  v.globalAlpha = 1; v.globalCompositeOperation = "destination-in";
  // Everything but the letters is taken away in one step.
  const mask = once(`letters ${title} ${JSON.stringify(art)}`, [px, py], (x) => { x.setTransform(c.getTransform()); x.fillStyle = "#000"; write(x); });
  v.setTransform(1, 0, 0, 1, 0, 0); v.drawImage(mask, 0, 0);
  glow(k, (art.left + art.right) / 2, top + high / 2, room * 0.8, k.main, 0.16);
  flat(k); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(veil, 0, 0); c.restore();
  return (mx, my) => { if (mx < art.left || mx > art.right) return -1; const row = lines.findIndex((_, i) => my >= y(i) && my <= y(i) + cap); return row < 0 ? -1 : Math.min(n - 1, Math.floor((row + (mx - art.left) / room) * per)); };
}

/** Lines around a path, each one `n`th of the way to the edge of the picture further out. */
function contours(k: Press, name: string, line: Path2D, n: number): HTMLCanvasElement {
  const { c, u, ink } = k;
  return once(`contours ${name} ${k.main} ${k.ground} ${n}`, [c.canvas.width, c.canvas.height], (x) => {
    x.setTransform(c.getTransform()); x.lineJoin = "round"; x.lineCap = "round";
    const gap = Math.max(5 * u, (Math.max(k.w, k.h) * 0.42) / Math.max(1, n));
    for (let i = n; i > 0; i--) {
      const t = i / n;
      // The wider stroke leaves its edge, the narrower one takes away what is inside of it.
      x.globalCompositeOperation = "source-over"; x.strokeStyle = alpha(k.main, (ink.paper ? 0.5 : 0.62) * (1 - t) ** 1.5 + 0.05); x.lineWidth = (i * gap + 0.6 * u) * 2; x.stroke(line);
      x.globalCompositeOperation = "destination-out"; x.strokeStyle = "#000"; x.lineWidth = (i * gap - 0.6 * u) * 2; x.stroke(line);
    }
  });
}

/** One race: its circuit with a line for every lap around it, and the cars where they were at the flag. */
function track(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const o = lineOf(p.slots[0].path);
  const race = p.race!;
  const [ow, oh] = [o.to[0] - o.from[0], o.to[1] - o.from[1]];
  const pad = 74 * u;
  const z = Math.min((art.right - art.left - pad * 2) / ow, (art.base - art.top - pad * 2) / oh);
  const [mx, my] = [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2];
  const [cx, cy] = [(art.left + art.right) / 2, (art.top + art.base) / 2];
  const on = ([x, y]: [number, number]): [number, number] => [cx + (x - mx) * z, cy + (y - my) * z];
  const path = (till: number) => () => o.p.slice(0, Math.max(2, Math.ceil(o.p.length * till))).forEach((q, i) => { const [x, y] = on(q); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  glow(k, cx, cy, Math.max(ow, oh) * z * 0.95, k.main, 0.2 * smooth(k.grow * 2));
  // One line for each lap, at the same distance from the circuit all around it, as on a map of heights.
  const round = new Path2D();
  o.p.forEach((q, i) => { const [x, y] = on(q); if (i) round.lineTo(x, y); else round.moveTo(x, y); });
  round.closePath();
  const rings = contours(k, `${p.slots[0].path} ${cx} ${cy} ${z}`, round, race.laps);
  flat(k); c.globalAlpha = smooth(k.grow * 1.6 - 0.2); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(rings, 0, 0); c.restore();
  lit(k);
  const g = smooth(k.grow * 1.3);
  tube(k, path(g), k.main, 9 * u, 1, k.hot);
  if (k.ground !== "colour" && !ink.paper) { c.globalAlpha = 0.1; c.strokeStyle = k.main; c.lineWidth = 46 * u; c.beginPath(); path(g)(); c.stroke(); }
  const come = smooth(k.grow * 2.4 - 1.4);
  // The line.
  const [a, b] = [on(o.at(0)), on(o.at(0.004))];
  const dir = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
  flat(k); c.globalAlpha = come; c.strokeStyle = k.hot; c.lineWidth = 4 * u; c.beginPath(); c.moveTo(a[0] - Math.cos(dir) * 20 * u, a[1] - Math.sin(dir) * 20 * u); c.lineTo(a[0] + Math.cos(dir) * 20 * u, a[1] + Math.sin(dir) * 20 * u); c.stroke();
  const spots = race.cars.flatMap((car, i) => (car.back == null || car.back >= 1 ? [] : [{ car, i, at: on(o.at(1 - car.back)) }]));
  for (const { car, i, at } of [...spots].reverse()) {
    const col = k.hue(car.color);
    lit(k);
    glow(k, ...at, (i === 0 ? 46 : 26) * u, col, (i === 0 ? 0.9 : 0.6) * come);
    flat(k); c.globalAlpha = come * (k.at >= 0 && k.at !== i ? 0.3 : 1);
    c.fillStyle = ink.bg; c.beginPath(); c.arc(...at, (i === 0 ? 13 : 9.5) * u, 0, TAU); c.fill();
    c.fillStyle = i === 0 ? k.hot : col; c.beginPath(); c.arc(...at, (i === 0 ? 9.5 : 6.5) * u, 0, TAU); c.fill();
  }
  // The first three are named where there is most room: away from the circuit, from other cars and from each other.
  const taken: [number, number][] = [...o.p.map((q) => on(q)), ...spots.map((s) => s.at)];
  for (const { car, i, at } of spots.slice(0, 3)) {
    const size = i ? 20 : 26;
    mono(k, size * u, 700);
    const wide = c.measureText(car.short).width / 2;
    let [x, y, best] = [at[0], at[1], -Infinity];
    for (let q = 0; q < 32; q++) {
      const far = (q < 16 ? 54 : 96) * u;
      const [px, py] = [at[0] + Math.cos((q / 16) * TAU) * (far + wide * 0.8), at[1] + Math.sin((q / 16) * TAU) * far];
      if (px - wide < art.left || px + wide > art.right || py - size * u < art.top || py > art.base) continue;
      const clear = Math.min(...taken.map(([a, b]) => Math.hypot(Math.max(0, Math.abs(a - px) - wide), Math.max(0, Math.abs(b - (py - size * u * 0.35)) - size * u * 0.5))));
      const score = Math.min(clear, 34 * u) - far * 0.12;
      if (score > best) [x, y, best] = [px, py, score];
    }
    for (let q = -4; q <= 4; q++) taken.push([x + (wide * q) / 4, y - size * u * 0.35]);
    flat(k); c.globalAlpha = come * 0.7; c.strokeStyle = k.hue(car.color); c.lineWidth = 1.4 * u; c.beginPath(); c.moveTo(...at); c.lineTo(x, y - 8 * u); c.stroke();
    tag(k, car.short, x, y, { size, a: come });
  }
  return (x, y) => spots.find((s) => Math.hypot(s.at[0] - x, s.at[1] - y) < 18 * u)?.i ?? -1;
}

/** Every race as its circuit. */
export function circuits(k: Press, art: Box): Hit {
  if (k.p.kind === "race") return track(k, art);
  const { c, p, u, ink } = k;
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  let [cols, cell] = [1, 0];
  for (let q = 1; q <= n; q++) { const s = Math.min(aw / q, ah / Math.ceil(n / q) / 1.14); if (s > cell + 0.5) [cols, cell] = [q, s]; }
  const rows = Math.ceil(n / cols);
  const [dx, dy] = [aw / cols, Math.min(ah / rows, cell * 1.4)];
  const top = art.top + (ah - dy * rows) / 2;
  const best = bestAt(k);
  const first = new Set(p.arcs.length > 1 ? p.arcs.map((a) => a.from) : []);
  p.slots.forEach((s, i) => {
    const g = smooth(turn(k.grow, i, n, 0.3));
    if (g <= 0) return;
    const r = best[i];
    const [x, y] = [art.left + dx * ((i % cols) + 0.5), top + dy * (Math.floor(i / cols) + 0.44)];
    const o = lineOf(s.path);
    const z = (cell * 0.76) / Math.max(o.to[0] - o.from[0], o.to[1] - o.from[1]);
    const [mx, my] = [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2];
    const m = Math.max(2, Math.ceil(o.p.length * g));
    const path = () => o.p.slice(0, m).forEach(([a, b], j) => { if (j) c.lineTo(x + (a - mx) * z, y + (b - my) * z); else c.moveTo(x + (a - mx) * z, y + (b - my) * z); });
    const win = r?.place === 1;
    const podium = r?.place != null && r.place <= 3;
    const dim = k.at >= 0 && k.at !== i ? 0.35 : 1;
    const line = Math.max(1.4 * u, cell * 0.026);
    if (win) { lit(k); glow(k, x, y, cell * 0.62, k.hue(r.color), 0.3 * dim * g); tube(k, path, k.hue(r.color), line, 1, k.hot, dim); }
    else { flat(k); c.globalAlpha = dim * (podium ? 0.95 : r?.place != null ? 0.34 : 0.2); c.strokeStyle = podium ? k.hue(r!.color) : ink.fg; c.lineWidth = line * (podium ? 1 : 0.72); c.beginPath(); path(); c.stroke(); }
    if (cell > 62 * u) {
      const size = clamp(cell / u / 9, 9.5, 17);
      const text = many(k) ? s.code : r?.place != null ? `P${r.place}` : "out";
      flat(k); c.globalAlpha = g * dim; mono(k, size * u, win ? 700 : 500); c.textAlign = "center"; c.fillStyle = win ? ink.fg : r && r.place == null ? k.bad : ink.mute;
      c.fillText(first.has(i) ? `${p.arcs.find((a) => a.from === i)!.label} ${text}` : text, x, y + cell * 0.36 + size * u * 1.15);
    }
  });
  c.textAlign = "left";
  return (x, y) => { const [q, r] = [Math.floor((x - art.left) / dx), Math.floor((y - top) / dy)]; const i = r * cols + q; return q >= 0 && q < cols && r >= 0 && i < n ? i : -1; };
}

/** One line for each driver, peaks for good finishes, the nearer lines in front of the farther ones. */
export function pulse(k: Press, art: Box, crowd: Course[]): Hit {
  const { c, w, p, u, ink } = k;
  const n = p.slots.length;
  const rows = Math.min(crowd.length, k.wide ? 18 : 26);
  const list = crowd.slice(0, rows);
  for (const x of crowd.slice(rows)) if (x.rank === 1) list[list.length - 1] = x;
  const lift = (q: number | null) => (q == null ? 0 : q ** 2.6);
  // As far apart as lets the highest peak still stand in the picture, whichever line it belongs to.
  const over = k.wide ? 3 : 3.6;
  const gap = (art.base - art.top - 14 * u) / Math.max(...list.toReversed().map((l, r) => rows - r - 0.1 + over * Math.max(...l.q.map(lift)) * 1.08));
  const amp = gap * over;
  const side = 40 * u;
  const step = (art.right - art.left - side * 2) / n;
  const x = (i: number) => art.left + side + (i + 0.5) * step;
  const fine = Math.max(8, Math.min(16, Math.round(step / (3 * u))));
  // Lit lines shine through whoever stands in front of them.
  const shine: (() => void)[] = [];
  const ends = Math.min(1.5, 0.5 + side / step);
  // Farthest first: the last of the table stands at the back, the first in front.
  list.toReversed().forEach((l, r) => {
    const y = art.base - (rows - r - 0.1) * gap;
    const g = out(turn(k.grow, r, rows, 0.5));
    if (g <= 0) return;
    const strong = l.rank <= 3 || (!many(k) && l.rank === 1);
    const col = k.hue(l.color);
    // Low places barely lift the line, a win is a needle.
    const v = (i: number) => lift(l.q[i]);
    const height = (s: number) => { let sum = 0; for (let i = Math.max(0, Math.floor(s) - 2); i <= Math.min(n - 1, Math.floor(s) + 3); i++) { const d = (s - i) / 0.46; sum += v(i) * Math.exp(-d * d); } return Math.min(1.12, sum) * amp * g; };
    const trace = () => { c.moveTo(art.left, y); for (let s = -ends * fine; s <= (n - 1 + ends) * fine; s++) c.lineTo(x(s / fine), y - height(s / fine)); c.lineTo(art.right, y); };
    flat(k);
    c.fillStyle = ink.bg;
    if (k.ground === "deep") { const f = c.createLinearGradient(0, y - amp, 0, y + gap); f.addColorStop(0, alpha(ink.bg, 0.94)); f.addColorStop(1, alpha(ink.bg, 0.55)); c.fillStyle = f; }
    c.beginPath(); trace(); c.lineTo(art.right, y + gap * 0.5); c.lineTo(art.left, y + gap * 0.5); c.closePath(); c.fill();
    if (strong && k.ground !== "colour") { const f = c.createLinearGradient(0, y - amp, 0, y); f.addColorStop(0, alpha(col, ink.paper ? 0.3 : 0.4)); f.addColorStop(1, alpha(col, 0)); c.fillStyle = f; c.beginPath(); trace(); c.closePath(); c.fill(); }
    if (strong) shine.push(() => { lit(k); tube(k, trace, col, (l.rank === 1 ? 3 : 2.2) * u, l.rank === 1 ? 1 : 0.7, k.hot); });
    else { c.globalAlpha = ink.paper ? 0.75 : 0.62; c.strokeStyle = ink.fg; c.lineWidth = 1.25 * u; c.lineJoin = "round"; c.beginPath(); trace(); c.stroke(); }
    if (strong || k.ground !== "colour") {
      const size = Math.min(15, (gap / u) * 0.5);
      if (size >= 8) { flat(k); mono(k, size * u, strong ? 700 : 500); c.textAlign = "right"; c.globalAlpha = g; c.fillStyle = strong ? ink.fg : ink.mute; c.fillText(l.name.split(" ").at(-1)!.slice(0, 3).toUpperCase(), art.left - 10 * u, y + size * u * 0.35); }
    }
  });
  for (const s of shine) s();
  if (k.at >= 0) { flat(k); c.globalAlpha = 0.8; c.strokeStyle = ink.fg; c.lineWidth = 1.2 * u; c.beginPath(); c.moveTo(x(k.at), art.top); c.lineTo(x(k.at), art.base); c.stroke(); }
  if (p.arcs.length > 1 && many(k) === false || p.kind === "career") for (const a of p.arcs) { const [f, t] = [x(a.from) - step / 2, x(a.to) + step / 2]; if (t - f > 46 * u) tag(k, a.label, (f + t) / 2, art.base + 4 * u, { size: 15, color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 2 - 1) }); }
  c.textAlign = "left"; void w;
  return (mx, my) => (my < art.top || my > art.base || mx < art.left || mx > art.right ? -1 : clamp(Math.floor((mx - art.left - side) / step), 0, n - 1));
}

/** Two through the same races. */
export function duel(k: Press, art: Box, fight: NonNullable<More["fight"]>): Hit {
  const { c, p, u, ink } = k;
  const { run, lead, colors } = fight;
  const n = run.steps.length;
  const tones = colors.map((x) => k.hue(x)) as [string, string];
  // Two of one colour could not be told apart: the second one is drawn white, or lighter in ink.
  if (tones[0] === tones[1]) tones[1] = k.ground === "colour" ? alpha(ink.fg, 0.55) : ink.fg;
  const up = !k.wide;
  const most = Math.max(1, ...run.steps.map(({ points: [a, b] }) => Math.abs(a - b)));
  const [from, to] = up ? [art.base - 20 * u, art.top + 96 * u] : [art.left + 20 * u, art.right - 190 * u];
  const middle = up ? (art.left + art.right) / 2 : (art.top + art.base) / 2;
  const reach = ((up ? art.right - art.left : art.base - art.top) / 2) * (up ? 0.8 : 0.78);
  // A lead counts from the first point: the root keeps small ones visible beside large ones.
  const off = (i: number) => { const [a, b] = i < 0 ? [0, 0] : run.steps[i].points; const d = (a - b) / most; return Math.sign(d) * Math.abs(d) ** 0.8 * reach; };
  const along = (i: number) => mix(from, to, (i + 1) / n);
  const spot = (i: number, side: 0 | 1): [number, number] => { const o = off(i) * (side ? -1 : 1); return up ? [middle + o, along(i)] : [along(i), middle - o]; };
  const till = k.grow * (n + 1);
  const steps = 10;
  const at = (s: number, side: 0 | 1): [number, number] => { const i = Math.floor(s); const t = smooth(s - i); const [a, b] = [spot(Math.max(-1, Math.min(n - 1, i)), side), spot(Math.min(n - 1, i + 1), side)]; const f = s - i; return up ? [mix(a[0], b[0], t), mix(a[1], b[1], f)] : [mix(a[0], b[0], f), mix(a[1], b[1], t)]; };
  const end = Math.min(n - 1, till - 1);
  glow(k, up ? middle : mix(from, to, 0.6), up ? mix(from, to, 0.6) : middle, reach * 2.1, tones[lead.at(-1)!], 0.2);
  lit(k);
  // Threads between the two in the colour of whoever leads, one bright one for each race.
  for (let s = -1; s <= end; s += 1 / 6) {
    const i = Math.min(n - 1, Math.max(0, Math.ceil(s)));
    const whole = Math.abs(s - Math.round(s)) < 0.01 && s >= 0;
    const [a, b] = [at(s, 0), at(s, 1)];
    const g = c.createLinearGradient(...a, ...b);
    g.addColorStop(0, alpha(tones[0], lead[i] === 0 ? 0.9 : 0.35)); g.addColorStop(0.5, alpha(tones[lead[i]], 0.1)); g.addColorStop(1, alpha(tones[1], lead[i] === 1 ? 0.9 : 0.35));
    c.strokeStyle = Math.hypot(a[0] - b[0], a[1] - b[1]) < 2 ? tones[lead[i]] : g; c.globalAlpha = whole ? (k.at === Math.round(s) ? 1 : 0.6) : 0.2; c.lineWidth = (whole ? 1.8 : 0.9) * u;
    c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
  }
  for (const side of [1, 0] as const) tube(k, () => { for (let s = -1; s <= end + 1e-6; s += 1 / steps) { const q = at(s, side); if (s === -1) c.moveTo(...q); else c.lineTo(...q); } c.lineTo(...at(end, side)); }, tones[side], (lead.at(-1) === side ? 5.4 : 4) * u, 0.94, k.hot);
  run.steps.forEach((s, i) => {
    if (i > end || s.won < 0) return;
    const q = spot(i, s.won as 0 | 1);
    lit(k); glow(k, ...q, 34 * u, tones[s.won as 0 | 1], 0.75);
    flat(k); c.fillStyle = k.hot; c.beginPath(); c.arc(...q, 5.4 * u, 0, TAU); c.fill();
  });
  // Seasons as marks beside the way.
  let year = "";
  run.steps.forEach((s, i) => {
    const slot = p.slots.find((x) => x.node === s.race);
    const label = p.arcs.find((a) => p.slots[a.from].season === slot?.season)?.label ?? /^\d{4}/.exec(s.label)?.[0] ?? "";
    if (label === year || i > end) return;
    year = label;
    if (p.kind === "season") return;
    const pos = i === 0 ? from : (along(i) + along(i - 1)) / 2;
    flat(k); c.globalAlpha = 0.5; c.strokeStyle = ink.mute; c.lineWidth = u; c.setLineDash([3 * u, 6 * u]);
    c.beginPath(); if (up) { c.moveTo(art.left, pos); c.lineTo(art.right, pos); } else { c.moveTo(pos, art.top + 20 * u); c.lineTo(pos, art.base - 20 * u); } c.stroke(); c.setLineDash([]);
    if (up) tag(k, label, art.left, pos - 8 * u, { size: 15, align: "left", color: ink.mute }); else tag(k, label, pos + 8 * u, art.base - 24 * u, { size: 15, align: "left", color: ink.mute });
  });
  // Names and points at the heads.
  const now = Math.max(0, Math.min(n - 1, Math.floor(end)));
  const come = smooth(k.grow * 3 - 0.4);
  ([0, 1] as const).forEach((side) => {
    const q = at(end, side);
    lit(k); glow(k, ...q, 60 * u, tones[side], 0.9);
    flat(k); c.fillStyle = k.hot; c.globalAlpha = 1; c.beginPath(); c.arc(...q, 8 * u, 0, TAU); c.fill();
    const close = Math.abs(off(now)) < 120 * u;
    const right = (off(now) >= 0) === (side === 0);
    c.save(); flat(k); c.globalAlpha = come; c.textBaseline = "alphabetic";
    const [name, points] = [run.short[side], fmtCell(run.steps[now].points[side], "points")];
    let align: CanvasTextAlign = up ? (right ? "left" : "right") : "left";
    let [x, y] = up ? [q[0] + (right ? -1 : 1) * 10 * u, q[1] - 44 * u] : [q[0] + 24 * u, q[1] + 6 * u];
    if (up) {
      face(k, 800, 34 * u); const wide = Math.max(c.measureText(name).width, 60 * u);
      if (close) { align = right ? "left" : "right"; x = middle + (right ? 1 : -1) * 24 * u; }
      if (align === "left" && x + wide > art.right) { align = "right"; x = art.right; }
      if (align === "right" && x - wide < art.left) { align = "left"; x = art.left; }
    } else if (close) y = middle + (right ? -1 : 1) * 34 * u;
    c.textAlign = align;
    face(k, 850, (lead.at(-1) === side ? 40 : 32) * u); c.fillStyle = ink.fg; c.lineJoin = "round"; c.strokeStyle = alpha(ink.bg, 0.7); c.lineWidth = 9 * u; c.strokeText(points, x, y); c.fillText(points, x, y);
    mono(k, 18 * u, 700); c.lineWidth = 6 * u; const ny = up ? y - 40 * u : y + 26 * u; c.strokeText(name, x, ny); c.fillStyle = ink.fg; c.fillText(name, x, ny);
    c.restore();
  });
  return (x, y) => { const v = up ? y : x; const i = Math.round(((v - from) / (to - from)) * n - 1); const other = up ? x : y; return i >= 0 && i < n && Math.abs(other - middle) <= reach * 1.1 ? p.slots.findIndex((s) => s.node === run.steps[i].race) : -1; };
}

/** Points added up, a light for each line and a curtain below the first. */
export function climb(k: Press, art: Box, { lines, rounds }: NonNullable<More["climb"]>): Hit {
  const { c, p, u, ink } = k;
  const most = Math.max(1, ...lines.map((l) => l.points.at(-1) ?? 0));
  const [x0, x1] = [art.left, art.right - 150 * u];
  const x = (i: number) => mix(x0, x1, (i + 1) / rounds);
  const y = (v: number) => mix(art.base - 26 * u, art.top + 40 * u, v / most);
  const till = k.grow * rounds;
  const end = (l: Climb) => Math.min(l.points.length, till);
  const at = (l: Climb, s: number): [number, number] => { const i = Math.floor(s); const [a, b] = [i > 0 ? l.points[i - 1] : 0, l.points[Math.min(l.points.length - 1, i)] ?? 0]; return [mix(x0, x1, s / rounds), y(mix(a, b, smooth(s - i)))]; };
  const trace = (l: Climb) => () => { c.moveTo(x0, y(0)); const e = end(l); for (let s = 0; s <= e; s += 0.125) c.lineTo(...at(l, s)); c.lineTo(...at(l, e - 1e-6)); };
  const first = lines.find((l) => l.rank === 1)!;
  glow(k, ...at(first, Math.max(0, end(first) - 1e-6)), (art.right - art.left) * 0.62, k.hue(first.color), 0.24);
  // A curtain of one thread for each race under the first line.
  lit(k);
  const e = end(first);
  for (let s = 0; s <= e; s += 0.25) {
    const [px, py] = at(first, Math.min(s, e - 1e-6));
    const g = c.createLinearGradient(0, py, 0, y(0));
    g.addColorStop(0, alpha(k.hue(first.color), s % 1 === 0 ? 0.62 : 0.26)); g.addColorStop(1, alpha(k.hue(first.color), 0));
    c.globalAlpha = k.at >= 0 && many(k) && Math.round(s) === k.at + 1 ? 1 : 0.8; c.strokeStyle = g; c.lineWidth = (s % 1 === 0 ? 2 : 1) * u; c.beginPath(); c.moveTo(px, py); c.lineTo(px, y(0)); c.stroke();
  }
  for (const l of lines.toSorted((a, b) => b.rank - a.rank)) {
    const strong = l.rank <= 3 || (!many(k) && !l.quiet);
    const col = k.hue(l.color);
    if (strong) { lit(k); tube(k, trace(l), col, (l.rank === 1 ? 7 : 4) * u, l.rank === 1 ? 1 : 0.72, k.hot); }
    else { flat(k); c.globalAlpha = l.quiet ? 0.34 : 0.55; c.strokeStyle = col; c.lineWidth = (l.quiet ? 1.2 : 1.7) * u; c.lineJoin = "round"; c.beginPath(); trace(l)(); c.stroke(); }
  }
  flat(k); c.globalAlpha = 1; c.strokeStyle = ink.line; c.lineWidth = 1.2 * u; c.beginPath(); c.moveTo(x0, y(0)); c.lineTo(art.right, y(0)); c.stroke();
  // Heads with their names, kept apart from one another.
  const heads = lines.filter((l) => !l.quiet && l.rank <= (many(k) ? 6 : 12)).map((l) => ({ l, q: at(l, Math.max(0, end(l) - 1e-6)), v: l.points[Math.max(0, Math.min(l.points.length, Math.round(end(l))) - 1)] ?? 0 })).sort((a, b) => a.q[1] - b.q[1]);
  let last = -Infinity;
  for (const { l, q, v } of heads) {
    const big = l.rank === 1;
    if (l.rank <= 3 || !many(k)) { lit(k); glow(k, ...q, (big ? 70 : 34) * u, k.hue(l.color), 0.85); flat(k); c.fillStyle = k.hot; c.beginPath(); c.arc(...q, (big ? 8.5 : 5) * u, 0, TAU); c.fill(); }
    const size = big ? 24 : 17;
    const ly = Math.max(q[1] + size * u * 0.35, last + (big ? 34 : 24) * u);
    if (ly > art.base + 10 * u) continue;
    last = ly + (big ? 22 * u : 0);
    // A season that ended early stops inside of the picture: its year stands at its head.
    tag(k, l.short, q[0] + 18 * u, ly, { size, align: "left", a: smooth(k.grow * 3 - 1) });
    if (big) tag(k, fmtCell(v, "points"), q[0] + 18 * u, ly + 24 * u, { size: 19, align: "left", color: ink.mute, a: smooth(k.grow * 3 - 1) });
  }
  if (p.kind === "career" && p.arcs.length > 1) for (const a of p.arcs) { const [f, t] = [x(a.from - 1), x(a.to)]; if (t - f > 46 * u) tag(k, a.label, (f + t) / 2, y(0) + 26 * u, { size: 15, color: ink.mute }); }
  if (!many(k)) return () => -1;
  return (mx, my) => { const i = Math.floor(((mx - x0) / (x1 - x0)) * rounds); return my >= art.top && my <= art.base && i >= 0 && i < p.slots.length ? i : -1; };
}
