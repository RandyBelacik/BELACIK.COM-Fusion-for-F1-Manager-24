"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, turn, word, type Pen } from "./light";
import type { SpectraData } from "./people";
import "./stage-people.css";

/** On a phone the wall ends after this many drivers. */
const FEW = 12;
/** Share of its room a column fills. */
const FULL = 0.74;
/** Every place has a band of the wall, the first ones a little more of it. */
const level = (place: number, last: number) => 1 - (place / last) ** 0.82;

/** The wall runs from the front on the right to a vanishing point far on the left. `u`: along it, `v`: from its foot to its top. */
function wall(p: Pen, d: SpectraData) {
  const n = p.narrow ? Math.min(FEW, d.drivers.length) : d.drivers.length;
  const deep = p.narrow ? 1.5 : 2.3;
  const [far, near] = p.narrow ? [-0.3 * p.w, 0.985 * p.w] : [0.2 * p.w, 0.98 * p.w];
  const eye = p.h * (0.4 + p.look[1] * 0.02);
  const [top, foot] = p.narrow ? [0.16 * p.h, 0.62 * p.h] : [Math.max(60, 0.09 * p.h), 0.735 * p.h];
  const slide = p.look[0] * 0.012 + Math.sin(p.t * 0.11) * 0.006 + (1 - out(p.grow)) * 0.1;
  const at = (u: number, v: number): [number, number, number] => {
    const k = 1 / (1 + Math.max(-0.2, u + slide) * deep);
    return [far + (near - far) * k, eye + (mix(foot, top, v) - eye) * k, k];
  };
  return { n, at, step: 1 / Math.max(p.narrow ? FEW : 14, n) };
}
const seen = new WeakMap<SpectraData, (x: number, y: number) => number>();

function paint(p: Pen, d: SpectraData) {
  const { c, ink, grow } = p;
  const { n, at, step } = wall(p, d);
  seen.set(d, (x) => { for (let i = 0; i < n; i++) if (x <= at(i * step, 0)[0] && x > at((i + 1) * step, 0)[0]) return i; return -1; });
  shine(p);
  c.lineCap = "butt";
  // The heights of the first, tenth and last place along the wall.
  for (const place of [0, 1, 10, 20].filter((x) => x <= d.last)) {
    const v = level(place, d.last);
    const [a, b] = [at(0, v), at(n * step, v)];
    c.globalAlpha = 0.5 * smooth(grow * 3); c.strokeStyle = ink.line; c.lineWidth = 1;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  // The far end first, so that what is near lies over it.
  for (let i = n - 1; i >= 0; i--) {
    const who = d.drivers[i];
    const dim = p.at < 0 || p.at === i ? 1 : 0.28;
    const [u0, u1] = [i * step, (i + FULL) * step];
    const quad = (v0: number, v1: number) => { const [a, b, e, f] = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(e[0], e[1]); c.lineTo(f[0], f[1]); c.closePath(); };
    const k = at((u0 + u1) / 2, 0)[2];
    const own = tint(d.colors[who.marks.at(-1)![2]], ink);
    // The glass a spectrum stands in.
    const come = turn(grow, i, n, 0.5);
    c.globalAlpha = come * dim;
    const [gt, gb] = [at(u0, 1), at(u0, 0)];
    const glass = c.createLinearGradient(0, gt[1], 0, gb[1]);
    glass.addColorStop(0, alpha(own, 0.015)); glass.addColorStop(1, alpha(own, ink.paper ? 0.07 : 0.06));
    c.fillStyle = glass; quad(0, 1); c.fill();
    // How often each place was reached, as the glow of its band.
    const often = new Map<number, number>();
    for (const [, place, color] of who.marks) if (place) often.set(place * 100 + color, (often.get(place * 100 + color) ?? 0) + 1);
    for (const [key, count] of often) {
      const place = Math.floor(key / 100);
      const share = Math.min(1, count / who.marks.length * 2.4);
      c.globalAlpha = dim * smooth(grow * 1.6 - 0.4) * share * (ink.paper ? 0.14 : place === 1 ? 0.6 : place <= 3 ? 0.24 : 0.12);
      c.fillStyle = tint(d.colors[key % 100], ink);
      quad(level(place, d.last), level(place - 1, d.last)); c.fill();
    }
    // One hairline for each race: the band says the place, the height in the band when it was.
    const sets = new Map<string, { color: string; place: number; path: [number, number, number, number][] }>();
    for (const [race, place, color] of who.marks) {
      const lit = clamp((grow * 1.15 - (race / Math.max(1, d.races)) * 0.85) * 5);
      if (lit <= 0) continue;
      const v = place ? mix(level(place, d.last), level(place - 1, d.last), 0.06 + 0.88 * (1 - (race + 0.5) / d.races)) : -0.02 - 0.03 * (race / d.races);
      const [a, b] = [at(u0, v), at(u1, v)];
      const rank = place === 0 ? 0 : place === 1 ? 1 : place <= 3 ? 2 : place <= 10 ? 3 : 4;
      const id = `${rank} ${color}`;
      const s = sets.get(id) ?? sets.set(id, { color: tint(d.colors[color], ink), place: rank, path: [] }).get(id)!;
      s.path.push([a[0], a[1], b[0], b[1]]);
    }
    const draw = (l: [number, number, number, number][], w: number, a: number, s: string) => { c.lineWidth = w; c.globalAlpha = Math.min(1, a * dim); c.strokeStyle = s; c.beginPath(); for (const q of l) { c.moveTo(q[0], q[1]); c.lineTo(q[2], q[3]); } c.stroke(); };
    for (const s of sets.values()) {
      if (s.place === 0) { draw(s.path, Math.max(1, 1.6 * k), 0.9, ink.paper ? "#c23a10" : "#ff7a45"); continue; }
      const [w, a] = [[0, 0], [1.7, 1], [1.6, 0.95], [1.3, 0.8], [1.1, 0.5]][s.place];
      if (!ink.paper && s.place <= 3) draw(s.path, w * 4 * k, 0.12, s.color);
      draw(s.path, Math.max(0.7, w * k * 1.2), a, s.color);
      if (s.place === 1) draw(s.path, Math.max(0.6, w * k), ink.paper ? 0.9 : 0.8, ink.paper ? ink.fg : "#ffffff");
      if (s.place === 2 && !ink.paper) draw(s.path, Math.max(0.5, 0.7 * k), 0.4, "#ffffff");
    }
    const wins = often.size ? [...often].filter(([key]) => Math.floor(key / 100) === 1).reduce((a, [, v]) => a + v, 0) : 0;
    if (wins && !ink.paper) { const m = at((u0 + u1) / 2, level(0.5, d.last)); halo(p, m[0], m[1], p.h * 0.45 * k, own, 0.55 * Math.sqrt(wins / d.races) * dim * smooth(grow * 2 - 0.8)); }
  }
  plain(p);
}

function words(p: Pen, d: SpectraData) {
  const { n, at, step } = wall(p, d);
  const { c, ink } = p;
  const end = n * step;
  for (const [place, text] of [[1, "Won"], [10, "P10"], [20, "P20"]] as const) {
    if (place > d.last) continue;
    const [x, y] = at(end, (level(place, d.last) + level(place - 1, d.last)) / 2);
    if (!p.narrow) word(p, text, x - 10, y, { align: "right", color: ink.mute, a: smooth(p.grow * 2 - 0.6) });
  }
  // Every name hangs from the foot of its own column.
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i * step, -0.06), at((i + FULL) * step, -0.06)];
    const [x, y] = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 6];
    const name = d.drivers[i].short;
    c.font = `800 20px ${ink.sans}`;
    const size = Math.min((a[0] - b[0]) * 0.72, 23, (20 * (p.h * (p.narrow ? 0.985 : 0.965) - y)) / (c.measureText(name).width * 1.24));
    if (size < 11 && p.at !== i) continue;
    c.save();
    c.translate(x, y);
    c.rotate(-Math.PI / 2);
    word(p, name, 0, 0, { face: "sans", weight: 800, size: Math.max(11, size), align: "right", a: smooth(turn(p.grow, i, n) * 1.5) * (p.at < 0 || p.at === i ? 1 : 0.4) });
    c.restore();
  }
}

const art: Art<SpectraData> = { paint, words, hit: (x, y, _w, _h, d) => seen.get(d)?.(x, y) ?? -1, alive: true, takes: 2.4, rest: 0, bloom: 0.5 };

/** The field as a wall of spectra: a line for every classified finish, at the height of the place. */
export function DriversLight({ data, label, view }: { data: SpectraData; label: string; view: string }) {
  const says = (i: number) => { const m = data.drivers[i].marks; const n = (f: (place: number) => boolean) => m.filter((x) => f(x[1])).length; return `${data.drivers[i].name}: ${n((x) => x === 1)} won, ${n((x) => x > 0 && x <= 3)} on the podium, ${n((x) => x > 0)} of ${m.length} finished`; };
  return <Light data={data} art={art} label={label} says={says} href={(i) => `/drivers/${data.drivers[i].id}?season=${view}`} className="stage-art wall-art" />;
}
