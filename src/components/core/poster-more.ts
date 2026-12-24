import { alpha, clamp, mix, out, smooth, TAU, tube, turn } from "@/components/stage/light";
import { flat, glow, lit, mono, face, tag, type Box, type Press } from "./poster-kit";
import { bestAt, isMany, storeys, type Hit } from "./poster-designs";

/** Three more designs: a spiral that leaves the first race and never comes back, a record with a groove for every race, and the career as a sheet of stamps. */

/** What a race is worth in these designs, 0 to 1: the share of the field it was ahead of, or the wins its winner had by then as a share of the most. */
export function worth(k: Press): (number | null)[] {
  const best = bestAt(k);
  if (!isMany(k)) return best.map((r) => r?.q ?? null);
  const count = storeys(k);
  const most = Math.max(1, ...count);
  return best.map((r) => (r ? count[k.p.rays.indexOf(r)] / most : null));
}
const midOf = (art: Box) => ({ x: (art.left + art.right) / 2, y: (art.top + art.base) / 2, r: Math.min(art.right - art.left, art.base - art.top) / 2 });

export function spiral(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const n = p.slots.length;
  const { x: cx, y: cy, r: R } = midOf(art);
  const best = bestAt(k);
  const own = worth(k);
  // Equal steps along the line: every race has as much of it as any other.
  const turns = Math.max(1.6, Math.min(6, Math.sqrt(n / 5.5)));
  const inner = R * 0.09;
  const reach = R * 0.93;
  const [wide, tall] = [(art.right - art.left) / 2 / R, (art.base - art.top) / 2 / R];
  const [sx, sy] = [Math.min(1.24, wide), Math.min(1.24, tall)];
  const at = (s: number): [number, number] => { const v = Math.sqrt(clamp(s, 0, 1)); const a = -Math.PI / 2 + v * turns * TAU; const r = mix(inner, reach, v); return [cx + Math.cos(a) * r * sx, cy + Math.sin(a) * r * sy]; };
  const spot = (i: number) => at((i + 0.6) / n);
  const till = out(k.grow);
  const step = (reach - inner) / turns;
  const size = Math.min(step * 0.4, R * 0.075, (Math.PI * R * turns) / n / 1.9);
  glow(k, cx, cy, R * 1.15, k.main, 0.16);
  const trace = (from: number, to: number) => () => { const m = Math.max(2, Math.ceil((to - from) * 520)); for (let j = 0; j <= m; j++) { const q = at(mix(from, to, j / m)); if (j) c.lineTo(...q); else c.moveTo(...q); } };
  lit(k);
  // The line has the colour of the car of that season.
  for (const a of p.arcs.length ? p.arcs : [{ from: 0, to: n - 1 }]) {
    const [from, to] = [(a.from + 0.1) / n, Math.min(till, (a.to + 1.05) / n)];
    if (to > from) tube(k, trace(from, to), k.hue(isMany(k) ? p.courses[0]?.color : best[a.to]?.color), 1.6 * u, 0.5, k.hot, 0.8);
  }
  p.slots.forEach((s, i) => {
    const g = smooth(turn(k.grow, i, n, 0.25));
    const r = best[i];
    if (g <= 0) return;
    const [x, y] = spot(i);
    const dim = k.at >= 0 && k.at !== i ? 0.35 : 1;
    const col = k.hue(r?.color);
    if (!r || own[i] == null) { flat(k); c.globalAlpha = 0.8 * g * dim; c.strokeStyle = k.bad; c.lineWidth = 1.8 * u; const d = size * 0.24; c.beginPath(); c.moveTo(x - d, y - d); c.lineTo(x + d, y + d); c.moveTo(x + d, y - d); c.lineTo(x - d, y + d); c.stroke(); return; }
    const win = r.place === 1;
    const rad = size * (0.16 + 0.84 * own[i]! ** 1.3) * g;
    if (win) glow(k, x, y, rad * 3.2, col, 0.75 * dim);
    flat(k);
    c.globalAlpha = dim * (win || isMany(k) ? 1 : 0.88);
    c.fillStyle = win && !isMany(k) ? k.hot : col;
    c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
    if (win && !isMany(k)) { c.strokeStyle = col; c.lineWidth = Math.max(1.5 * u, rad * 0.16); c.beginPath(); c.arc(x, y, rad + c.lineWidth, 0, TAU); c.stroke(); }
    if (isMany(k) && rad > 13 * u) { c.globalAlpha = dim; mono(k, clamp(rad / u / 1.35, 9, 22) * u, 700); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = ink.bg; c.fillText(String(storeys(k)[p.rays.indexOf(r)]), x, y); c.textBaseline = "alphabetic"; }
    if (k.at === i) tag(k, s.code, x, y - rad - 12 * u);
  });
  for (const a of p.arcs) if (p.arcs.length > 1) { const [x, y] = at((a.from + 0.02) / n); const v = Math.hypot(x - cx, y - cy) || 1; const d = 20 * u; tag(k, a.label, x - ((x - cx) / v) * d, y - ((y - cy) / v) * d + 5 * u, { size: 15, color: ink.mute, a: smooth(k.grow * 3 - 1) }); }
  c.textAlign = "left";
  return (x, y) => { let [near, d] = [-1, size * 1.6]; for (let i = 0; i < n; i++) { const [a, b] = spot(i); const q = Math.hypot(a - x, b - y); if (q < d) [near, d] = [i, q]; } return near; };
}

export function vinyl(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const n = p.slots.length;
  const { x: cx, y: cy, r: R } = midOf(art);
  const best = bestAt(k);
  const own = worth(k);
  const label = R * 0.27;
  const breaks = Math.max(0, p.arcs.length - 1);
  const gap = Math.min(R * 0.022, (R * 0.1) / Math.max(1, breaks));
  const each = (R * 0.965 - label * 1.12 - gap * breaks) / n;
  const radius = (i: number) => R * 0.965 - (i + 0.5) * each - Math.max(0, p.arcs.findIndex((a) => i >= a.from && i <= a.to)) * gap;
  // The disc itself, and the light that lies across it.
  flat(k);
  if (k.ground !== "colour" && !ink.paper) {
    c.fillStyle = "#08060c"; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
    if ("createConicGradient" in c) {
      const g = c.createConicGradient(-0.5, cx, cy);
      for (const [at, a] of [[0, 0], [0.1, 0.2], [0.2, 0], [0.5, 0], [0.6, 0.2], [0.7, 0], [1, 0]] as const) g.addColorStop(at, alpha(k.main, a));
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
    }
  }
  c.strokeStyle = ink.line; c.lineWidth = 1.4 * u; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke();
  const thick = Math.max(1, Math.min(each * 0.62, 9 * u));
  p.slots.forEach((_, i) => {
    const g = smooth(turn(k.grow, i, n, 0.35));
    const r = radius(i);
    const v = own[i];
    const dim = k.at >= 0 && k.at !== i ? 0.3 : 1;
    flat(k); c.globalAlpha = 0.5 * dim; c.strokeStyle = ink.line; c.lineWidth = Math.max(0.6 * u, thick * 0.3); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
    if (v == null || g <= 0) return;
    const win = best[i]!.place === 1 && !isMany(k);
    const till = -Math.PI / 2 + TAU * Math.max(0.004, v) * g;
    const col = k.hue(best[i]!.color);
    c.lineCap = "butt";
    if (win) { lit(k); tube(k, () => c.arc(cx, cy, r, -Math.PI / 2, till), col, thick, 1, k.hot, dim); }
    else { c.globalAlpha = dim * (isMany(k) ? 0.95 : 0.4 + 0.55 * v); c.strokeStyle = col; c.lineWidth = thick; c.beginPath(); c.arc(cx, cy, r, -Math.PI / 2, till); c.stroke(); }
  });
  // The label in the middle carries what the record is about.
  flat(k); c.globalAlpha = 1;
  c.fillStyle = k.ground === "colour" ? ink.fg : k.main; c.beginPath(); c.arc(cx, cy, label, 0, TAU); c.fill();
  const [, r, gg, b] = /^#(..)(..)(..)/.exec(k.ground === "colour" ? ink.fg : k.main) ?? [];
  const on = [r, gg, b].reduce((a, x, i) => a + [0.2126, 0.7152, 0.0722][i] * (parseInt(x ?? "0", 16) / 255) ** 2.2, 0) > 0.19 ? "#0a0508" : "#ffffff";
  c.fillStyle = on; c.textAlign = "center"; c.textBaseline = "alphabetic";
  face(k, 850, 100); const px = Math.min(label * 0.62, ((label * 1.5) / (c.measureText(p.centre.value).width || 1)) * 100);
  face(k, 850, px); c.fillText(p.centre.value, cx, cy - label * 0.16);
  mono(k, Math.max(11 * u, label * 0.12), 600); c.fillText(p.centre.label, cx, cy + label * 0.42);
  c.fillStyle = ink.bg; c.beginPath(); c.arc(cx, cy, label * 0.06, 0, TAU); c.fill();
  if (p.arcs.length > 1) for (const a of p.arcs) if ((a.to - a.from + 1) * each > 15 * u) tag(k, a.label, cx - 30 * u, cy - radius((a.from + a.to) / 2) + 5 * u, { size: 14, align: "center", color: ink.mute, a: smooth(k.grow * 3 - 1) });
  c.textAlign = "left";
  return (x, y) => { const d = Math.hypot(x - cx, y - cy); for (let i = 0; i < n; i++) if (Math.abs(radius(i) - d) <= each / 2) return i; return -1; };
}

export function stamps(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const arcs = p.arcs.length ? p.arcs : [{ label: "", from: 0, to: p.slots.length - 1, place: null, champion: false }];
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  const head = arcs.length > 1 ? 30 * u : 0;
  // Every season is a block of its own; the columns are chosen so that the stamps are as large as they can be.
  const most = Math.max(...arcs.map((a) => a.to - a.from + 1));
  let [cols, cell] = [1, 0];
  for (let q = 1; q <= most; q++) { const rows = arcs.reduce((x, a) => x + Math.ceil((a.to - a.from + 1) / q), 0); const s = Math.min(aw / q, (ah - head * arcs.length) / rows); if (s > cell + 0.5) [cols, cell] = [q, s]; }
  const rows = arcs.reduce((x, a) => x + Math.ceil((a.to - a.from + 1) / cols), 0);
  const x0 = art.left + (aw - cell * cols) / 2;
  let y = art.top + (ah - cell * rows - head * arcs.length) / 2;
  const at: [number, number][] = [];
  const pad = Math.max(1.5 * u, cell * 0.045);
  for (const a of arcs) {
    if (head) tag(k, a.champion ? `${a.label}, champion` : a.place != null ? `${a.label}, P${a.place}` : a.label, x0 + pad, y + head * 0.72, { size: 17, align: "left", color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3) });
    y += head;
    for (let i = a.from; i <= a.to; i++) at[i] = [x0 + ((i - a.from) % cols) * cell, y + Math.floor((i - a.from) / cols) * cell];
    y += Math.ceil((a.to - a.from + 1) / cols) * cell;
  }
  p.slots.forEach((s, i) => {
    const g = smooth(turn(k.grow, i, p.slots.length, 0.3));
    if (g <= 0) return;
    const [x, y] = at[i];
    const r = best[i];
    const v = own[i];
    const side = (cell - pad * 2) * g;
    const [l, t] = [x + cell / 2 - side / 2, y + cell / 2 - side / 2];
    const dim = k.at >= 0 && k.at !== i ? 0.35 : 1;
    const col = k.hue(r?.color);
    const win = r?.place === 1 && !isMany(k);
    const full = win || isMany(k);
    if (win) glow(k, x + cell / 2, y + cell / 2, cell, col, 0.4 * dim);
    flat(k);
    c.globalAlpha = dim * (v == null ? 0.16 : full ? 1 : 0.12 + 0.62 * v ** 1.6);
    c.fillStyle = v == null ? ink.fg : win ? k.hot : col;
    c.fillRect(l, t, side, side);
    if (cell < 26 * u) return;
    const text = isMany(k) ? s.code : r?.place != null ? String(r.place) : "out";
    face(k, 850, 100); const px = Math.min(side * 0.56, ((side * 0.78) / (c.measureText(text).width || 1)) * 100);
    face(k, 850, px); c.textAlign = "center"; c.textBaseline = "middle"; c.globalAlpha = dim * g;
    c.fillStyle = full ? ink.bg : ink.fg;
    c.fillText(text, x + cell / 2, y + cell * (cell > 70 * u ? 0.46 : 0.53));
    if (cell > 70 * u) { const own_ = isMany(k) ? (r?.short ?? "") : s.code; mono(k, 100, 600); const z = Math.min(clamp(cell / u / 8.5, 9.5, 17) * u, ((side * 0.88) / (c.measureText(own_).width || 1)) * 100); mono(k, z, 600); c.fillText(own_, x + cell / 2, y + cell * 0.81); }
    c.textBaseline = "alphabetic";
  });
  c.textAlign = "left";
  return (mx, my) => at.findIndex(([x, y]) => mx >= x && mx < x + cell && my >= y && my < y + cell);
}
