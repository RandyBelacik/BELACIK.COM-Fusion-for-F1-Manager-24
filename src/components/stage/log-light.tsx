"use client";

import { Light, type Art } from "./canvas";
import { alpha, halo, mix, out, plain, shine, smooth, tint, tube, word, type Pen } from "./light";
import { hush, mark, nearest, type Spot } from "./ops";

export type LogCar = { who: string; from: number | null; to: number | null; points: number; /** Not classified. */ out: boolean };
/** A weekend of the log, the oldest first. */
export type LogWeekend = { no: number; code: string; name: string; date: string | null; href: string | null; run: boolean; year: string; points: number; cars: LogCar[] };
export type LogData = { weekends: LogWeekend[]; color: string | null; /** Cars in the largest field. */ field: number; most: number };

const kept = new WeakMap<LogData, { list: LogWeekend[]; pairs: string[] }>();
/** The weekends that were run, and the names of the newest that have a line of their own. */
function own(d: LogData) {
  let k = kept.get(d);
  if (!k) { const list = d.weekends.filter((w) => w.run); kept.set(d, (k = { list, pairs: [...new Set(list.toReversed().flatMap((w) => w.cars.map((c) => c.who)))] })); }
  return k;
}

/** A wall that comes towards the reader: weekends from the far left to the near right, first place along its upper edge, the floor below. */
function wall(p: Pen, d: LogData) {
  const n = Math.max(1, own(d).list.length);
  const deep = p.narrow ? 0.7 : 1.6;
  const far = 1 / (1 + deep);
  const [x0, x1] = p.narrow ? [p.w * 0.06, p.w * 0.9] : [p.w * 0.3, p.w * 0.9];
  const turn = p.look[0] * 0.012 * p.w;
  const vx = (x0 - x1 * far) / (1 - far) + turn;
  const vy = p.h * (p.narrow ? 0.3 : 0.27);
  const [top, foot] = p.narrow ? [p.h * 0.2, p.h * 0.74] : [p.h * 0.1, p.h * 0.72];
  // The share of the wall behind a weekend: with many of them the near ones do not take all the room.
  const at = (i: number, y: number): [number, number, number] => { const s = i / n; const k = 1 / (1 + (1 - s) * deep); return [vx + (x1 + turn - vx) * k, vy + (mix(top, foot, y) - vy) * k, k]; };
  /** Where a place is, from the first at the upper edge; the lowest fifth of the wall is left to the points. */
  const place = (q: number) => 0.03 + 0.7 * ((q - 1) / Math.max(1, d.field - 1));
  return { n, at, place };
}
const seen = (p: Pen, i: number, n: number) => smooth(p.grow * 2.4 - (i / n) * 1.4);

function paint(p: Pen, d: LogData) {
  const { c, ink } = p;
  const { list, pairs } = own(d);
  const { n, at, place } = wall(p, d);
  const tone = tint(d.color, ink, ink.accent);
  const second = ink.paper ? ink.mute : "#ffffff";
  const lost = ink.paper ? "#b8391a" : "#ff6a3c";
  const line = (l: readonly (readonly [number, number, number])[]) => l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  shine(p);
  // The heights that matter: first place, the last one that scores, the floor.
  for (const [y, a] of [[place(1), 0.5], [place(10), 0.32], [1, 0.6]] as const) { c.globalAlpha = a * smooth(p.grow * 3); c.strokeStyle = ink.mute; c.lineWidth = 1; c.beginPath(); line([at(0, y), at(n, y)]); c.stroke(); }
  const zone = c.createLinearGradient(at(0, 0)[0], 0, at(n, 0)[0], 0);
  zone.addColorStop(0, alpha(tone, 0.01)); zone.addColorStop(1, alpha(tone, ink.paper ? 0.1 : 0.075));
  c.globalAlpha = smooth(p.grow * 3); c.fillStyle = zone; c.beginPath(); line([at(0, place(1)), at(n, place(1)), at(n, place(10)), at(0, place(10))]); c.closePath(); c.fill();
  const spots: Spot[] = [];
  // What the weekend brought stands on the floor, and the floor gives it back.
  list.forEach((w, i) => {
    const a = seen(p, i, n) * (p.at < 0 || p.at === d.weekends.indexOf(w) ? 1 : 0.4);
    const mid = i + 0.5;
    const tall = d.most > 0 ? 0.62 * (w.points / d.most) * out(seen(p, i, n)) : 0;
    const [l, r] = [i + 0.2, i + 0.8];
    const chosen = p.at === d.weekends.indexOf(w);
    if (tall > 0) {
      const quad = [at(l, 1), at(r, 1), at(r, 1 - tall), at(l, 1 - tall)];
      const g = c.createLinearGradient(0, quad[0][1], 0, quad[3][1]);
      const best = w.points === d.most;
      g.addColorStop(0, alpha(tone, 0.08)); g.addColorStop(1, alpha(tone, best || chosen ? 0.85 : 0.42));
      c.globalAlpha = a * mix(0.55, 1, quad[1][2]); c.fillStyle = g; c.beginPath(); line(quad); c.closePath(); c.fill();
      c.strokeStyle = best && !ink.paper ? "#ffffff" : tone; c.lineWidth = 1.6; c.beginPath(); line([quad[3], quad[2]]); c.stroke();
      const under = [at(l, 1), at(r, 1), at(r, 1 + tall * 0.35), at(l, 1 + tall * 0.35)];
      const m = c.createLinearGradient(0, under[0][1], 0, under[2][1] + 1);
      m.addColorStop(0, alpha(tone, 0.2)); m.addColorStop(1, alpha(tone, 0));
      c.fillStyle = m; c.beginPath(); line(under); c.closePath(); c.fill();
    }
    if (chosen) { c.globalAlpha = 0.7; c.strokeStyle = ink.fg; c.lineWidth = 1; c.beginPath(); line([at(mid, 0), at(mid, 1)]); c.stroke(); }
    spots.push([at(mid, 0.5)[0], 0, d.weekends.indexOf(w)]);
  });
  mark(d, spots);
  // Every driver is one line: through a weekend it runs from the grid to the flag, between two weekends it is thin.
  const names = pairs.slice(0, 8);
  names.toReversed().forEach((who) => {
    // Whoever is in the car now shines, whoever was before is behind.
    const rank = names.indexOf(who);
    const col = rank === 1 ? second : tone;
    const now = rank < 2;
    let last: [number, number, number] | null = null;
    let lastAt = -2;
    list.forEach((w, i) => {
      const car = w.cars.find((x) => x.who === who);
      const a = seen(p, i, n) * (now ? 1 : 0.5) * (p.at < 0 || p.at === d.weekends.indexOf(w) ? 1 : 0.35);
      const start = car?.from ?? car?.to;
      if (!car || start == null || a <= 0.01) return;
      const [u0, u1] = [i + 0.16, i + (car.out ? 0.5 : 0.84)];
      const end = car.out ? start : (car.to ?? start);
      const from = at(u0, place(start));
      if (last && lastAt === i - 1) { c.globalAlpha = 0.35 * a; c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); line([last, from]); c.stroke(); }
      const run = Array.from({ length: 13 }, (_, k) => at(mix(u0, u1, k / 12), place(mix(start, end, smooth(k / 12)))));
      const wide = mix(0.9, 3, from[2]) * (car.points ? 1 : 0.7);
      tube(p, () => line(run), car.out ? lost : col, wide, car.points ? 0.75 : 0.3, ink.paper ? col : "#ffffff", a * (car.points ? 1 : 0.62));
      last = run.at(-1)!; lastAt = i;
      if (car.points || car.out) halo(p, last[0], last[1], wide * (end === 1 ? 7 : 4), car.out ? lost : col, 0.55 * a);
      if (car.out) lastAt = -2;
    });
  });
  // The newest weekend burns a little, as it is the one one comes for.
  if (list.length && p.at < 0) { const [x, y, k] = at(n - 0.5, 1); halo(p, x, y, 60 * k, tone, (0.16 + 0.05 * Math.sin(p.t * 1.3)) * smooth(p.grow * 3 - 2)); }
  plain(p);
}

function words(p: Pen, d: LogData) {
  const { ink } = p;
  const { list, pairs } = own(d);
  const { n, at, place } = wall(p, d);
  const a = smooth(p.grow * 3 - 1.6);
  if (a <= 0) return;
  for (const q of [1, 10]) { const [x, y] = at(0, place(q)); word(p, `P${q}`, x - 8, y, { align: "right", size: p.narrow ? 10 : 12, color: ink.mute, a }); }
  // As many names of races as there is room for, always the newest and the one pointed at.
  let left = Infinity;
  let begun = "";
  for (let i = n - 1; i >= 0; i--) {
    const w = list[i];
    if (!w) continue;
    const [x, y, k] = at(i + 0.5, 1);
    const size = mix(10, 14, k);
    const chosen = p.at === d.weekends.indexOf(w);
    if (left - x > size * 2.9 || chosen) {
      const tall = d.most > 0 ? 0.62 * (w.points / d.most) : 0;
      if (left - x > size * 2.9) left = x;
      word(p, w.code, x, y + size * 1.1, { align: "center", size, weight: 700, color: i === n - 1 || chosen ? ink.fg : ink.mute, a });
      if (w.points && k > 0.55) { const [, up] = at(i + 0.5, 1 - tall); word(p, w.points.toLocaleString("en-GB"), x, up - size * 0.9, { align: "center", face: "sans", weight: 850, size: size * 1.25, a: a * (p.at < 0 || chosen ? 1 : 0.4) }); }
    }
  }
  // The year at the first of its weekends.
  list.forEach((w, i) => { if (w.year === begun) return; begun = w.year; const [x, y, k] = at(i + 0.15, 0); word(p, w.year, x, y - 12, { face: "sans", weight: 850, size: mix(12, 18, k), color: ink.mute, a }); });
  // Whose line it is, at its newest end.
  const ends = pairs.slice(0, 2).flatMap((who, r) => { const i = list.findLastIndex((w) => w.cars.some((c) => c.who === who)); const car = list[i]?.cars.find((c) => c.who === who); const q = car && (car.out ? car.from : (car.to ?? car.from)); return q == null || i < n - 1 ? [] : [{ who, r, y: at(n, place(q))[1] }]; }).sort((x, y) => x.y - y.y);
  if (ends.length > 1 && ends[1].y - ends[0].y < 22) { const m = (ends[0].y + ends[1].y) / 2; ends[0].y = m - 11; ends[1].y = m + 11; }
  if (!p.narrow) for (const q of ends) { const x = at(n, 0)[0] + 10; hush(p, x + 40, q.y, 110, 26, a); word(p, q.who.split(" ").at(-1)!, x, q.y, { face: "sans", weight: 750, size: 16, color: q.r === 1 ? ink.fg : tint(d.color, ink, ink.accent), a }); }
}

const hit = (x: number, y: number, _w: number, h: number, d: LogData) => (y > h * 0.82 ? -1 : nearest(d, x, 0, 60));
const art: Art<LogData> = { paint, words, hit, alive: true, takes: 2.4, rest: 2, bloom: 0.42 };

/** The weekends of one constructor as one wall: every driver a line from the grid to the flag, the points as light on the floor below. */
export function LogLight({ data, label }: { data: LogData; label: string }) {
  return <Light data={data} art={art} label={label} href={(i) => data.weekends[i]?.href ?? null} says={(i) => {
    const w = data.weekends[i];
    if (!w) return "";
    const cars = w.cars.map((c) => `${c.who.split(" ").at(-1)} ${c.from == null ? "" : `P${c.from} to `}${c.out ? "out" : c.to == null ? "—" : `P${c.to}`}`).join(", ");
    return `${w.name}${cars ? `: ${cars}` : ""}, ${w.points} ${w.points === 1 ? "point" : "points"}`;
  }} />;
}
