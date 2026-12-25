import { alpha, clamp, mix, out, smooth, TAU, tube, turn } from "@/components/stage/light";
import { noise } from "@/lib/core/layout";
import { TONES } from "@/lib/core/score";
import { bestAt, isMany, type Hit } from "./poster-designs";
import { flat, glow, lit, mono, tag, type Box, type Press } from "./poster-kit";
import { worth } from "./poster-more";

/** Five more designs: the career as a seal, as a score that could be played, as a barcode, as the seeds of a sunflower and as ranges of mountains. */

/** The seasons of a poster; one without a name where there is none. */
const parts = (k: Press) => (k.p.arcs.length ? k.p.arcs : [{ label: "", from: 0, to: k.p.slots.length - 1, place: null, champion: false }]);

/** Sheet music: a note for every race on the scale the Core plays it on (`score.ts`), the better the place the higher. */
export function score(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const n = p.slots.length;
  const [aw, ah] = [art.right - art.left, art.base - art.top];
  // As many staves as give the notes room, at most so many that a staff stays readable.
  const rows = clamp(Math.round(Math.sqrt((n * ah) / aw / 3.2)), 1, Math.max(1, Math.floor(ah / (86 * u))));
  const per = Math.ceil(n / rows);
  const high = ah / rows;
  const gap = Math.min(high * 0.085, 26 * u);
  const head = 34 * u;
  const each = (aw - head - 20 * u) / per;
  const spot = (i: number): [number, number] => {
    const row = Math.floor(i / per);
    const mid = art.top + (row + 0.5) * high;
    const step = Math.round((own[i] ?? 0) * (TONES - 1));
    return [art.left + head + (i % per + 0.5) * each + 10 * u, mid + gap * 3.2 - (step / (TONES - 1)) * gap * 6.4];
  };
  for (let row = 0; row < rows; row++) {
    const mid = art.top + (row + 0.5) * high;
    const come = out(clamp(k.grow * 2 - row / rows));
    flat(k); c.strokeStyle = ink.line; c.lineWidth = 1.3 * u; c.globalAlpha = 1;
    for (let l = -2; l <= 2; l++) { c.beginPath(); c.moveTo(art.left, mid + l * gap); c.lineTo(mix(art.left, art.right, come), mid + l * gap); c.stroke(); }
    c.lineWidth = 3 * u; c.strokeStyle = ink.mute; c.beginPath(); c.moveTo(art.left, mid - gap * 2); c.lineTo(art.left, mid + gap * 2); c.stroke();
  }
  // A bar line where a season begins.
  for (const a of p.arcs) {
    const row = Math.floor(a.from / per);
    const x = art.left + head + (a.from % per) * each + 6 * u;
    const mid = art.top + (row + 0.5) * high;
    flat(k); c.globalAlpha = smooth(k.grow * 3); c.strokeStyle = ink.mute; c.lineWidth = 1.6 * u; c.beginPath(); c.moveTo(x, mid - gap * 2); c.lineTo(x, mid + gap * 2); c.stroke();
    tag(k, a.label, x, mid - gap * 4.4, { size: 15, align: "left", color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 0.5) });
  }
  const r = Math.min(gap * 0.56, each * 0.4);
  // Neighbours of one season are tied together by the line the ear follows.
  lit(k);
  for (let i = 1; i < n; i++) {
    if (own[i] == null || own[i - 1] == null || i % per === 0 || p.arcs.some((a) => a.from === i) || turn(k.grow, i, n, 0.2) <= 0) continue;
    const [q, s] = [spot(i - 1), spot(i)];
    tube(k, () => { c.moveTo(q[0], q[1]); c.bezierCurveTo(mix(q[0], s[0], 0.5), q[1], mix(q[0], s[0], 0.5), s[1], s[0], s[1]); }, k.hue(best[i]!.color), 1.1 * u, 0.4, k.hot, 0.5);
  }
  p.slots.forEach((s, i) => {
    const g = smooth(turn(k.grow, i, n, 0.2));
    if (g <= 0) return;
    const [x, y] = spot(i);
    const mid = art.top + (Math.floor(i / per) + 0.5) * high;
    const dim = k.at >= 0 && k.at !== i ? 0.35 : 1;
    const col = k.hue(best[i]?.color);
    if (own[i] == null) { flat(k); c.globalAlpha = 0.8 * g * dim; c.fillStyle = k.bad; c.fillRect(x - r, mid - gap * 0.3, r * 2, gap * 0.6); return; }
    const win = best[i]!.place === 1;
    if (win) glow(k, x, y, r * 5, col, 0.7 * dim);
    flat(k); c.globalAlpha = g * dim; c.strokeStyle = win ? k.hot : col; c.lineWidth = Math.max(1.2 * u, r * 0.22);
    const up = y > mid;
    c.beginPath(); c.moveTo(x + (up ? r : -r) * 0.92, y); c.lineTo(x + (up ? r : -r) * 0.92, y + (up ? -1 : 1) * gap * 2.6); c.stroke();
    c.fillStyle = win && !isMany(k) ? k.hot : col;
    c.beginPath(); c.ellipse(x, y, r * 1.2, r * 0.86, -0.35, 0, TAU); c.fill();
    if (k.at === i) tag(k, s.code, x, y - r - 12 * u);
  });
  c.textAlign = "left";
  return (x, y) => { let [near, d] = [-1, Math.max(each, 24 * u)]; for (let i = 0; i < n; i++) { const [a, b] = spot(i); const q = Math.hypot(a - x, (b - y) * 0.6); if (q < d) [near, d] = [i, q]; } return near; };
}

/** A barcode: a bar for every race, as broad as it was good. */
export function barcode(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const n = p.slots.length;
  const wide = art.right - art.left;
  const foot = 52 * u;
  const breaks = parts(k).length - 1;
  const gap = Math.min(wide * 0.018, 20 * u);
  const each = (wide - gap * breaks) / n;
  const from = (i: number) => art.left + i * each + Math.max(0, parts(k).findIndex((a) => i >= a.from && i <= a.to)) * gap;
  const base = art.base - foot;
  const tall = base - art.top;
  p.slots.forEach((s, i) => {
    const g = out(turn(k.grow, i, n, 0.3));
    if (g <= 0) return;
    const v = own[i];
    const r = best[i];
    const dim = k.at >= 0 && k.at !== i ? 0.3 : 1;
    const win = r?.place === 1;
    const w = each * (v == null ? 0.05 : 0.1 + 0.8 * v ** 1.4);
    const x = from(i) + (each - w) / 2;
    // A win reaches down into the figures, as the guard bars of a code do.
    const low = win && !isMany(k) ? base + foot * 0.42 : base;
    if (win && !isMany(k)) glow(k, x + w / 2, art.top + tall * 0.5, tall * 0.42, k.hue(r!.color), (0.22 * dim) / Math.sqrt(Math.max(1, n / 24)));
    flat(k); c.globalAlpha = dim;
    if (v == null) { c.fillStyle = k.bad; c.fillRect(x, art.top, Math.max(1.2 * u, w), (low - art.top) * g); return; }
    const col = k.hue(r!.color);
    if (win && !isMany(k)) c.fillStyle = k.hot;
    else { const f = c.createLinearGradient(0, art.top, 0, low); f.addColorStop(0, col); f.addColorStop(1, alpha(col, k.ground === "colour" ? 1 : 0.55)); c.fillStyle = f; }
    c.fillRect(x, art.top, w, (low - art.top) * g);
    if (k.at === i) tag(k, s.code, x + w / 2, art.top + 28 * u);
  });
  for (const a of p.arcs) {
    const mid = (from(a.from) + from(a.to) + each) / 2;
    tag(k, a.place != null ? `${a.label}  P${a.place}` : a.label, mid, art.base - 6 * u, { size: Math.min(20, ((a.to - a.from + 1) * each) / u / 7), color: a.champion ? ink.gold : ink.fg, a: smooth(k.grow * 3 - 1) });
  }
  c.textAlign = "left";
  return (x, y) => { if (y < art.top || y > art.base) return -1; for (let i = 0; i < n; i++) if (x >= from(i) && x < from(i) + each) return i; return -1; };
}

/** The golden angle: every seed finds the largest gap left. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Seeds of a sunflower: the first race in the middle, each next one a golden angle further. */
export function seeds(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const n = p.slots.length;
  const [cx, cy] = [(art.left + art.right) / 2, (art.top + art.base) / 2];
  const R = Math.min(art.right - art.left, art.base - art.top) / 2;
  const each = (R * 0.94) / Math.sqrt(n + 0.6);
  const spot = (i: number): [number, number] => { const r = each * Math.sqrt(i + 0.6); const a = i * GOLDEN - Math.PI / 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  glow(k, cx, cy, R * 1.2, k.main, 0.14);
  p.slots.forEach((s, i) => {
    const g = smooth(turn(k.grow, i, n, 0.25));
    if (g <= 0) return;
    const [x, y] = spot(i);
    const a = Math.atan2(y - cy, x - cx);
    const v = own[i];
    const r = best[i];
    const dim = k.at >= 0 && k.at !== i ? 0.35 : 1;
    const long = each * 0.86 * g;
    flat(k); c.save(); c.translate(x, y); c.rotate(a);
    const leaf = (z: number) => { c.beginPath(); c.moveTo(-long * z, 0); c.quadraticCurveTo(-long * z * 0.1, -long * z * 0.98, long * z, 0); c.quadraticCurveTo(-long * z * 0.1, long * z * 0.98, -long * z, 0); c.closePath(); };
    c.globalAlpha = 0.9 * dim; c.strokeStyle = v == null ? k.bad : alpha(k.hue(r!.color), 0.55); c.lineWidth = 1.2 * u; leaf(1); c.stroke();
    if (v != null) {
      const win = r!.place === 1;
      c.globalAlpha = dim * (win || isMany(k) ? 1 : 0.35 + 0.6 * v);
      c.fillStyle = win && !isMany(k) ? k.hot : k.hue(r!.color);
      leaf(0.14 + 0.78 * v); c.fill();
    }
    c.restore();
    if (r?.place === 1) glow(k, x, y, each * 1.5, k.hue(r.color), 0.4 * dim);
    if (k.at === i) tag(k, s.code, x, y - each * 0.7);
  });
  if (p.arcs.length > 1) for (const a of p.arcs.slice(1)) {
    // A fine ring stands between two seasons, its year at the top.
    const r = each * Math.sqrt(a.from + 0.1);
    flat(k); c.globalAlpha = 0.6 * smooth(k.grow * 2 - 0.6); c.strokeStyle = ink.line; c.lineWidth = 1.3 * u; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
    tag(k, a.label, cx, cy - r + 5 * u, { size: 15, color: a.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 1.2) });
  }
  c.textAlign = "left";
  return (x, y) => { let [near, d] = [-1, each]; for (let i = 0; i < n; i++) { const [a, b] = spot(i); const q = Math.hypot(a - x, b - y); if (q < d) [near, d] = [i, q]; } return near; };
}

/** Ranges of mountains: a season is a range, the newest in front, and every race a summit. */
export function peaks(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const all = parts(k);
  const [wide, tall] = [art.right - art.left, art.base - art.top];
  const m = all.length;
  const most = Math.max(...all.map((a) => a.to - a.from + 1));
  // No range hides the summits of the one behind it.
  const up = m === 1 ? tall * 0.82 : (tall / m) * 0.86;
  const ground = (j: number) => (m === 1 ? art.base - 26 * u : art.top + up + ((tall - up - 26 * u) * j) / (m - 1));
  const place = (j: number, i: number): [number, number] => { const a = all[j]; const n = a.to - a.from + 1; const step = wide / ((m === 1 ? n : most) + 1); const x0 = art.left + (wide - step * n) / 2; return [x0 + (i - a.from + 0.5) * step, ground(j) - up * (0.05 + 0.95 * (own[i] ?? 0) ** 1.25) * out(turn(k.grow, j, m, 0.7))]; };
  const tops: [number, number][] = [];
  all.forEach((a, j) => {
    const come = out(turn(k.grow, j, m, 0.7));
    if (come <= 0) return;
    const base = ground(j);
    const n = a.to - a.from + 1;
    const step = wide / ((m === 1 ? n : most) + 1);
    // Every summit falls off to both sides as far as its neighbours, so that none stands in the slope of another; the crags are only roughness, never higher than a summit.
    for (let i = a.from; i <= a.to; i++) tops[i] = place(j, i);
    const heightAt = (x: number) => { let h = 0; for (let i = a.from; i <= a.to; i++) { const own_ = base - tops[i][1]; const far = Math.abs(x - tops[i][0]) / step; if (far < 1) h = Math.max(h, own_ * (1 - far) ** 1.12); } return h; };
    const [l, r] = [tops[a.from][0] - step, tops[a.to][0] + step];
    const xs = [...tops.slice(a.from, a.to + 1).map((t) => t[0]), ...Array.from({ length: Math.round(((r - l) / step) * 7) + 1 }, (_, q) => l + (q * step) / 7)].sort((q, x) => q - x);
    const line = xs.map((x, q): [number, number] => { const h = heightAt(x); const summit = tops.some((t) => t && Math.abs(t[0] - x) < 0.01); return [clamp(x, art.left - 40 * u, art.right + 40 * u), base - (summit ? h : h * (1 - 0.09 * noise(q * 3 + j * 97)))]; });
    const color = k.hue(isMany(k) ? p.courses[0]?.color : best.slice(a.from, a.to + 1).findLast((x) => x)?.color);
    flat(k);
    const path = () => line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.beginPath(); path(); c.closePath(); c.fillStyle = ink.bg; c.globalAlpha = 1; c.fill();
    const f = c.createLinearGradient(0, base - up, 0, base);
    f.addColorStop(0, alpha(color, ink.paper ? 0.5 : 0.42)); f.addColorStop(1, alpha(color, 0.02));
    c.fillStyle = f; c.beginPath(); path(); c.closePath(); c.fill();
    lit(k); tube(k, path, color, 1.7 * u, 0.7, k.hot, come);
    for (let i = a.from; i <= a.to; i++) {
      const [x, y] = tops[i];
      const win = best[i]?.place === 1;
      const dim = k.at >= 0 && k.at !== i ? 0.3 : 1;
      const own_ = k.hue(best[i]?.color);
      if (isMany(k) ? win : own[i] != null && win) {
        // Snow lies on a summit that was won.
        const cap = step * 0.3;
        glow(k, x, y, step * 1.1, own_, 0.5 * dim);
        flat(k); c.globalAlpha = dim; c.fillStyle = isMany(k) ? own_ : ink.paper && k.ground !== "colour" ? "#ffffff" : k.hot;
        const rim = line.filter((q) => Math.abs(q[0] - x) < cap);
        const under = (at: number) => base - heightAt(x + at) + cap * 0.35 * (1 - Math.abs(at) / cap);
        c.beginPath(); c.moveTo(x - cap, base - heightAt(x - cap)); rim.forEach((q) => c.lineTo(q[0], q[1])); c.lineTo(x + cap, base - heightAt(x + cap));
        for (const [at, deep] of [[0.55, 0.5], [0.3, 1.5], [0.05, 0.8], [-0.2, 1.8], [-0.5, 0.6]] as const) c.lineTo(x + at * cap, under(at * cap) + cap * deep);
        c.closePath(); c.fill();
        if (ink.paper) { c.strokeStyle = own_; c.lineWidth = 1.4 * u; c.stroke(); }
      } else if (own[i] == null) { flat(k); c.globalAlpha = 0.85 * dim; c.fillStyle = k.bad; c.fillRect(x - 2.5 * u, y - 2.5 * u, 5 * u, 5 * u); }
      if (k.at === i) tag(k, p.slots[i].code, x, y - 12 * u);
      else if (m === 1 && step > 30 * u) tag(k, p.slots[i].code, x, base + 20 * u, { size: 13, color: ink.mute, a: come });
    }
    if (a.label && m > 1) tag(k, a.champion ? `${a.label}, champion` : a.place != null ? `${a.label}, P${a.place}` : a.label, art.left, base + 18 * u, { size: 16, align: "left", color: a.champion ? ink.gold : ink.mute, a: smooth(come * 2 - 1) });
  });
  flat(k); mono(k, 14 * u); c.textAlign = "left";
  return (x, y) => { let [near, d] = [-1, 60 * u]; tops.forEach(([a, b], i) => { const q = Math.hypot((a - x) * 1.4, (b - y) * 0.7); if (q < d) [near, d] = [i, q]; }); return near; };
}

/** The seal: a ring for each season from the inside out and a ray for each race, clockwise. It is the drawing of `lib/seal.ts` as large as a sheet. */
export function seal(k: Press, art: Box): Hit {
  const { c, p, u, ink } = k;
  const best = bestAt(k);
  const own = worth(k);
  const rings = parts(k);
  const [cx, cy] = [(art.left + art.right) / 2, (art.top + art.base) / 2];
  const R = Math.min(art.right - art.left, art.base - art.top) / 2 - 6 * u;
  const hole = R * (rings.length > 1 ? 0.2 : 0.3);
  const step = (R - hole) / rings.length;
  // The top stays open: there each ring says which season it is.
  const open = rings.length > 1 || rings[0].label ? 0.062 : 0;
  const spots: { a: number; from: number; to: number }[] = [];
  glow(k, cx, cy, R * 1.15, best.findLast((b) => b)?.color ? k.hue(best.findLast((b) => b)!.color) : k.hot, 0.16 * smooth(k.grow * 2));
  rings.forEach((ring, s) => {
    const inner = hole + s * step;
    const long = step * 0.88;
    const n = ring.to - ring.from + 1;
    const wins = new Map<number, number>();
    for (let i = ring.from; i <= ring.to; i++) { const b = best[i]; if (b) wins.set(b.who, (wins.get(b.who) ?? 0) + 1); }
    const most = Math.max(0, ...wins.values());
    const thick = Math.min(19 * u, ((TAU * (1 - open) * inner) / n) * 0.62);
    flat(k); c.strokeStyle = ink.line; c.lineWidth = 1 * u; c.globalAlpha = smooth(k.grow * 3); c.beginPath(); c.arc(cx, cy, inner - step * 0.05, 0, TAU); c.stroke();
    for (let i = ring.from; i <= ring.to; i++) {
      const a = TAU * (open / 2 + (1 - open) * ((i - ring.from + 0.5) / n)) - TAU / 4;
      const b = best[i];
      const v = isMany(k) ? (b ? (wins.get(b.who) === most ? 1 : 0.46) : null) : own[i] == null ? null : 0.12 + 0.88 * own[i]! ** 1.3;
      const to = inner + long * (v ?? 0.05) * out(turn(k.grow, i, p.slots.length, 0.35));
      spots[i] = { a, from: inner, to: inner + long };
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      const win = !isMany(k) && b?.place === 1;
      const dim = k.at >= 0 && k.at !== i ? 0.28 : 1;
      const col = v == null ? k.bad : win ? k.hot : k.hue(b!.color);
      const ray = (w: number) => { c.lineWidth = w; c.beginPath(); c.moveTo(cx + ca * inner, cy + sa * inner); c.lineTo(cx + ca * to, cy + sa * to); c.stroke(); };
      c.lineCap = "butt"; c.strokeStyle = col;
      if (!ink.paper && k.ground !== "colour" && (win || (isMany(k) && v === 1))) { lit(k); for (const [w, a] of [[1.35, 0.14], [1.8, 0.07], [2.5, 0.04]]) { c.globalAlpha = a * dim; ray(thick * w); } }
      flat(k); c.globalAlpha = dim * (isMany(k) && v !== 1 ? 0.8 : 1); ray(thick);
      if (k.at === i) tag(k, p.slots[i].code, cx + ca * (inner + long + 4 * u), cy + sa * (inner + long + 4 * u), { size: 20 });
    }
    if (ring.label) tag(k, ring.label, cx, cy - inner - long * 0.5 + 6 * u, { size: Math.min(20, (TAU * open * (inner + long * 0.5)) / u / 3.4), color: ring.champion ? ink.gold : ink.mute, a: smooth(k.grow * 3 - 0.6) });
  });
  flat(k);
  return (x, y) => {
    const [d, a] = [Math.hypot(x - cx, y - cy), Math.atan2(y - cy, x - cx)];
    let [near, most] = [-1, 0.12];
    spots.forEach((s, i) => { if (!s || d < s.from || d > s.to) return; const off = Math.abs(Math.atan2(Math.sin(a - s.a), Math.cos(a - s.a))); if (off < most) [near, most] = [i, off]; });
    return near;
  };
}
