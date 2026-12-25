import { alpha, clamp, mix, out, smooth, TAU, tube, turn } from "@/components/stage/light";
import { bestAt, isMany, type Hit } from "./poster-designs";
import { flat, glow, lit, tag, type Box, type Press } from "./poster-kit";
import { worth } from "./poster-more";

/** Six more designs: a chequered flag, the tread of a tyre, a grid on the way to the horizon, a night sky, a band of silk and light through a prism. */

type P = readonly [number, number];
const parts = (k: Press) => (k.p.arcs.length ? k.p.arcs : [{ label: "", from: 0, to: k.p.slots.length - 1, place: null, champion: false }]);
const dimOf = (k: Press, i: number, low = 0.3) => (k.at >= 0 && k.at !== i ? low : 1);
const shape = (c: CanvasRenderingContext2D, l: readonly P[]) => { c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const within = (l: readonly P[], x: number, y: number) => { let on = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [[ax, ay], [bx, by]] = [l[i], l[j]]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on; } return on; };
const inOne = (l: (readonly P[] | undefined)[]): Hit => (x, y) => l.findIndex((s) => !!s && within(s, x, y));
/** The colour of a race: white where it was won and the poster is about one of them, red without a place. */
const colour = (k: Press, i: number, best: ReturnType<typeof bestAt>, own: ReturnType<typeof worth>) => (own[i] == null ? k.bad : best[i]!.place === 1 && !isMany(k) ? k.hot : k.hue(best[i]!.color));

/** A chequered flag in the wind: its light squares are the races, line by line. */
export function flag(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const [best, own] = [bestAt(k), worth(k)];
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  const wave = Math.min(ah * 0.1, 80 * u);
  // Every other square of a line is a race. The cloth is as full as it can be without a line that is nearly empty.
  let [cols, rows, least] = [2, n, Infinity];
  for (let a = 4; a <= 40; a += 2) {
    const b = Math.ceil(n / (a / 2));
    const side = Math.min(aw / a, (ah - wave * 2.4) / b);
    const loss = Math.abs(Math.log((aw / a) / Math.max(1, (ah - wave * 2.4) / b))) + ((b * a) / 2 - n) / n - side * 1e-5;
    if (loss < least) [cols, rows, least] = [a, b, loss];
  }
  const [cw, ch] = [aw / cols, Math.min((ah - wave * 2.4) / rows, (aw / cols) * 1.25)];
  const top = art.top + wave * 1.2 + (ah - wave * 2.4 - ch * rows) / 2;
  const come = out(clamp(k.grow * 1.4));
  /** The cloth moves more the further it is from the pole. */
  const at = (x: number, y: number): P => { const t = x / cols; const free = 0.25 + 0.75 * t; return [art.left + x * cw - Math.cos(t * TAU * 1.15 + 0.5) * wave * 0.16 * free, top + y * ch + Math.sin(t * TAU * 1.15 + (y / rows) * 0.7) * wave * free * come]; };
  /** Where the cloth turns away from the light it is darker. */
  const light = (x: number, y: number) => 0.5 + 0.5 * Math.cos((x / cols) * TAU * 1.15 + (y / rows) * 0.7 + 0.35);
  const cells: (P[] | undefined)[] = [];
  let i = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const cell = [at(x, y), at(x + 0.5, y), at(x + 1, y), at(x + 1, y + 1), at(x + 0.5, y + 1), at(x, y + 1)];
    const sheen = light(x + 0.5, y + 0.5);
    const race = (x + y) % 2 === 0 && i < n ? i++ : -1;
    if (race < 0) { flat(k); c.globalAlpha = (0.03 + 0.05 * sheen) * smooth(k.grow * 3); c.fillStyle = ink.fg; shape(c, cell); c.fill(); continue; }
    cells[race] = cell;
    const g = smooth(turn(k.grow, race, n, 0.3));
    if (g <= 0) continue;
    const win = best[race]?.place === 1;
    const col = colour(k, race, best, own);
    flat(k);
    c.globalAlpha = g * dimOf(k, race) * (own[race] == null ? 0.5 : (0.16 + (win && !ink.paper && !isMany(k) ? 0.66 : 0.84) * own[race]! ** 1.4) * mix(0.62, 1, sheen));
    c.fillStyle = col; shape(c, cell); c.fill();
    if (win) glow(k, (cell[0][0] + cell[3][0]) / 2, (cell[0][1] + cell[3][1]) / 2, cw * 1.1, k.hue(best[race]!.color), 0.3 * g * dimOf(k, race));
  }
  // The pole, and the season at the line where it begins.
  flat(k); c.globalAlpha = 1; c.strokeStyle = ink.mute; c.lineWidth = 5 * u; c.lineCap = "round"; c.beginPath(); c.moveTo(art.left - 8 * u, top - wave * 0.6); c.lineTo(art.left - 8 * u, top + (ch * rows + wave) * come); c.stroke();
  for (const a of p.arcs) { const l = cells[a.from]; if (l) tag(k, a.label, (l[0][0] + l[3][0]) / 2, (l[0][1] + l[3][1]) / 2 + 6 * u, { size: Math.min(17, (cw / u) * 0.3), a: smooth(k.grow * 3 - 1.4), color: a.champion ? ink.gold : ink.fg }); }
  if (k.at >= 0 && cells[k.at]) tag(k, p.slots[k.at].code, (cells[k.at]![0][0] + cells[k.at]![3][0]) / 2, (cells[k.at]![0][1] + cells[k.at]![3][1]) / 2 + 6 * u, { size: 20 });
  return inOne(cells);
}

/** A tyre from the front: every block of its tread is a race, the first at the top. */
export function tread(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const [best, own] = [bestAt(k), worth(k)];
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  const [cx, cy] = [(art.left + art.right) / 2, (art.top + art.base) / 2];
  const R = ah / 2;
  const wide = Math.min(aw, ah * 1.05);
  const cols = clamp(Math.round(Math.sqrt((n * wide) / (ah * 1.5)) / 2) * 2, 2, 12);
  const rows = Math.ceil(n / cols);
  const most = 1.32;
  /** Towards the top and the bottom the tread turns away. */
  const at = (x: number, v: number): P => { const a = mix(-most, most, v); const s = Math.sin(a) / Math.sin(most); const round = 1 - 0.1 * Math.abs(s) ** 5; return [cx + (x - 0.5) * wide * round, cy + s * R]; };
  /** The grooves run towards the middle, as on a tyre for the wet. */
  const lean = (x: number) => (Math.abs(x - 0.5) * 2) * (0.9 / rows);
  const come = smooth(k.grow * 3);
  flat(k); c.globalAlpha = come; c.fillStyle = alpha(ink.fg, ink.paper ? 0.07 : 0.05);
  shape(c, [...Array.from({ length: 25 }, (_, i) => at(-0.03, i / 24)), ...Array.from({ length: 25 }, (_, i) => at(1.03, 1 - i / 24))]); c.fill();
  glow(k, cx, cy, wide * 0.75, k.main, 0.12 * come);
  const cells: (P[] | undefined)[] = [];
  p.slots.forEach((s, i) => {
    const [x, y] = [i % cols, Math.floor(i / cols)];
    const [x0, x1] = [(x + 0.055) / cols, (x + 0.945) / cols];
    const v = (q: number, xx: number) => clamp((y + q) / (rows + 0.9) + lean(xx), 0, 1);
    const cell = [at(x0, v(0.1, x0)), at(x1, v(0.1, x1)), at(x1, v(0.9, x1)), at(x0, v(0.9, x0))];
    cells[i] = cell;
    const g = smooth(turn(k.grow, i, n, 0.3));
    if (g <= 0) return;
    const col = colour(k, i, best, own);
    const face = 0.55 + 0.45 * Math.cos(mix(-most, most, v(0.5, (x0 + x1) / 2)));
    const share = own[i] ?? 0;
    flat(k); c.globalAlpha = 0.16 * face * g * dimOf(k, i); c.fillStyle = own[i] == null ? k.bad : ink.fg; shape(c, cell); c.fill();
    // The block is filled from its foot as far as the finish was good.
    if (own[i] != null) {
      const f = (a: P, b: P): P => [mix(b[0], a[0], share * g), mix(b[1], a[1], share * g)];
      flat(k);
      // A win is white, and white weighs more than any colour: it is given less light.
      c.globalAlpha = (col === k.hot && !ink.paper ? 0.6 : 0.35 + 0.65 * share) * face * dimOf(k, i); c.fillStyle = col; shape(c, [f(cell[0], cell[3]), f(cell[1], cell[2]), cell[2], cell[3]]); c.fill();
      if (best[i]!.place === 1) glow(k, (cell[0][0] + cell[2][0]) / 2, (cell[0][1] + cell[2][1]) / 2, (wide / cols) * 0.8, k.hue(best[i]!.color), 0.16 * g * dimOf(k, i));
    }
    if (k.at === i) tag(k, s.code, (cell[0][0] + cell[2][0]) / 2, (cell[0][1] + cell[2][1]) / 2 + 6 * u, { size: 20 });
  });
  for (const a of p.arcs) { const l = cells[a.from]; if (l) tag(k, a.label, cx - (wide / 2) * 1.05 - 10 * u, (l[0][1] + l[3][1]) / 2 + 6 * u, { size: 16, align: aw > wide * 1.25 ? "right" : "left", color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 1) }); }
  return inOne(cells);
}

/** The road to the horizon: a box on the grid for every race, the first one in front. */
export function grid(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const [best, own] = [bestAt(k), worth(k)];
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  const cx = (art.left + art.right) / 2;
  const sky = art.top + ah * 0.2;
  const near = Math.min(aw * 0.5, ah * 0.62);
  /** How far away: 0 at the feet, 1 at the last box. The way is shortened more gently than by an eye, so that the last race can still be seen. */
  const size = (t: number) => 1 / (1 + 7 * t);
  const last = size(1);
  const y = (t: number) => art.base - ((1 - size(t)) / (1 - last)) * (art.base - sky);
  const x = (side: number, t: number) => cx + side * near * mix(0.075, 1, (size(t) - last) / (1 - last));
  const come = smooth(k.grow * 2.5);
  // The light the road runs towards, and its edges with their kerbs.
  glow(k, cx, sky, aw * 0.5 * come, k.main, 0.42);
  flat(k);
  const road = c.createLinearGradient(0, sky, 0, art.base);
  road.addColorStop(0, alpha(ink.fg, ink.paper ? 0.1 : 0.09)); road.addColorStop(1, alpha(ink.fg, 0.02));
  c.globalAlpha = come; c.fillStyle = road; shape(c, [[x(-1, 0), y(0)], [x(1, 0), y(0)], [x(1, 1), y(1)], [x(-1, 1), y(1)]]); c.fill();
  const kerbs = 34;
  for (let j = 0; j < kerbs; j++) for (const s of [-1, 1]) { const [a, b] = [(j / kerbs) ** 1.5, ((j + 1) / kerbs) ** 1.5]; c.globalAlpha = come * 0.75; c.fillStyle = j % 2 ? k.main : alpha(ink.fg, 0.75); shape(c, [[x(s, a), y(a)], [x(s * 1.05, a), y(a)], [x(s * 1.05, b), y(b)], [x(s, b), y(b)]]); c.fill(); }
  const cells: (P[] | undefined)[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = p.slots[i];
    const left = i % 2 === 0;
    const from = (i + 0.1) / (n + 1);
    const to = (i + 1.35) / (n + 1);
    const [a, b] = left ? [-0.82, -0.12] : [0.12, 0.82];
    const cell: P[] = [[x(a, from), y(from)], [x(b, from), y(from)], [x(b, to), y(to)], [x(a, to), y(to)]];
    cells[i] = cell;
    const g = smooth(turn(k.grow, i, n, 0.3));
    if (g <= 0) continue;
    const share = own[i] ?? 0;
    const col = colour(k, i, best, own);
    const dim = dimOf(k, i);
    // The light of a box stands on it: the better the finish, the higher.
    const high = (sky - art.top) * 0.62 * size(from) * 2.1 * share * g + 1;
    if (own[i] != null) {
      const beam = c.createLinearGradient(0, cell[3][1] - high, 0, cell[3][1]);
      beam.addColorStop(0, alpha(col, 0)); beam.addColorStop(1, alpha(col, 0.5));
      lit(k); c.globalAlpha = (col === k.hot && !ink.paper ? 0.5 * size(from) : 0.25 + 0.6 * share) * dim; c.fillStyle = beam; c.fillRect(cell[3][0], cell[3][1] - high, cell[2][0] - cell[3][0], high);
    }
    lit(k); c.globalAlpha = (own[i] == null ? 0.35 : col === k.hot && !ink.paper ? 0.16 + 0.3 * size(from) : 0.12 + 0.5 * share ** 1.5) * g * dim; c.fillStyle = col; shape(c, cell); c.fill();
    // The painted lines of a box: its front and its two sides, open at the back.
    flat(k); c.globalAlpha = (0.35 + 0.65 * share) * g * dim; c.strokeStyle = own[i] == null ? k.bad : best[i]!.place === 1 ? k.hot : col; c.lineWidth = Math.max(0.8 * u, 5 * u * size(from)); c.lineJoin = "miter"; c.lineCap = "butt";
    c.beginPath(); c.moveTo(cell[0][0], cell[0][1]); c.lineTo(cell[3][0], cell[3][1]); c.lineTo(cell[2][0], cell[2][1]); c.lineTo(cell[1][0], cell[1][1]); c.stroke();
    if (size(from) > 0.34) tag(k, isMany(k) ? (best[i]?.short ?? "–") : best[i]?.place != null ? `P${best[i]!.place}` : "–", (cell[0][0] + cell[1][0]) / 2, mix(cell[0][1], cell[3][1], 0.36), { size: (isMany(k) ? 27 : 46) * size(from), a: g * dim * 0.9 });
    if (k.at === i) tag(k, s.code, (cell[2][0] + cell[3][0]) / 2, cell[3][1] - 10 * u, { size: 20 });
  }
  for (const a of p.arcs) { const l = cells[a.from]; if (l) tag(k, a.label, l[0][0] - 26 * u * size(a.from / (n + 1)) - 8 * u, l[0][1], { size: clamp(22 * size(a.from / (n + 1)) * 1.6, 11, 20), align: "right", color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 1) }); }
  return inOne(cells);
}

/** A night sky: a star for every race, and the wins joined to a constellation. */
export function stars(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const [best, own] = [bestAt(k), worth(k)];
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  const each = aw / n;
  const at = (i: number): P => [art.left + (i + 0.5) * each, own[i] == null ? art.base - 6 * u : art.top + ah * (0.06 + 0.84 * (1 - own[i]!))];
  const spots = p.slots.map((_, i) => at(i));
  const come = smooth(k.grow * 2.5);
  const all = parts(k);
  // A season is a field of the sky, with its name at the foot.
  all.forEach((a, i) => {
    const [x0, x1] = [art.left + a.from * each, art.left + (a.to + 1) * each];
    if (i % 2 === 0 && all.length > 1) { flat(k); c.globalAlpha = come; c.fillStyle = alpha(ink.fg, 0.025); c.fillRect(x0, art.top, x1 - x0, ah); }
    if (a.label) tag(k, a.label, x0 + 8 * u, art.top + 18 * u, { size: 16, align: "left", color: a.champion ? ink.gold : ink.mute, a: come });
  });
  // Races follow each other along a thread that can only just be seen.
  lit(k); c.strokeStyle = ink.fg; c.lineWidth = 1 * u; c.globalAlpha = 0.13 * come; c.beginPath();
  spots.forEach(([x, y], i) => { if (turn(k.grow, i, n, 0.2) > 0 && own[i] != null) { if (i && own[i - 1] != null) c.lineTo(x, y); else c.moveTo(x, y); } }); c.stroke();
  // From win to win of one driver.
  const wins = p.slots.flatMap((_, i) => (best[i]?.place === 1 ? [i] : []));
  wins.forEach((i, j) => {
    const before = wins.slice(0, j).findLast((q) => best[q]!.who === best[i]!.who);
    const g = smooth(turn(k.grow, i, n, 0.25));
    if (before == null || g <= 0) return;
    const [a, b] = [spots[before], spots[i]];
    const q: P = [mix(a[0], b[0], g), mix(a[1], b[1], g)];
    tube(k, () => { c.moveTo(a[0], a[1]); if (Math.abs(a[1] - b[1]) < 4 * u) c.quadraticCurveTo((a[0] + q[0]) / 2, a[1] - Math.min(ah * 0.045, (q[0] - a[0]) * 0.2), q[0], q[1]); else c.lineTo(q[0], q[1]); }, k.hue(best[i]!.color), 1.3 * u, 0.55, k.hot, 0.75);
  });
  p.slots.forEach((s, i) => {
    const g = smooth(turn(k.grow, i, n, 0.2));
    if (g <= 0) return;
    const [x, y] = spots[i];
    const dim = dimOf(k, i);
    if (own[i] == null) { flat(k); c.globalAlpha = 0.85 * g * dim; c.strokeStyle = k.bad; c.lineWidth = 2 * u; const r = 5 * u; c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); return; }
    const win = best[i]!.place === 1;
    const col = k.hue(best[i]!.color);
    const r = (2.2 + 6.5 * own[i]! ** 2) * u;
    glow(k, x, y, r * (win ? 7 : 4), col, (win ? 0.6 : 0.3) * g * dim);
    flat(k); c.globalAlpha = g * dim; c.fillStyle = win ? k.hot : col;
    if (win) { const long = r * 3.4; shape(c, Array.from({ length: 8 }, (_, j): P => { const a = (j / 8) * TAU - Math.PI / 2; const q = j % 2 ? r * 0.55 : long; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; })); c.fill(); }
    c.beginPath(); c.arc(x, y, win ? r * 0.9 : r * 0.8, 0, TAU); c.fill();
    if (k.at === i) tag(k, s.code, clamp(x, art.left + 30 * u, art.right - 30 * u), y + 46 * u, { size: 19 });
  });
  return (x, y) => { let [near, d] = [-1, Math.max(26 * u, each)]; spots.forEach(([a, b], i) => { const q = Math.hypot(a - x, b - y); if (q < d) [near, d] = [i, q]; }); return near; };
}

/** A band of silk through the races: as wide as the finish was good, one knot where there was no place. */
export function ribbon(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const [best, own] = [bestAt(k), worth(k)];
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  const mid = (art.top + art.base) / 2;
  const each = aw / n;
  const swing = clamp(n / 14, 1, 2.6);
  const broad = ah * 0.27;
  /** A value between two races, softly. */
  const value = (x: number) => { const t = clamp(x / each - 0.5, 0, n - 1); const i = Math.min(n - 1, Math.floor(t)); const e = smooth(t - i); return mix(own[i] ?? 0, own[Math.min(n - 1, i + 1)] ?? 0, e); };
  const line = (x: number) => mid + Math.sin((x / aw) * TAU * swing * 0.5 + 0.6) * ah * 0.2;
  const upTo = aw * out(clamp(k.grow * 1.05));
  const threads = 46;
  const steps = clamp(Math.round(n * 7), 160, 520);
  glow(k, art.left + aw * 0.5, mid, aw * 0.42, k.main, 0.16 * smooth(k.grow * 2));
  const paint = c.createLinearGradient(art.left, 0, art.right, 0);
  // At most so many colours as a gradient takes without a seam: one in the middle of each race.
  p.slots.forEach((_, i) => paint.addColorStop(clamp((i + 0.5) / n), alpha(own[i] == null ? k.bad : k.hue(best[i]!.color), own[i] == null ? 0.5 : 0.35 + 0.65 * own[i]!)));
  lit(k); c.lineJoin = "round"; c.lineCap = "round";
  for (let j = 0; j < threads; j++) {
    const v = (j / (threads - 1)) * 2 - 1;
    c.beginPath();
    for (let s = 0; s <= steps; s++) {
      const x = (s / steps) * aw;
      if (x > upTo) break;
      // The band turns about itself: its threads change sides without its edges coming closer than the value.
      const roll = Math.sin(v * Math.PI * 0.5 + Math.sin((x / aw) * TAU * swing + j * 0.012) * 0.55);
      const y = line(x) + (roll * 0.5) * (6 * u + broad * 1.9 * value(x));
      if (s) c.lineTo(art.left + x, y); else c.moveTo(art.left + x, y);
    }
    const edge = j === 0 || j === threads - 1;
    c.strokeStyle = paint; c.globalAlpha = (edge ? 0.95 : 0.3 + 0.18 * Math.sin(j * 0.9)) * (k.at >= 0 ? 0.55 : 1); c.lineWidth = (edge ? 2.2 : 1.3) * u; c.stroke();
  }
  p.slots.forEach((s, i) => {
    const x = (i + 0.5) * each;
    if (x > upTo) return;
    const [ax, y] = [art.left + x, line(x)];
    const half = 3 * u + broad * 0.95 * (own[i] ?? 0);
    const win = best[i]?.place === 1;
    if (own[i] == null) { flat(k); c.globalAlpha = 0.9 * dimOf(k, i); c.fillStyle = k.bad; c.beginPath(); c.arc(ax, y, 4 * u, 0, TAU); c.fill(); }
    else if (win) {
      glow(k, ax, y, half * 0.9, k.hue(best[i]!.color), 0.3 * dimOf(k, i));
      flat(k); c.globalAlpha = 0.95 * dimOf(k, i); c.fillStyle = isMany(k) ? k.hue(best[i]!.color) : k.hot; c.fillRect(ax - 1.4 * u, y - half, 2.8 * u, half * 2);
    }
    if (k.at === i) { flat(k); c.globalAlpha = 1; c.fillStyle = ink.fg; c.fillRect(ax - 1.4 * u, y - half, 2.8 * u, half * 2); tag(k, s.code, clamp(ax, art.left + 30 * u, art.right - 30 * u), y - half - 14 * u, { size: 20 }); }
  });
  for (const a of p.arcs) { const x = art.left + a.from * each; flat(k); c.globalAlpha = 0.5 * smooth(k.grow * 3 - 0.5); c.fillStyle = ink.mute; c.fillRect(x, art.base - 26 * u, 1.4 * u, 26 * u); tag(k, a.label, x + 8 * u, art.base - 6 * u, { size: 16, align: "left", color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 0.5) }); }
  return (x, y) => { const i = Math.floor((x - art.left) / each); if (i < 0 || i >= n) return -1; const m = (i + 0.5) * each; return Math.abs(y - line(m)) <= Math.max(26 * u, broad * (own[i] ?? 0) + 14 * u) ? i : -1; };
}

/** One beam into a prism, and every race as a ray out of it: the best finish on top, the worst at the foot. */
export function prism(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const [best, own] = [bestAt(k), worth(k)];
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  const side = Math.min(ah * 0.5, aw * 0.36);
  const [cx, cy] = [art.left + aw * 0.27, (art.top + art.base) / 2];
  const tri: P[] = [[cx, cy - side * 0.58], [cx + side * 0.5, cy + side * 0.29], [cx - side * 0.5, cy + side * 0.29]];
  const ranked = p.slots.map((_, i) => i).sort((a, b) => (own[b] ?? -1) - (own[a] ?? -1) || a - b);
  const place: number[] = [];
  ranked.forEach((i, r) => { place[i] = r; });
  const enter: P = [cx - side * 0.25, cy - side * 0.145];
  const leave = (r: number): P => { const t = mix(0.36, 0.7, (r + 0.5) / n); return [mix(tri[0][0], tri[1][0], t), mix(tri[0][1], tri[1][1], t)]; };
  const end = (r: number): P => [art.right, mix(art.top + 6 * u, art.base - 6 * u, (r + 0.5) / n)];
  const each = (ah - 12 * u) / n;
  const beam = smooth(k.grow * 3.2);
  // White light goes in.
  lit(k);
  const from: P = [art.left, cy + side * 0.2];
  tube(k, () => { c.moveTo(from[0], from[1]); c.lineTo(mix(from[0], enter[0], beam), mix(from[1], enter[1], beam)); }, ink.paper ? ink.fg : "#ffffff", 2.6 * u, 0.9, k.hot);
  const through = smooth(k.grow * 3.2 - 0.9);
  p.slots.forEach((s, i) => {
    const r = place[i];
    const g = out(clamp(k.grow * 2.2 - 0.6 - (r / n) * 0.5));
    if (through <= 0) return;
    const [a, b] = [leave(r), end(r)];
    const win = best[i]?.place === 1;
    const col = own[i] == null ? k.bad : k.hue(best[i]!.color);
    const dim = dimOf(k, i, 0.22);
    // Inside the glass the light only begins to part.
    lit(k); c.globalAlpha = 0.16 * through * dim; c.strokeStyle = col; c.lineWidth = 1 * u; c.beginPath(); c.moveTo(enter[0], enter[1]); c.lineTo(mix(enter[0], a[0], through), mix(enter[1], a[1], through)); c.stroke();
    if (g <= 0) return;
    const tip: P = [mix(a[0], b[0], g), mix(a[1], b[1], g)];
    const wide = each * (own[i] == null ? 0.16 : 0.24 + 0.66 * own[i]!);
    const light = c.createLinearGradient(a[0], 0, b[0], 0);
    light.addColorStop(0, alpha(win && !isMany(k) ? k.hot : col, 0.95)); light.addColorStop(1, alpha(col, own[i] == null ? 0.35 : 0.3 + 0.6 * own[i]!));
    const [w0, w1] = [Math.max(0.5 * u, (wide * side * 0.3) / ah), mix(0.5 * u, wide, g)];
    c.globalAlpha = dim * (ink.paper ? 0.9 : 0.85); c.fillStyle = light; shape(c, [[a[0], a[1] - w0 / 2], [tip[0], tip[1] - w1 / 2], [tip[0], tip[1] + w1 / 2], [a[0], a[1] + w0 / 2]]); c.fill();
    if (k.at === i) tag(k, s.code, b[0] - 14 * u, b[1] + 6 * u, { size: 20, align: "right" });
  });
  // The glass.
  flat(k); c.globalAlpha = 1;
  const glass = c.createLinearGradient(tri[2][0], tri[2][1], tri[0][0], tri[0][1]);
  glass.addColorStop(0, alpha(k.main, 0.05)); glass.addColorStop(1, alpha(ink.fg, 0.12));
  c.fillStyle = glass; shape(c, tri); c.fill();
  glow(k, cx, cy, side * 0.8, k.main, 0.16);
  lit(k); tube(k, () => { shapeOf(c, tri); }, ink.paper ? ink.fg : k.main, 2 * u, 0.6, k.hot, smooth(k.grow * 3));
  flat(k);
  return (x, y) => { let [near, d] = [-1, Math.max(each * 0.6, 8 * u)]; if (x < leave(0)[0]) return -1; for (let i = 0; i < n; i++) { const [a, b] = [leave(place[i]), end(place[i])]; const t = (x - a[0]) / (b[0] - a[0]); if (t < 0 || t > 1.02) continue; const q = Math.abs(mix(a[1], b[1], t) - y); if (q < d) [near, d] = [i, q]; } return near; };
}
/** The outline of a shape within a path that has already begun. */
const shapeOf = (c: CanvasRenderingContext2D, l: readonly P[]) => { l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
