"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, word, type Pen } from "./light";

/** A driver on the two plates: every ability on a scale of 0 to 100, on the older and on the newer date. */
export type BlinkDriver = { id: number; name: string; short: string; color: string | null; was: (number | null)[]; now: (number | null)[]; /** Change of the mean, when there is one. */ by: string | null; /** Has a race seat, so the name is worth its room. */ seat: boolean };
/** Best first. */
export type BlinkData = { drivers: BlinkDriver[]; dates: [string, string] };

type Star = { d: number; x0: number; y0: number; x1: number; y1: number; moved: boolean; size: number };
const kept = new WeakMap<BlinkData, { stars: Star[]; far: number[]; named: number[] }>();
/** Every ability is a star: its driver gives the direction, its value the distance from the middle. High values stand in the middle. */
function sky(d: BlinkData) {
  const old = kept.get(d);
  if (old) return old;
  const all = d.drivers.flatMap((x) => [...x.was, ...x.now]).filter((v): v is number => v != null);
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const at = (i: number, k: number, v: number): [number, number] => {
    // The abilities of a driver stand a little apart, so that equal values do not hide each other.
    const a = ((i + (k + 0.5) / Math.max(1, d.drivers[i].now.length) * 0.92) / d.drivers.length) * TAU - TAU / 4;
    const r = 0.1 + 0.9 * ((hi - v) / Math.max(1, hi - lo));
    return [Math.cos(a) * r, -Math.sin(a) * r];
  };
  const stars: Star[] = [];
  d.drivers.forEach((x, i) => x.now.forEach((now, k) => {
    const was = x.was[k] ?? now;
    if (now == null || was == null) return;
    const [x0, y0] = at(i, k, was);
    const [x1, y1] = at(i, k, now);
    stars.push({ d: i, x0, y0, x1, y1, moved: was !== now, size: 0.55 + 0.75 * ((now - lo) / Math.max(1, hi - lo)) });
  }));
  // The outermost star that moved of every driver carries the name.
  const far = d.drivers.map((_, i) => stars.reduce((b, s, j) => (s.d === i && s.moved && (b < 0 || Math.hypot(s.x1, s.y1) > Math.hypot(stars[b].x1, stars[b].y1)) ? j : b), -1));
  const named = d.drivers.map((x, i) => ({ i, by: x.by ? Math.abs(parseFloat(x.by.replace("−", "-"))) : 0 })).filter((x) => x.by > 0 && far[x.i] >= 0 && d.drivers[x.i].seat).sort((a, b) => b.by - a.by).slice(0, 5).map((x) => x.i);
  const m = { stars, far, named };
  kept.set(d, m);
  return m;
}

function space(p: Pen) {
  const eye = eyeOf({
    yaw: 0.74 + p.look[0] * 0.1 + Math.sin(p.t * 0.12) * 0.03, pitch: 0.1 + p.look[1] * 0.05, far: 3.6,
    zoom: p.narrow ? p.w * 0.195 : Math.min(p.h * 0.275, p.w * 0.18), x: p.narrow ? p.w * 0.47 : p.w * 0.685, y: p.narrow ? p.h * 0.56 : p.h * 0.475,
  });
  // The plates are pulled apart as they come out of their box.
  const gap = 0.2 + 1.05 * out(p.grow * 1.4);
  return { then: (x: number, y: number) => eye(x, y, -gap), now: (x: number, y: number) => eye(x, y, gap) };
}

function paint(p: Pen, d: BlinkData) {
  const { c, ink, grow } = p;
  const { then, now } = space(p);
  const { stars } = sky(d);
  const come = smooth(grow * 2);
  // One plate, then the other: slowly, as the eye changes in the instrument.
  const swing = grow < 1 ? 1 : 0.5 - 0.5 * Math.cos((p.t / 5) * TAU);
  shine(p);
  for (const [at, a] of [[then, 0.5], [now, 0.9]] as const) {
    c.beginPath();
    for (let i = 0; i <= 90; i++) { const [x, y] = at(Math.cos((i / 90) * TAU) * 1.04, Math.sin((i / 90) * TAU) * 1.04); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.fillStyle = ink.paper ? alpha(ink.line, 0.1) : alpha("#8f86c8", 0.05); c.globalAlpha = come; c.fill();
    c.strokeStyle = ink.paper ? ink.mute : "#b9b0e0"; c.lineWidth = 1; c.globalAlpha = a * 0.62 * come; c.stroke();
  }
  // What did not change is dust on both plates.
  c.fillStyle = ink.paper ? "#6d6470" : "#cfc6e6";
  for (const [at, side, a] of [[then, 0, 0.4], [now, 1, 0.62]] as const) {
    c.globalAlpha = a * come;
    c.beginPath();
    for (const s of stars) {
      if (s.moved) continue;
      const [x, y, k] = at(side ? s.x1 : s.x0, side ? s.y1 : s.y0);
      const r = s.size * k * 1.5;
      c.rect(x - r / 2, y - r / 2, r, r);
    }
    c.fill();
  }
  // What changed is lit, and joined through the space between.
  const run = clamp(grow * 1.5 - 0.4);
  for (const s of stars) {
    if (!s.moved) continue;
    const on = p.at < 0 || p.at === s.d;
    const col = tint(d.drivers[s.d].color, ink);
    const [a, b] = [then(s.x0, s.y0), now(s.x1, s.y1)];
    const q = out(run);
    const end: [number, number] = [mix(a[0], b[0], q), mix(a[1], b[1], q)];
    const lit = on ? 1 : 0.18;
    const g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
    g.addColorStop(0, alpha(col, 0.75)); g.addColorStop(0.5, alpha(col, 0.16)); g.addColorStop(1, alpha(col, 0.85));
    c.strokeStyle = g; c.lineWidth = p.at === s.d ? 1.8 : 0.9; c.globalAlpha = (ink.paper ? 0.65 : 0.5) * lit;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(end[0], end[1]); c.stroke();
    const left = (ink.paper ? 0.9 : mix(1, 0.32, swing)) * lit;
    const right = (ink.paper ? 1 : mix(0.4, 1, swing)) * lit * smooth(run * 4 - 3);
    for (const [at, v, r] of [[a, left, 2.1], [b, right, 2.8]] as const) {
      if (v <= 0) continue;
      if (!ink.paper) { c.fillStyle = col; for (const [w, f] of [[3.6, 0.07], [2.4, 0.11], [1.5, 0.2]]) { c.globalAlpha = f * v; c.beginPath(); c.arc(at[0], at[1], r * w * at[2], 0, TAU); c.fill(); } }
      c.globalAlpha = v; c.fillStyle = col; c.beginPath(); c.arc(at[0], at[1], r * 0.8 * at[2], 0, TAU); c.fill();
      if (!ink.paper) { c.fillStyle = "#ffffff"; c.beginPath(); c.arc(at[0], at[1], r * 0.42 * at[2], 0, TAU); c.fill(); }
    }
  }
  if (p.at >= 0) for (const s of stars) if (s.d === p.at) { const [x, y, k] = now(s.x1, s.y1); halo(p, x, y, 12 * k, tint(d.drivers[s.d].color, ink), 0.6); }
  c.globalAlpha = 1;
  plain(p);
}

function words(p: Pen, d: BlinkData) {
  const { then, now } = space(p);
  const { stars, far, named } = sky(d);
  const a = smooth(p.grow * 3 - 2);
  const swing = p.grow < 1 ? 1 : 0.5 - 0.5 * Math.cos((p.t / 5) * TAU);
  // The dates, at the head of their plate: below stand the title and the legend.
  for (const [at, date, side] of [[then, d.dates[0], 0], [now, d.dates[1], 1]] as const) {
    const [x, y, k] = at(0, 1.04);
    const strong = side ? swing : 1 - swing;
    word(p, date, x, Math.max(y - 14 * k, 58), { size: clamp(13 * k, 11, 17), align: "center", weight: 600, a: a * (0.6 + 0.4 * strong) });
  }
  const list = p.at >= 0 ? [p.at] : named;
  const taken: number[][] = [];
  for (const i of list) {
    const s = stars[far[i]] ?? stars.find((x) => x.d === i);
    if (!s) continue;
    const [x, y] = now(s.x1, s.y1);
    const [cx, cy] = now(0, 0);
    const len = Math.hypot(x - cx, y - cy) || 1;
    const [tx, ty] = [x + ((x - cx) / len) * 26, y + ((y - cy) / len) * 18];
    const right = tx >= cx;
    const size = p.narrow ? 12 : 15;
    const wide = d.drivers[i].short.length * size * 0.76 + 8;
    const left = right ? Math.min(tx, p.w - wide - 6) : tx - wide;
    const box = [left, ty - size * 1.4, left + wide, ty + size * 1.2];
    if (box[1] < 48 || box[3] > p.h * 0.84 || taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
    taken.push(box);
    p.c.strokeStyle = tint(d.drivers[i].color, p.ink); p.c.globalAlpha = 0.8 * a; p.c.lineWidth = 1; p.c.beginPath(); p.c.moveTo(x, y); p.c.lineTo(right ? left - 5 : left + wide + 5, ty); p.c.stroke(); p.c.globalAlpha = 1;
    word(p, d.drivers[i].short, right ? left : left + wide, ty - size * 0.3, { face: "sans", weight: 800, size, a, align: right ? "left" : "right" });
    if (d.drivers[i].by) word(p, d.drivers[i].by!, right ? left : left + wide, ty + size * 0.8, { size: 12, color: p.ink.mute, a, align: right ? "left" : "right" });
  }
}

function hit(x: number, y: number, w: number, h: number, d: BlinkData) {
  const { then, now } = space({ w, h, narrow: w < 720, look: [0, 0], t: 0, grow: 1 } as unknown as Pen);
  let [best, far] = [-1, 12];
  for (const s of sky(d).stars) {
    if (!s.moved) continue;
    for (const [px, py] of [now(s.x1, s.y1), then(s.x0, s.y0)]) { const gone = Math.hypot(px - x, py - y); if (gone < far) [best, far] = [s.d, gone]; }
  }
  return best;
}

const art: Art<BlinkData> = { paint, words, hit, alive: true, takes: 2.2, rest: 2.5, bloom: 0.5 };

/** Two dated plates of one career, looked at in turn as in a blink comparator: only what changed between them is lit. */
export function BlinkLight({ data, label, season }: { data: BlinkData; label: string; season: number }) {
  return (
    <Light
      data={data} art={art} label={label}
      says={(i) => { const x = data.drivers[i]; if (!x) return ""; const n = x.now.filter((v, k) => v != null && x.was[k] != null && v !== x.was[k]).length; return `${x.name}: ${n} ${n === 1 ? "ability" : "abilities"} changed${x.by ? `, mean ${x.by}` : ""}`; }}
      href={(i) => (data.drivers[i] ? `/drivers/${data.drivers[i].id}?season=${season}&tab=ability` : null)}
    />
  );
}
