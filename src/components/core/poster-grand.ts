import { alpha, clamp, mix, out, smooth, TAU, tube, turn } from "@/components/stage/light";
import { bestAt, isMany, type Hit } from "./poster-designs";
import { flat, glow, lit, mono, tag, type Box, type Press } from "./poster-kit";
import { worth } from "./poster-more";

/** Five more designs: an iris with a bundle of fibres for every race, curtains of light, a strand with a rung for every race, worlds around the career, and two wings. */

/** The same number for the same mark every time: nothing jumps while a poster is drawn. */
const noise = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
type Arc = Press["p"]["arcs"][number];
const parts = (k: Press): Arc[] => (k.p.arcs.length ? k.p.arcs : [{ label: "", from: 0, to: k.p.slots.length - 1, place: null, champion: false }]);
const sign = (a: Arc) => (a.champion ? `${a.label}, champion` : a.place != null ? `${a.label}, P${a.place}` : a.label);
const dimOf = (k: Press, i: number, low = 0.3) => (k.at >= 0 && k.at !== i ? low : 1);
/** The slot whose spot is nearest, within `far`. */
const nearest = (spots: (readonly [number, number] | undefined)[], far: number): Hit => (x, y) => { let [near, d] = [-1, far]; spots.forEach((s, i) => { if (!s) return; const q = Math.hypot(s[0] - x, s[1] - y); if (q < d) [near, d] = [i, q]; }); return near; };

/** An eye: clockwise by date, a bundle of fibres for every race that reaches as far out as the result was good. */
export function iris(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const all = parts(k);
  const n = p.slots.length;
  const [cx, cy] = [(art.left + art.right) / 2, (art.top + art.base) / 2];
  const R = Math.min(art.right - art.left, art.base - art.top) / 2 - 30 * u;
  const hole = R * 0.25;
  // A gap where one season ends and the next begins.
  const gap = all.length > 1 ? Math.min(0.05, 0.5 / all.length) : 0;
  const each = (TAU - gap * (all.length > 1 ? all.length : 0)) / n;
  const angle = (i: number) => -Math.PI / 2 + gap * (0.5 + Math.max(0, all.findIndex((a) => i >= a.from && i <= a.to))) + (i + 0.5) * each;
  const reach = (i: number) => (own[i] == null ? 0.05 : 0.14 + 0.86 * own[i]! ** 1.15);
  const strands = clamp(Math.round(1500 / n), 9, 90);
  glow(k, cx, cy, R * 1.25, k.main, 0.2 * smooth(k.grow * 2));
  p.slots.forEach((s, i) => {
    const g = out(turn(k.grow, i, n, 0.35));
    if (g <= 0) return;
    const win = best[i]?.place === 1;
    const col = own[i] == null ? k.bad : k.hue(best[i]!.color);
    const dim = dimOf(k, i, 0.22);
    const long = (R - hole) * reach(i) * g;
    const shade = c.createRadialGradient(cx, cy, hole, cx, cy, hole + Math.max(4, long));
    shade.addColorStop(0, alpha(col, 0.15)); shade.addColorStop(0.3, alpha(col, 0.85)); shade.addColorStop(0.8, col); shade.addColorStop(1, win && !isMany(k) ? k.hot : alpha(col, 0.9));
    lit(k);
    // The fibres of a race differ a little so that it looks grown; its longest one is the value.
    for (const layer of [0, 1]) {
      c.beginPath();
      for (let j = 0; j < strands; j++) {
        if (j % 2 !== layer) continue;
        const [a1, a2, a3] = [noise(i * 131 + j * 7), noise(i * 53 + j * 29 + 5), noise(i * 17 + j * 71 + 9)];
        const from = angle(i) + (((j + 0.5) / strands - 0.5) * 0.94 + (a1 - 0.5) * 0.06) * each;
        const to = angle(i) + (((j + 0.5) / strands - 0.5) * 0.82) * each;
        const r = hole + long * (j === strands >> 1 ? 1 : 1 - 0.24 * a2 * a2 - 0.1 * Math.abs((j + 0.5) / strands - 0.5));
        const bend = (a3 - 0.5) * each * 0.55;
        const m = (hole + r) / 2;
        c.moveTo(cx + Math.cos(from) * hole, cy + Math.sin(from) * hole);
        c.quadraticCurveTo(cx + Math.cos(from + bend) * m, cy + Math.sin(from + bend) * m, cx + Math.cos(to) * r, cy + Math.sin(to) * r);
      }
      c.strokeStyle = shade; c.lineCap = "round";
      c.lineWidth = (layer ? 2.6 : 1.1) * u; c.globalAlpha = (layer ? (ink.paper ? 0.34 : 0.16) : 0.62) * dim * (win ? 1 : isMany(k) ? 0.9 : 0.7); c.stroke();
    }
    if (win) glow(k, cx + Math.cos(angle(i)) * (hole + long), cy + Math.sin(angle(i)) * (hole + long), Math.min(R * 0.12, each * R * 1.3), col, (isMany(k) ? 0.22 : 0.4) * dim);
    if (k.at === i) tag(k, s.code, cx + Math.cos(angle(i)) * (hole + long + 24 * u), cy + Math.sin(angle(i)) * (hole + long + 24 * u) + 6 * u);
  });
  // The rim, a piece for each season, and the pupil with what it is about.
  for (const a of all) {
    const come = smooth(k.grow * 2.4 - 0.4);
    const [f, t] = [angle(a.from) - each / 2, angle(a.to) + each / 2];
    flat(k); c.globalAlpha = 0.9 * come; c.strokeStyle = a.champion ? ink.gold : ink.line; c.lineWidth = (a.champion ? 3 : 1.6) * u; c.lineCap = "butt"; c.beginPath(); c.arc(cx, cy, R + 8 * u, f, mix(f, t, come)); c.stroke();
    if (a.label) { const m = (f + t) / 2; tag(k, a.label, cx + Math.cos(m) * (R + 12 * u), cy + Math.sin(m) * (R + 12 * u) + 6 * u, { size: 16, color: a.champion ? ink.gold : ink.mute, a: come }); }
  }
  flat(k); c.fillStyle = ink.bg; c.beginPath(); c.arc(cx, cy, hole, 0, TAU); c.fill();
  lit(k); tube(k, () => c.arc(cx, cy, hole, 0, TAU), k.main, 1.6 * u, 0.8, k.hot, smooth(k.grow * 3));
  centre(k, cx, cy, hole * 1.5);
  return (x, y) => { const d = Math.hypot(x - cx, y - cy); if (d < hole || d > R * 1.04) return -1; const a = Math.atan2(y - cy, x - cx); for (let i = 0; i < n; i++) { const q = Math.abs(((a - angle(i) + Math.PI * 5) % TAU) - Math.PI); if (q <= each / 2) return i; } return -1; };
}

/** The figure in the middle of a round design. */
function centre(k: Press, x: number, y: number, room: number) {
  const { c, p, ink } = k;
  flat(k); c.globalAlpha = smooth(k.grow * 3); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = ink.fg;
  c.font = `850 100px ${ink.sans}`;
  const px = Math.min(room * 0.46, ((room * 0.8) / (c.measureText(p.centre.value).width || 1)) * 100);
  c.font = `850 ${px}px ${ink.sans}`; c.fillText(p.centre.value, x, y + px * 0.2);
  mono(k, Math.max(10 * k.u, room * 0.085), 600); c.fillStyle = ink.mute; c.fillText(p.centre.label, x, y + px * 0.2 + room * 0.16);
  c.globalAlpha = 1; c.textAlign = "left";
}

/** Curtains of light in the night: a curtain for each season, the newest in front, as high at every race as its result was good. */
export function aurora(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const all = parts(k);
  const [wide, tall] = [art.right - art.left, art.base - art.top];
  const m = all.length;
  const most = Math.max(...all.map((a) => a.to - a.from + 1));
  const room = 34 * u;
  const lane = (tall - room) / (m === 1 ? 1 : 1 + (m - 1) * 0.62);
  const up = lane * (m === 1 ? 0.86 : 0.92);
  const spots: [number, number][] = [];
  all.forEach((a, j) => {
    const come = out(turn(k.grow, j, m, 0.7));
    const n = a.to - a.from + 1;
    const step = wide / (m === 1 ? n : most);
    const x0 = art.left + (wide - step * n) / 2;
    const base = art.base - room - (m - 1 - j) * lane * 0.62;
    // The hem of the curtain folds; it says nothing, so it stays small beside the heights.
    const hem = (x: number) => base - Math.sin((x - art.left) / (wide * 0.13) + j * 2.1) * up * 0.035 - Math.sin((x - art.left) / (wide * 0.047) + j) * up * 0.014;
    // Between two races the light runs from one height to the other.
    const at = (x: number) => { const q = clamp((x - x0) / step - 0.5, 0, n - 1); const i = Math.floor(q); const t = smooth(q - i); return mix(own[a.from + i] ?? 0, own[Math.min(a.to, a.from + i + 1)] ?? 0, t); };
    const colAt = (x: number) => { const i = a.from + clamp(Math.floor((x - x0) / step), 0, n - 1); return own[i] == null ? null : k.hue(best[i]!.color); };
    // What stands behind the curtain fades towards its hem.
    if (j) { flat(k); const f = c.createLinearGradient(0, base - up * 0.75, 0, base); f.addColorStop(0, alpha(k.ink.bg, 0)); f.addColorStop(1, alpha(k.ink.bg, 0.8)); c.fillStyle = f; c.fillRect(art.left - 60 * u, base - up * 0.75, wide + 120 * u, up * 0.75 + 20 * u); }
    lit(k);
    const w = Math.max(1.5 * u, wide / 520);
    for (let x = x0 + w / 2, q = 0; x < x0 + step * n; x += w, q++) {
      const v = at(x);
      const col = colAt(x);
      if (!col || v <= 0.004) continue;
      const i = a.from + clamp(Math.floor((x - x0) / step), 0, n - 1);
      const ray = 0.55 + 0.45 * noise(q * 3 + j * 911) * (0.6 + 0.4 * Math.sin(q * 0.31));
      const y = hem(x);
      const h = up * (0.05 + 0.95 * v ** 1.25) * come;
      const f = c.createLinearGradient(0, y, 0, y - h);
      const strong = (ink.paper ? 0.75 : 0.62) * ray * dimOf(k, i, 0.25);
      f.addColorStop(0, alpha(col, strong)); f.addColorStop(0.12, alpha(col, strong * 0.8)); f.addColorStop(0.7, alpha(col, strong * 0.28)); f.addColorStop(1, alpha(col, 0));
      c.globalAlpha = 1; c.fillStyle = f; c.fillRect(x - w / 2, y - h, w * 1.05, h);
    }
    const color = k.hue(isMany(k) ? p.courses[0]?.color : best.slice(a.from, a.to + 1).findLast((x) => x)?.color);
    tube(k, () => { const s = 160; for (let q = 0; q <= s; q++) { const x = mix(x0, x0 + step * n, (q / s) * come); if (q) c.lineTo(x, hem(x)); else c.moveTo(x, hem(x)); } }, color, 1.8 * u, 0.8, k.hot, 1);
    for (let i = a.from; i <= a.to; i++) {
      const x = x0 + (i - a.from + 0.5) * step;
      const top = hem(x) - up * (0.05 + 0.95 * (own[i] ?? 0) ** 1.25) * come;
      spots[i] = [x, mix(hem(x), top, 0.4)];
      const dim = dimOf(k, i);
      if (own[i] == null) { flat(k); c.globalAlpha = 0.9 * dim; c.fillStyle = k.bad; c.fillRect(x - 3 * u, hem(x) - 3 * u, 6 * u, 6 * u); }
      else if (best[i]!.place === 1 && !isMany(k)) {
        const col = k.hue(best[i]!.color);
        glow(k, x, top, Math.min(step * 0.9, 46 * u), col, 0.7 * dim);
        flat(k); c.globalAlpha = dim; c.fillStyle = k.hot; c.beginPath(); c.arc(x, top, Math.min(step * 0.16, 5.5 * u), 0, TAU); c.fill();
      }
      if (k.at === i) tag(k, p.slots[i].code, x, top - 14 * u);
      else if (m === 1 && step > 30 * u) tag(k, p.slots[i].code, x, base + 28 * u, { size: 13, color: ink.mute, a: come });
    }
    if (a.label && m > 1) tag(k, sign(a), art.left, base + 26 * u, { size: 16, align: "left", color: a.champion ? ink.gold : ink.mute, a: smooth(come * 2 - 1) });
  });
  flat(k); c.textAlign = "left";
  const far = wide / most;
  return (x, y) => { let [near, d] = [-1, Infinity]; spots.forEach(([a, b], i) => { const [dx, dy] = [Math.abs(a - x), Math.abs(b - y)]; if (dx < far * 0.6 && dy < lane * 0.5 && dx + dy < d) [near, d] = [i, dx + dy]; }); return near; };
}

/** Two strands that wind around each other from the first race to the last, with a rung for every race. */
export function helix(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const all = parts(k);
  const n = p.slots.length;
  const [wide, tall] = [art.right - art.left, art.base - art.top];
  const lying = wide > tall * 1.25;
  const [long, across] = lying ? [wide, tall] : [tall, wide];
  const amp = Math.min(across * 0.4, long * 0.24);
  const turns = clamp(Math.max(long / (amp * 3.4), n / 26), 1, 5);
  /** `s` 0 to 1 from the first race to the last, `o` -1 to 1 from one strand to the other: where that is, and how near. */
  const at = (s: number, o: number): [number, number, number] => {
    const a = s * turns * TAU + 0.5;
    const near = Math.sin(a) * o;
    const off = Math.cos(a) * o * amp * (1 + near * 0.08);
    const lean = near * amp * 0.16;
    const l = (0.02 + 0.96 * s) * long;
    return lying ? [art.left + l + lean, (art.top + art.base) / 2 + off, near] : [(art.left + art.right) / 2 + off, art.top + l + lean, near];
  };
  const till = out(k.grow * 1.1);
  const spots = p.slots.map((_, i) => at((i + 0.5) / n, 0));
  const spot = (i: number): [number, number] => [spots[i][0], spots[i][1]];
  const size = Math.min((long / n) * 0.3, 9 * u);
  const colorOf = (i: number) => k.hue(isMany(k) ? p.courses[0]?.color : (best[i] ?? best.findLast((b) => b))?.color);
  const strand = (o: number, front: boolean) => {
    const m = Math.ceil(turns * 90);
    for (let q = 0; q < m; q++) {
      const [s0, s1] = [q / m, Math.min(till, (q + 1.15) / m)];
      if (s0 >= till) return;
      const [x0, y0, z] = at(s0, o); const [x1, y1] = at(s1, o);
      if (z > 0 !== front) continue;
      const near = 0.5 + 0.5 * z;
      lit(k); tube(k, () => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, colorOf(clamp(Math.floor(s0 * n), 0, n - 1)), mix(1.6, 5.2, near) * u, mix(0.35, 1, near), front ? k.hot : colorOf(clamp(Math.floor(s0 * n), 0, n - 1)), mix(0.5, 1, near));
    }
  };
  glow(k, (art.left + art.right) / 2, (art.top + art.base) / 2, Math.max(wide, tall) * 0.55, k.main, 0.12);
  strand(-1, false); strand(1, false);
  p.slots.forEach((s, i) => {
    const t = (i + 0.5) / n;
    const g = smooth(turn(k.grow, i, n, 0.25));
    if (g <= 0) return;
    const dim = dimOf(k, i);
    const v = own[i];
    const [ax, ay] = at(t, -1); const [bx, by, bz] = at(t, 1);
    flat(k); c.globalAlpha = 0.8 * g * dim; c.strokeStyle = v == null ? alpha(k.bad, 0.7) : ink.line; c.lineWidth = 1.4 * u; c.lineCap = "round";
    if (v == null) c.setLineDash([5 * u, 6 * u]);
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.setLineDash([]);
    if (v != null) {
      // Lit from one strand towards the other, as far as the result was good.
      const win = best[i]!.place === 1 && !isMany(k);
      const col = k.hue(best[i]!.color);
      const to = v * g;
      const [ex, ey] = [mix(ax, bx, to), mix(ay, by, to)];
      const f = c.createLinearGradient(ax, ay, ex + 0.01, ey + 0.01); f.addColorStop(0, alpha(col, 0.35)); f.addColorStop(1, win ? k.hot : col);
      lit(k); tube(k, () => { c.moveTo(ax, ay); c.lineTo(ex, ey); }, f, clamp(size * 0.42, 1.4 * u, 4 * u), win ? 1 : 0.6, win ? k.hot : f, dim * (0.6 + 0.4 * (0.5 + 0.5 * bz)));
      if (win) glow(k, ex, ey, size * 5, col, 0.7 * dim);
      flat(k); c.globalAlpha = dim * g; c.fillStyle = win ? k.hot : col; c.beginPath(); c.arc(ex, ey, size * (win ? 0.85 : 0.6), 0, TAU); c.fill();
    }
    if (k.at === i) { const [x, y] = spot(i); tag(k, s.code, x, y - 14 * u); }
  });
  strand(-1, true); strand(1, true);
  if (all.length > 1) for (const a of all) {
    const s = a.from / n;
    const come = smooth(k.grow * 3 - 1);
    if (lying) { const x = at(s, 0)[0]; tag(k, sign(a), x, art.base - 4 * u, { size: 16, align: "left", color: a.champion ? ink.gold : ink.mute, a: come }); }
    else { const y = art.top + (0.02 + 0.96 * s) * long; flat(k); c.globalAlpha = come; c.strokeStyle = ink.line; c.lineWidth = 1.4 * u; c.beginPath(); c.moveTo(art.left, y); c.lineTo(art.left + 60 * u, y); c.stroke(); tag(k, sign(a), art.left, y + 24 * u, { size: 16, align: "left", color: a.champion ? ink.gold : ink.mute, a: come }); }
  }
  flat(k); c.textAlign = "left";
  return lying ? (x, y) => (y < art.top || y > art.base ? -1 : clampSlot(((x - art.left) / long - 0.02) / 0.96, n)) : (x, y) => (Math.abs(x - (art.left + art.right) / 2) > amp * 1.2 ? -1 : clampSlot(((y - art.top) / long - 0.02) / 0.96, n));
}
const clampSlot = (s: number, n: number) => (s < 0 || s >= 1 ? -1 : Math.floor(s * n));

/** Worlds around the career: an orbit for each season, the first innermost, and a world for every race. */
export function orbits(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const seasons = parts(k);
  // A single season is laid on several orbits, eight races each, so that its worlds have room.
  const rings: (Arc & { year?: Arc })[] = seasons.length > 1 ? seasons.map((a) => ({ ...a, year: a })) : Array.from({ length: Math.ceil((seasons[0].to + 1) / 8) }, (_, j) => ({ ...seasons[0], label: "", from: j * 8, to: Math.min(seasons[0].to, j * 8 + 7) }));
  const [cx, cy] = [(art.left + art.right) / 2, (art.top + art.base) / 2];
  const [hw, hh] = [(art.right - art.left) / 2, (art.base - art.top) / 2];
  const lean = -0.3;
  const m = rings.length;
  const flatness = clamp(hh / hw, 0.36, 0.74);
  const R = Math.min(hw * 0.98, hh / Math.hypot(flatness * Math.cos(lean), Math.sin(lean)) * 0.94);
  const core = R * 0.2;
  const radius = (j: number) => mix(core, R, (j + 1) / m) * (m === 1 ? 0.82 : 0.96);
  const place = (j: number, a: number): [number, number, number] => { const [x, y] = [Math.cos(a) * radius(j), Math.sin(a) * radius(j) * flatness]; return [cx + x * Math.cos(lean) - y * Math.sin(lean), cy + x * Math.sin(lean) + y * Math.cos(lean), Math.sin(a)]; };
  const worlds = rings.flatMap((r, j) => Array.from({ length: r.to - r.from + 1 }, (_, q) => {
    const n = r.to - r.from + 1;
    const [x, y, z] = place(j, -Math.PI / 2 + ((q + 0.5) / n) * TAU + j * 0.35);
    const space = Math.min((TAU * radius(j) * mix(flatness, 1, 0.4)) / n / 2.3, (R - core) / m / 2 / 1.05, R * 0.105);
    return { i: r.from + q, x, y, z, r: space * (own[r.from + q] == null ? 0.2 : 0.24 + 0.76 * Math.sqrt(own[r.from + q]!)) * (1 + 0.12 * z) };
  }));
  const ring = (j: number, front: boolean) => {
    const come = out(turn(k.grow, j, m, 0.6));
    lit(k);
    tube(k, () => { const s = 90; for (let q = 0; q <= s; q++) { const [x, y] = place(j, (front ? 0 : Math.PI) + (q / s) * Math.PI * come); if (q) c.lineTo(x, y); else c.moveTo(x, y); } }, rings[j].champion ? ink.gold : k.main, (front ? 1.7 : 1.1) * u, front ? 0.55 : 0.28, k.hot, front ? 0.8 : 0.45);
  };
  const world = (w: (typeof worlds)[number]) => {
    const g = out(turn(k.grow, w.i, p.slots.length, 0.3));
    if (g <= 0) return;
    const r = Math.max(1.6 * u, w.r * g);
    const dim = dimOf(k, w.i);
    const win = best[w.i]?.place === 1;
    const v = own[w.i];
    if (v == null) { flat(k); c.globalAlpha = 0.9 * dim; c.strokeStyle = k.bad; c.lineWidth = 1.6 * u; c.fillStyle = ink.bg; c.beginPath(); c.arc(w.x, w.y, Math.max(4 * u, r), 0, TAU); c.fill(); c.stroke(); return; }
    const col = k.hue(best[w.i]!.color);
    const white = win && !isMany(k);
    if (win) glow(k, w.x, w.y, r * (white ? 2.4 : 1.8), col, (white ? 0.45 : 0.3) * dim);
    flat(k); c.globalAlpha = 1; c.fillStyle = ink.bg; c.beginPath(); c.arc(w.x, w.y, r, 0, TAU); c.fill();
    // The light comes from the middle, so every world has a day and a night.
    const away = Math.hypot(w.x - cx, w.y - cy) || 1;
    const [lx, ly] = [w.x - ((w.x - cx) / away) * r * 0.5, w.y - ((w.y - cy) / away) * r * 0.5];
    c.globalAlpha = dim;
    if (k.ground === "colour") c.fillStyle = alpha(col, white ? 1 : 0.35 + 0.5 * v);
    else { const f = c.createRadialGradient(lx, ly, 0, lx, ly, r * 1.55); f.addColorStop(0, white ? k.hot : ink.paper ? col : alpha(col, 1)); f.addColorStop(0.35, white ? alpha(k.hot, 0.92) : alpha(col, 0.88)); f.addColorStop(1, alpha(col, ink.paper ? 0.3 : 0.1)); c.fillStyle = f; }
    c.beginPath(); c.arc(w.x, w.y, r, 0, TAU); c.fill();
    if (white && r > 7 * u) { c.strokeStyle = col; c.lineWidth = Math.max(1.4 * u, r * 0.09); c.beginPath(); c.ellipse(w.x, w.y, r * 1.7, r * 0.5, lean, -0.35, Math.PI + 0.35); c.stroke(); }
    if (r > 15 * u && k.at !== w.i) { mono(k, clamp(r / u / 2.6, 8, 15) * u, 700); c.globalAlpha = 0.9 * dim * g; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = white || (ink.paper ? false : v > 0.55) || k.ground === "colour" ? (ink.paper && k.ground !== "colour" ? "#ffffff" : ink.bg) : ink.fg; c.fillText(p.slots[w.i].code, w.x, w.y); c.textBaseline = "alphabetic"; }
    if (k.at === w.i) tag(k, p.slots[w.i].code, w.x, w.y - r - 10 * u);
  };
  rings.forEach((_, j) => ring(j, false));
  for (const w of worlds.filter((x) => x.z < 0).sort((a, b) => a.z - b.z)) world(w);
  glow(k, cx, cy, core * 3.2, k.main, 0.5 * smooth(k.grow * 3));
  flat(k); c.fillStyle = ink.bg; c.globalAlpha = 0.92; c.beginPath(); c.arc(cx, cy, core * 0.72, 0, TAU); c.fill();
  lit(k); tube(k, () => c.arc(cx, cy, core * 0.72, 0, TAU), k.main, 2.2 * u, 1, k.hot, smooth(k.grow * 3));
  centre(k, cx, cy, core * 1.15);
  rings.forEach((_, j) => ring(j, true));
  for (const w of worlds.filter((x) => x.z >= 0).sort((a, b) => a.z - b.z)) world(w);
  rings.forEach((r, j) => { if (!r.year?.label) return; const [x, y] = place(j, Math.PI * 1.0); tag(k, r.year.label, x, y + 5 * u, { size: 14, color: r.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 1.2) }); });
  flat(k); c.textAlign = "left";
  const at: [number, number][] = []; for (const w of worlds) at[w.i] = [w.x, w.y];
  return nearest(at, Math.max(26 * u, R * 0.09));
}

/** Two wings with a feather for every race; the left one mirrors the right, as wings do. */
export function wings(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const all = parts(k);
  const n = p.slots.length;
  const [cx, hw, hh] = [(art.left + art.right) / 2, (art.right - art.left) / 2, (art.base - art.top) / 2];
  // From the lowest feather, the first race, to the highest, the newest.
  const [low, high] = [0.92, -1.12];
  const gap = all.length > 1 ? 0.045 : 0;
  const each = (low - high - gap * (all.length - 1)) / n;
  const angle = (i: number) => low - (i + 0.5) * each - gap * Math.max(0, all.findIndex((a) => i >= a.from && i <= a.to));
  const L = Math.min(hw * 1.0, (hh * 2) / (Math.sin(-high) + Math.sin(low)) * 0.98);
  const cy = (art.top + art.base) / 2 + (L * (Math.sin(-high) - Math.sin(low))) / 2;
  const root = L * 0.09;
  const reach = (i: number) => (own[i] == null ? 0.2 : 0.3 + 0.7 * own[i]! ** 1.1);
  const tip = (i: number, side: number, r = L * reach(i)): [number, number] => [cx + Math.cos(angle(i)) * r * side, cy + Math.sin(angle(i)) * r];
  const spots: [number, number][] = [];
  glow(k, cx, cy, L * 0.95, k.main, 0.2 * smooth(k.grow * 2));
  p.slots.forEach((s, i) => {
    const g = out(turn(k.grow, i, n, 0.4));
    if (g <= 0) return;
    const win = best[i]?.place === 1;
    const v = own[i];
    const col = v == null ? k.bad : k.hue(best[i]!.color);
    const dim = dimOf(k, i, 0.22);
    const r = mix(root, L * reach(i), g);
    const half = Math.max(1.1 * u, Math.min(each * r * 0.62, 26 * u));
    for (const side of [1, -1]) {
      const [x, y] = tip(i, side, r);
      if (side === 1) spots[i] = tip(i, 1, r * 0.72);
      const [ux, uy] = [Math.cos(angle(i)) * side, Math.sin(angle(i))];
      const [px, py] = [-uy * side, ux * side];
      const [ax, ay] = [cx + ux * root, cy + uy * root];
      // A feather hangs a little: its spine bends downwards.
      const sag = r * 0.07;
      const spine = (t: number): [number, number] => [mix(ax, x, t), mix(ay, y, t) + Math.sin(Math.PI * t) * sag];
      const shade = c.createLinearGradient(ax, ay, x, y);
      shade.addColorStop(0, alpha(col, 0.02)); shade.addColorStop(0.45, alpha(col, 0.3)); shade.addColorStop(0.92, alpha(col, 0.85)); shade.addColorStop(1, win && !isMany(k) ? k.hot : col);
      if (v != null) {
        lit(k); c.globalAlpha = dim * (win && !isMany(k) ? 0.7 : 0.3 + 0.35 * v); c.fillStyle = shade; c.beginPath(); c.moveTo(ax, ay);
        for (const way of [1, -1]) for (let q = 1; q <= 12; q++) { const t = way > 0 ? q / 12 : 1 - q / 12; const [sx, sy] = spine(t); const w = half * Math.sin(Math.PI * clamp(t) ** 1.7) ** 0.7 * way; c.lineTo(sx + px * w, sy + py * w); }
        c.closePath(); c.fill();
      }
      lit(k); tube(k, () => { for (let q = 0; q <= 12; q++) { const [sx, sy] = spine(q / 12); if (q) c.lineTo(sx, sy); else c.moveTo(sx, sy); } }, shade, 1.3 * u, win ? 1 : 0.5, win && !isMany(k) ? k.hot : shade, dim * (v == null ? 0.6 : 1));
      if (win) glow(k, x, y, Math.min(L * 0.1, half * 4 + 12 * u), col, (isMany(k) ? 0.2 : 0.4) * dim);
      if (win && !isMany(k)) { flat(k); c.globalAlpha = dim; c.fillStyle = k.hot; c.beginPath(); c.arc(x, y, Math.min(5 * u, half * 0.55 + 1.5 * u), 0, TAU); c.fill(); }
    }
    if (k.at === i) { const [x, y] = tip(i, 1, r + 22 * u); tag(k, s.code, x, y + 5 * u); }
  });
  // The body carries the seasons where their feathers begin.
  const [top, base] = [cy - L * 0.2, cy + L * 0.26];
  lit(k); tube(k, () => { c.moveTo(cx, mix(cy, top, smooth(k.grow * 3))); c.lineTo(cx, mix(cy, base, smooth(k.grow * 3))); }, k.main, 5 * u, 1, k.hot, 1);
  if (all.length > 1) for (const a of all) { const mid = (angle(a.from) + angle(a.to)) / 2; tag(k, a.label, cx + Math.cos(mid) * L * 0.2, cy + Math.sin(mid) * L * 0.2 + 5 * u, { size: 13, color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 1.4) }); }
  flat(k); c.textAlign = "left";
  return (x, y) => { const [dx, dy] = [Math.abs(x - cx), y - cy]; const d = Math.hypot(dx, dy); if (d < root || d > L * 1.05) return -1; const a = Math.atan2(dy, dx); let [near, q] = [-1, each]; for (let i = 0; i < n; i++) { const z = Math.abs(angle(i) - a); if (z < q) [near, q] = [i, z]; } return near; };
}
