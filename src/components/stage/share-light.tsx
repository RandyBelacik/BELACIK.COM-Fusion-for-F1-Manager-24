"use client";

import { luminance } from "@/lib/color";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, tube, turn, word, type Pen } from "./light";
import { ribbon, type Spot } from "./ribbon";

/** A race of a shared career: places of its cars, best first (0: not classified), and points of the weekend. */
export type ShareRace = { places: number[]; points: number };
export type ShareRing = { color: string | null; races: ShareRace[]; seasons: { from: number; to: number; year: number; place: number | null; champion: boolean }[] };
export type ShareScene = {
  rings: ShareRing[];
  /** Places round a ring, the same for all, so that the same direction is the same race. */
  slots: number;
  /** How many races count. Later ones stand there unlit. */
  n: number;
  /** For two: how far the lead after each race pushes the light over, 1 to the second ring, -1 to the first. */
  gap: number[] | null;
  /** For more than two: who was ahead after each race, -1 when several were. */
  ahead: number[] | null;
};

type P3 = [number, number, number];
type Kind = "win" | "podium" | "points" | "rest" | "out" | "later";
const STYLE: Record<Kind, { wide: number; heat: number }> = { win: { wide: 2.1, heat: 1 }, podium: { wide: 1.6, heat: 0.66 }, points: { wide: 1.25, heat: 0.48 }, rest: { wide: 1, heat: 0.3 }, out: { wide: 0.9, heat: 0.42 }, later: { wide: 0.8, heat: 0.07 } };
const LOSS = "#ff6a3c";
/** A white car would light up everything around it: its glow is held back. */
const pale = (hex: string) => clamp(((luminance(hex) ?? 0) - 0.55) / 0.45);
const kindOf = (place: number, points: number): Kind => (place === 1 ? "win" : !place ? "out" : place <= 3 ? "podium" : points > 0 ? "points" : "rest");
/** How wide a loop stands open: a win is the widest, the twentieth place the narrowest. */
const open = (place: number) => (place ? clamp((21 - place) / 20) ** 1.2 : 0);

/** Angles of the races round a ring, with a gap where it begins and, on a ring alone, between two seasons. */
function angles(d: ShareScene): { mid: number[]; half: number } {
  const seasons = d.rings.length === 1 ? d.rings[0].seasons : [];
  // A single race stands where its loop is seen from the front.
  if (d.slots === 1) return { mid: [d.rings.length === 1 ? Math.PI / 2 : 0], half: 0.4 };
  const breaks = seasons.length > 1 ? seasons.length : 0;
  const gap = breaks ? Math.min(0.16, 0.9 / breaks) : Math.min(0.42, TAU / (d.slots + 1));
  const each = (TAU - gap * Math.max(1, breaks)) / d.slots;
  return { mid: Array.from({ length: d.slots }, (_, i) => gap / 2 + (i + 0.5) * each + (breaks ? Math.max(0, seasons.findIndex((s) => i >= s.from && i <= s.to)) * gap : 0)), half: each / 2 };
}

type Room = {
  see: (x: number, y: number, z: number) => Spot;
  zoom: number;
  /** A place on the loop of a ring: angle round the ring, angle round the loop, how far the loop stands open. */
  on: (ring: number, a: number, b: number, r: number) => P3;
  /** A place between two rings: 0 half way, 1 at the second, -1 at the first; `off` from the line of the rings. */
  between: ((x: number, a: number, off: number) => P3) | null;
  thick: number;
  /** Two rings above one another instead of side by side. */
  tall: boolean;
  /** How far each of two rings stands from the middle. */
  far: number;
};
const R = 0.95;
function room(p: Pen, d: ShareScene): Room {
  const [lx, ly] = p.look;
  if (d.rings.length === 2) {
    const tall = p.w < p.h * 1.12;
    const L = tall ? clamp((p.h / p.w) * 0.95, 0.95, 1.5) : 1.5;
    const zoom = tall ? Math.min(p.w * 0.27, p.h / ((L + 0.3) * 3.05)) : Math.min(p.w * 0.178, p.h * 0.29);
    // Seen from between the two, so that each shows its inner side to the other.
    const see = eyeOf({ yaw: lx * 0.1, pitch: (tall ? 0.02 : 0.1) + ly * 0.07, far: 3.2, zoom, x: p.w * 0.5, y: p.h * (tall || p.narrow ? 0.5 : 0.44) });
    const thick = 0.3;
    const at = (x: number, a: number, off: number): P3 => { const r = R + off; return tall ? [Math.sin(a) * r, -x * L, -Math.cos(a) * r] : [x * L, Math.cos(a) * r, Math.sin(a) * r]; };
    return { see, zoom, thick, tall, far: L, between: at, on: (i, a, b, r) => at((i ? 1 : -1) + (Math.cos(b) * r * (i ? -1 : 1)) / L, a, Math.sin(b) * r) };
  }
  const many = d.rings.length;
  const zoom = p.narrow ? Math.min(p.w * 0.262, p.h * 0.33) : Math.min(p.h * 0.35, p.w * 0.195);
  const see = eyeOf({ yaw: lx * 0.22 + (1 - smooth(p.grow)) * 0.5, pitch: 0.56 + ly * 0.1, far: 3.5, zoom, x: p.narrow ? p.w * 0.5 : p.w * 0.685, y: p.narrow ? p.h * 0.47 : p.h * 0.42 });
  const wide = (i: number) => (many === 1 ? 1 : mix(0.46, 1.2, i / (many - 1)));
  return {
    see, zoom, thick: many === 1 ? 0.44 : 0.4 / many, between: null, tall: false, far: 0,
    on: (i, a, b, r) => { const q = wide(i) + Math.cos(b) * r; return [Math.sin(a) * q, Math.sin(b) * r * 1.12, -Math.cos(a) * q]; },
  };
}

/** A loop as a tube of light. The less a race brought, the thinner and dimmer it is: a tube of the toolkit never gets dim. */
function line(p: Pen, path: () => void, color: string, wide: number, heat: number, soft: number) {
  const { c, ink } = p;
  if (ink.paper || heat > 0.7) return tube(p, path, color, wide, heat);
  c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = color;
  for (const [w, a] of [[wide * 5, 0.06], [wide * 2.4, 0.12], [wide, 0.3 + heat]] as const) { c.lineWidth = w; c.globalAlpha = a * (0.45 + heat) * (w === wide ? 1 : soft); c.beginPath(); path(); c.stroke(); }
}

const steps = (slots: number) => (slots > 150 ? 16 : slots > 70 ? 22 : 34);
type Loop = { pts: Spot[]; near: number };
function loop(m: Room, ring: number, a: number, r: number, n: number): Loop {
  const pts = Array.from({ length: n + 1 }, (_, k) => m.see(...m.on(ring, a, (k / n) * TAU, r)));
  return { pts, near: pts.reduce((s, q) => s + q[2], 0) / pts.length };
}
const trace = (c: CanvasRenderingContext2D, pts: Spot[]) => pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
const least = 0.045;
const wideOf = (m: Room, place: number) => least + (m.thick - least) * open(place);

/** Everything that does not move by itself. */
function still(p: Pen, d: ShareScene) {
  const { c, ink, grow } = p;
  const m = room(p, d);
  const { mid } = angles(d);
  const n = steps(d.slots);
  const fine = clamp(64 / d.slots, 0.5, 1.35) * clamp(m.zoom / 270, 0.42, 1.5);
  const come = (i: number) => out(turn(clamp(grow * 1.35), i, d.slots, 0.35));
  shine(p);
  d.rings.forEach((ring, ri) => {
    const col = tint(ring.color, ink);
    const soft = 1 - pale(col) * 0.6;
    const heart = m.see(...m.on(ri, 0, 0, 0));
    const far = m.see(...m.on(ri, Math.PI, 0, 0));
    halo(p, (heart[0] + far[0]) / 2, (heart[1] + far[1]) / 2, m.zoom * (d.rings.length === 2 ? 2.1 : 2.5), col, (d.rings.length > 2 ? 0.1 : 0.22) * soft ** 1.6 * (0.45 + 0.55 * clamp(d.slots / 12)) * smooth(grow * 2));
    const best = ring.races.map((r) => wideOf(m, r.places[0] ?? 0));
    // The skin: lines that run through the best car of every race, season by season.
    const parts = d.rings.length === 1 && ring.seasons.length ? ring.seasons : [{ from: 0, to: ring.races.length - 1 }];
    const lines = d.rings.length === 1 ? 40 : 18;
    const fill = Math.max(2, Math.ceil((d.rings.length === 1 ? 230 : 120) / d.slots));
    for (const later of [false, true]) {
      c.strokeStyle = col; c.lineWidth = Math.max(0.55, fine * 0.6);
      c.globalAlpha = (ink.paper ? 0.26 : 0.15 * (0.6 + 0.4 * soft)) * (later ? 0.3 : 1);
      c.beginPath();
      for (const s of parts) {
        const [from, to] = later ? [Math.max(s.from, d.n - 1), s.to] : [s.from, Math.min(s.to, d.n - 1)];
        for (let j = 0; j < lines && to > from; j++) {
          for (let i = from; i < to; i++)
            for (let k = i === from ? 0 : 1; k <= fill; k++) {
              const u = k / fill;
              const [x, y] = m.see(...m.on(ri, mix(mid[i], mid[i + 1], u), (j / lines) * TAU, mix(best[i], best[i + 1], smooth(u)) * come(i + u)));
              if (i === from && !k) c.moveTo(x, y); else c.lineTo(x, y);
            }
        }
        // Thin loops between two races that stand far apart, so that a short career has a body too.
        for (let i = from; i < to && fill > 2; i++) for (let k = 1; k < fill; k++) trace(c, loop(m, ri, mix(mid[i], mid[i + 1], k / fill), mix(best[i], best[i + 1], smooth(k / fill)) * come(i), 20).pts);
      }
      c.stroke();
    }
    // The races themselves: loops of the same kind and distance are drawn in one go.
    const lots = new Map<string, Loop[]>();
    ring.races.forEach((r, i) => {
      const up = come(i);
      if (up <= 0) return;
      r.places.forEach((place, car) => {
        const l = loop(m, ri, mid[i] + (car ? 0.0009 * m.zoom / 270 : 0), wideOf(m, place) * up, n);
        const kind: Kind = i >= d.n ? "later" : kindOf(place, r.points);
        const key = `${kind} ${Math.round(l.near * 3)}`;
        lots.set(key, [...(lots.get(key) ?? []), l]);
      });
    });
    for (const [key, list] of lots) {
      const kind = key.split(" ")[0] as Kind;
      const near = list.reduce((s, l) => s + l.near, 0) / list.length;
      const { wide, heat } = STYLE[kind];
      const path = () => { for (const l of list) trace(c, l.pts); };
      const hue = kind === "out" ? (ink.paper ? "#b8391a" : LOSS) : col;
      if (kind === "later" && !ink.paper) { c.strokeStyle = hue; c.globalAlpha = 0.16; c.lineWidth = 0.7; c.beginPath(); path(); c.stroke(); continue; }
      line(p, path, hue, wide * fine * near * (ink.paper ? 0.8 : 1), heat * clamp(0.35 + near * 0.6, 0.4, 1.1), soft);
    }
  });
  if (m.between && d.gap) front(p, d, m, mid, fine, come);
  if (d.ahead) beads(p, d, m, mid, fine, come);
  c.globalAlpha = 1;
  plain(p);
}

/** Two careers against each other: from the loops of a race light runs together, and they meet the further on the other side the larger the lead is. */
function front(p: Pen, d: ShareScene, m: Room, mid: number[], fine: number, come: (i: number) => number) {
  const { c, ink } = p;
  const gap = d.gap!;
  const rings = d.rings.map((r) => tint(r.color, ink));
  const reach = 0.86;
  const meet = gap.map((g, i) => ({ x: g * reach * smooth(come(i) * 1.4 - 0.4), a: mid[i], up: come(i) }));
  const count = Math.min(gap.length, d.n);
  if (!count) return;
  const N = 7;
  const spokes = d.slots > 120 ? 2 : d.slots > 45 ? 4 : 6;
  // Level: where both have the same number of points.
  c.strokeStyle = ink.paper ? ink.mute : "#b9accb"; c.lineWidth = 1; c.globalAlpha = 0.42; c.setLineDash([2, 6]);
  c.beginPath(); trace(c, Array.from({ length: 73 }, (_, k) => m.see(...m.between!(0, (k / 72) * TAU, 0)))); c.stroke(); c.setLineDash([]);
  // Ground that was won.
  for (const side of [0, 1]) {
    c.fillStyle = rings[side]; c.globalAlpha = ink.paper ? 0.16 : 0.2 * (1 - 0.6 * pale(rings[side]));
    c.beginPath();
    for (let i = 0; i + 1 < count; i++) {
      const [s, e] = [meet[i], meet[i + 1]];
      if ((side ? -1 : 1) * (s.x + e.x) <= 0) continue;
      const q = [m.see(...m.between!(0, s.a, 0)), m.see(...m.between!(s.x, s.a, 0)), m.see(...m.between!(e.x, e.a, 0)), m.see(...m.between!(0, e.a, 0))];
      c.moveTo(q[0][0], q[0][1]); for (const v of q.slice(1)) c.lineTo(v[0], v[1]); c.closePath();
    }
    c.fill();
  }
  d.rings.forEach((ring, ri) => {
    const lots = new Map<string, Spot[][]>();
    for (let i = 0; i < count; i++) {
      const race = ring.races[i];
      const r = wideOf(m, race.places[0] ?? 0) * come(i);
      const kind = race.places[0] ? kindOf(race.places[0], race.points) : "rest";
      for (let s = 0; s < spokes; s++) {
        const b = ((s + 0.5) / spokes) * TAU;
        const from = (ri ? 1 : -1) * (1 - (Math.cos(b) * r) / m.far);
        const pts = Array.from({ length: N + 1 }, (_, k): Spot => { const u = (k / N) * smooth(come(i) * 1.6 - 0.6); return m.see(...m.between!(mix(from, meet[i].x, u), mid[i], Math.sin(b) * r * (1 - u) ** 2.2)); });
        const key = `${kind} ${Math.round(pts[3][2] * 3)}`;
        lots.set(key, [...(lots.get(key) ?? []), pts]);
      }
    }
    for (const [key, list] of lots) {
      const kind = key.split(" ")[0] as Kind;
      const near = Number(key.split(" ")[1]) / 3;
      tube(p, () => { for (const l of list) trace(c, l); }, rings[ri], STYLE[kind].wide * 0.62 * fine * near, STYLE[kind].heat * 0.62 * clamp(near, 0.5, 1.2));
    }
  });
  // The front itself, white where it burns, in the colour of whoever is ahead.
  const line: Spot[] = [];
  const own: number[] = [];
  for (let i = 0; i < count; i++) {
    if (meet[i].up <= 0.3) continue;
    const next = meet[Math.min(count - 1, i + 1)];
    for (let k = 0; k < 4 && (k === 0 || i + 1 < count); k++) { line.push(m.see(...m.between!(mix(meet[i].x, next.x, smooth(k / 4)), mix(meet[i].a, next.a, k / 4), 0))); own.push(Math.sign(mix(gap[i], gap[Math.min(count - 1, i + 1)], k / 4))); }
  }
  for (let i = 0; i + 1 < line.length; ) {
    let to = i + 1;
    while (to + 1 < line.length && own[to] === own[i]) to++;
    ribbon(p, line.slice(i, to + 1), own[i] > 0 ? rings[0] : own[i] < 0 ? rings[1] : ink.fg, 3.1 * clamp(m.zoom / 250, 0.6, 1.5), 1);
    i = to;
  }
  if (!ink.paper) for (let i = 0; i < count; i++) { const [x, y, k] = m.see(...m.between!(meet[i].x, meet[i].a, 0)); halo(p, x, y, 9 * k * fine, "#ffffff", 0.5 * meet[i].up); }
}

/** More than two careers: a bead of light on the ring of whoever was ahead after the race. */
function beads(p: Pen, d: ShareScene, m: Room, mid: number[], fine: number, come: (i: number) => number) {
  d.ahead!.slice(0, d.n).forEach((who, i) => {
    if (who < 0) return;
    const [x, y, k] = m.see(...m.on(who, mid[i], 0, 0));
    const col = tint(d.rings[who].color, p.ink);
    if (!p.ink.paper) halo(p, x, y, 15 * k * fine, col, 0.8 * come(i));
    p.c.globalAlpha = come(i); p.c.fillStyle = p.ink.paper ? col : "#ffffff"; p.c.beginPath(); p.c.arc(x, y, Math.max(1.2, 2.4 * k * fine), 0, TAU); p.c.fill();
  });
}

const kept = new WeakMap<ShareScene, { key: string; el: HTMLCanvasElement }>();
export function paintShare(p: Pen, d: ShareScene) {
  const { c, ink } = p;
  if (p.grow < 1) still(p, d);
  else {
    // What stands still is drawn once and laid under the light that runs.
    const key = `${c.canvas.width} ${c.canvas.height} ${p.w} ${p.h} ${p.look.map((x) => x.toFixed(3))} ${ink.paper} ${ink.bg}`;
    let has = kept.get(d);
    if (has?.key !== key) {
      const el = has?.el ?? document.createElement("canvas");
      [el.width, el.height] = [c.canvas.width, c.canvas.height];
      const x = el.getContext("2d", { alpha: false })!;
      x.setTransform(c.getTransform());
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = ink.bg; x.fillRect(0, 0, el.width, el.height); x.restore();
      still({ ...p, c: x }, d);
      kept.set(d, (has = { key, el }));
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(has.el, 0, 0); c.restore();
  }
  // A light that runs through the races, again and again: the order in which they were raced.
  if (p.grow < 1 || d.n < 3) return;
  const m = room(p, d);
  const { mid } = angles(d);
  const now = ((p.t / 11) % 1.2) * d.n;
  shine(p);
  const span = Math.max(1.6, d.n / 40);
  d.rings.forEach((ring, ri) => ring.races.slice(0, d.n).forEach((r, i) => {
    const near = 1 - (now - i) / span;
    if (near <= 0 || near > 1) return;
    const l = loop(m, ri, mid[i], wideOf(m, r.places[0] ?? 0), steps(d.slots));
    tube(p, () => trace(c, l.pts), tint(ring.color, ink), 2.4 * l.near * clamp(m.zoom / 270, 0.45, 1.4), near * near);
    if (!m.between || !d.gap || ri || i >= d.gap.length) return;
    const [x, y, k] = m.see(...m.between(d.gap[i] * 0.86, mid[i], 0));
    halo(p, x, y, 34 * k * clamp(m.zoom / 270, 0.5, 1.4), "#ffffff", 0.8 * near);
  }));
  plain(p);
}

export function nameShare(p: Pen, d: ShareScene, scale = 1) {
  const m = room(p, d);
  const { mid } = angles(d);
  const a = smooth(p.grow * 3 - 2);
  // On a phone the seasons stand under the picture; a picture that is saved has room for them.
  if (d.rings.length === 1 && (!p.narrow || scale > 1)) {
    const list = d.rings[0].seasons;
    // In the hole of the ring, each beside its races. With many seasons only those that have room.
    const taken: [number, number][] = [];
    for (const s of [...list].reverse()) {
      const at = (mid[s.from] + mid[s.to]) / 2;
      const r = list.length === 1 ? 0 : 0.46;
      const [x, y, k] = m.see(Math.sin(at) * r, -0.32 * Math.max(0, Math.cos(at)), -Math.cos(at) * r);
      const size = clamp((p.narrow ? 12 : clamp(m.zoom / 17, 15, 28)) * k ** 0.6 * scale, 11 * scale, 32 * scale);
      if (taken.some(([tx, ty]) => Math.abs(tx - x) < size * 3.4 && Math.abs(ty - y) < size * 2.1)) continue;
      taken.push([x, y]);
      const [seen, color] = [a * (s.from < d.n ? 1 : 0.4), s.champion ? p.ink.gold : p.ink.fg];
      // The loops behind it step back, or nobody could read it.
      for (const [text, down, px, face, weight, hue] of [[String(s.year), -0.5, size, "sans", 850, color], [s.place == null ? "" : `P${s.place}`, 0.55, Math.max(11 * scale, size * 0.74), "mono", 600, s.champion ? color : p.ink.mute]] as const) {
        const { c } = p;
        c.save();
        c.globalAlpha = 0.7 * a; c.strokeStyle = p.ink.bg; c.lineWidth = px * 0.32; c.lineJoin = "round"; c.textAlign = "center"; c.textBaseline = "middle";
        c.font = `${weight} ${px}px ${face === "sans" ? p.ink.sans : p.ink.mono}`;
        if (face === "sans" && "fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
        c.strokeText(text, x, y + size * down);
        c.restore();
        word(p, text, x, y + size * down, { face, weight, size: px, align: "center", a: seen, color: hue });
      }
    }
  }
}

const art: Art<ShareScene> = { paint: paintShare, words: nameShare, alive: true, takes: 3, rest: 12.6, bloom: 0.55 };

/** Shared careers as rings of light, a loop for every race. */
export function ShareLight({ data, label }: { data: ShareScene; label: string }) {
  return <Light data={data} art={art} label={label} className="shared-art" />;
}
