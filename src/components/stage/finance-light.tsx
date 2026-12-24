"use client";

import { fmtDate, fmtMoney } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { mark, nearest, type Spot } from "./ops";
import { clear } from "./words";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, word, type Pen } from "./light";

export type TideTeam = { id: number; name: string; short: string; color: string | null; own: boolean; balance: number };
export type TideData = {
  /** From the left to the right of the water. */
  teams: TideTeam[];
  from: string;
  to: string;
  /** Days between the two dates. */
  days: number;
  /** One per constructor and day: team, day, received and paid, in thousands. */
  flows: [team: number, day: number, received: number, paid: number][];
  /** First days of the months. */
  months: { day: number; label: string }[];
};

/** The most a million may measure at the shore, as a share of the height of the picture. */
const TALL = 0.024;
/** How much farther away the first day is than the newest. */
const FAR = 5.4;

/** Height of a million at the shore: as large as the richest constructor and the largest day leave room for. */
const heights = new WeakMap<TideData, number>();
function tall(d: TideData): number {
  const known = heights.get(d);
  if (known) return known;
  let most = TALL;
  for (const t of d.teams) if (t.balance > 0) most = Math.min(most, 0.5 / (t.balance / 1e6));
  for (const [, day, received] of d.flows) if (received) {
    const s = mix(FAR, 1, clamp(day / Math.max(1, d.days)));
    most = Math.min(most, ((0.37 + 0.48 / s - 0.13) * s ** 0.8) / (received / 1000));
  }
  heights.set(d, most);
  return most;
}

/** The view over the water: how far off a day is, and where a constructor and an amount stand at that distance. */
function sea(p: Pen, d: TideData) {
  const { w, h, narrow } = p;
  const n = d.teams.length;
  const rise = 1 - out(p.grow * 1.2);
  const sky = h * ((narrow ? 0.4 : 0.37) + Math.sin(p.t * 0.45) * 0.004 + p.look[1] * 0.014 + rise * 0.05);
  const lift = h * ((narrow ? 0.43 : 0.48) + rise * 0.2);
  const mid = w * (narrow ? 0.5 : 0.7) - p.look[0] * 10;
  const wide = w * (narrow ? 0.9 : 0.5);
  const big = h * tall(d) * (narrow ? 0.94 : 1);
  return {
    sky,
    /** Place of a lane (0 to 1 across) on the water at a distance, and the scale there. */
    at: (lane: number, s: number): [number, number, number] => [mid + ((lane - 0.5) * wide - p.look[0] * 26) / s ** 0.8, sky + lift / s, 1 / s],
    lane: (i: number) => (n > 1 ? i / (n - 1) : 0.5),
    off: (day: number) => mix(FAR, 1, clamp(day / Math.max(1, d.days), -0.2, 1.3)),
    px: (thousands: number, s: number) => (thousands / 1000) * (big / s ** 0.8),
  };
}
type Sea = ReturnType<typeof sea>;

/** The balance of a constructor at the shore: a post of light from the water up, or down into it below zero. */
function post(p: Pen, x: number, y: number, up: number, color: string, own: boolean, a: number) {
  if (a <= 0) return;
  const { c, ink } = p;
  const wide = (own ? 9 : 6) * (p.narrow ? 0.55 : 1);
  const top = y - up;
  // The ground under it, so that no day behind it is taken for a part of it.
  plain(p);
  c.globalAlpha = 0.72 * a; c.fillStyle = ink.bg; c.fillRect(x - wide * 1.1, Math.min(y, top), wide * 2.2, Math.abs(up));
  shine(p);
  const g = c.createLinearGradient(0, y, 0, top);
  g.addColorStop(0, alpha(color, 0.12)); g.addColorStop(0.7, alpha(color, 0.75)); g.addColorStop(1, color);
  c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - wide / 2, Math.min(y, top), wide, Math.max(1.5, Math.abs(up)));
  if (!ink.paper) {
    const w = c.createLinearGradient(0, y, 0, top);
    w.addColorStop(0.35, alpha("#ffffff", 0)); w.addColorStop(1, "#ffffff");
    c.globalAlpha = a * (own ? 1 : 0.8); c.fillStyle = w; c.fillRect(x - wide / 6, Math.min(y, top), wide / 3, Math.abs(up));
    // Where it stands, its light lies on the water.
    c.save(); c.translate(x, y); c.scale(1, 0.16); halo(p, 0, 0, own ? 46 : 32, color, 0.6 * a); c.restore();
  }
  // The end of it is the amount.
  c.globalAlpha = a; c.fillStyle = ink.paper ? color : "#ffffff"; c.fillRect(x - wide * 1.15, top - 1, wide * 2.3, 2.4);
  halo(p, x, top, own ? 34 : 20, color, 0.75 * a);
  c.globalAlpha = 1;
}

/** A light lying in water: the ripples break it into short strokes that widen towards the reader. */
function streak(c: CanvasRenderingContext2D, x: number, y: number, len: number, wide: number, k: number, t: number) {
  const step = 2 + 2.4 * k;
  for (let at = 0; at < len; at += step) {
    const half = wide * (0.7 + 0.5 * Math.sin(at * 0.55 + t * 1.6 + x) + (at / 160)) * (at + step > len ? 0.6 : 1);
    const slip = Math.sin(at * 0.23 - t * 1.1 + x * 0.7) * wide * 0.35 * Math.min(1, at / 20);
    c.moveTo(x + slip - half, y + at); c.lineTo(x + slip + half, y + at);
  }
}

function paint(p: Pen, d: TideData) {
  const { c, ink, grow } = p;
  const v = sea(p, d);
  const colors = d.teams.map((t) => tint(t.color, ink));
  const span = Math.max(1, d.days);
  const spot: Spot[] = [];
  // Pointing at one constructor lets the others step back.
  const only = p.at < 0 ? -1 : p.at < d.flows.length ? d.flows[p.at][0] : p.at - d.flows.length;
  const dim = (t: number) => (only < 0 || only === t ? 1 : 0.2);
  shine(p);
  // The horizon: a thin haze under which the first day of the ledger stands.
  const [hx, hy] = v.at(0.5, FAR);
  c.save(); c.translate(hx, hy); c.scale(1, 0.09);
  halo(p, 0, 0, p.w * 0.46, ink.paper ? "#b9abb8" : "#4c4a8c", 0.3 * smooth(grow * 2));
  c.restore();
  // Still water, one line a week.
  c.lineCap = "butt"; c.strokeStyle = ink.line; c.lineWidth = 1;
  for (let day = 0; day <= d.days; day += 7) {
    const s = v.off(day);
    const [, y, k] = v.at(0, s);
    const [x0, x1] = [0, p.w];
    c.globalAlpha = (0.16 + 0.3 * k) * smooth(grow * 3);
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
  }
  // From the horizon to the shore, day by day: what came in stands on the water, what went out lies in it.
  for (let i = 0; i < d.flows.length; ) {
    const day = d.flows[i][1];
    let j = i;
    while (j < d.flows.length && d.flows[j][1] === day) j++;
    const come = out(clamp(grow * 2.1 - (day / span) * 0.95));
    const s = v.off(day);
    const k = 1 / s;
    if (come > 0) for (let q = i; q < j; q++) {
      const [t, , received, paid] = d.flows[q];
      const [x, y] = v.at(v.lane(t), s);
      const own = d.teams[t].own;
      const col = colors[t];
      if (paid) {
        const len = Math.max(1.5, v.px(paid, s) * come);
        const wide = (own ? 2.6 : 2) * (0.5 + k) + Math.min(2.5, len / 60);
        c.strokeStyle = col; c.lineWidth = 0.9 + 0.8 * k; c.globalAlpha = (own ? 0.8 : 0.5) * dim(t);
        c.beginPath(); streak(c, x, y + 1, len, wide, k, p.t); c.stroke();
        if (len > 30 && !ink.paper && dim(t) === 1) { const g = c.createLinearGradient(0, y, 0, y + len); g.addColorStop(0, alpha(col, 0.3)); g.addColorStop(1, alpha(col, 0.02)); c.globalAlpha = 0.6; c.strokeStyle = g; c.lineWidth = wide * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + len); c.stroke(); }
      }
      if (received) {
        const len = Math.max(1.5, v.px(received, s) * come);
        const wide = (own ? 2.6 : 2) * (0.5 + 0.8 * k);
        c.strokeStyle = col;
        c.globalAlpha = 0.9 * dim(t); c.lineWidth = wide; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - len); c.stroke();
        spot.push([x, y - len, q]);
        if (len > 12 && !ink.paper && dim(t) === 1) {
          c.globalAlpha = 0.1; c.lineWidth = wide * 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - len); c.stroke();
          c.globalAlpha = own || only >= 0 ? 0.95 : 0.6; c.strokeStyle = "#ffffff"; c.lineWidth = wide * 0.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - len); c.stroke();
          if (len > 26) halo(p, x, y - len, 4 + 5 * k, "#ffffff", 0.5);
        }
      }
    }
    i = j;
  }
  // The shore: the newest day, and on it what every constructor has.
  const [, shore] = v.at(0.5, v.off(d.days));
  const line = c.createLinearGradient(0, 0, p.w, 0);
  const pale = ink.paper ? "#7a6d80" : "#8f86d8";
  line.addColorStop(p.narrow ? 0 : 0.36, alpha(pale, 0)); line.addColorStop(p.narrow ? 0.1 : 0.5, pale); line.addColorStop(1, pale);
  c.globalAlpha = 0.7 * smooth(grow * 2.4 - 0.8); c.strokeStyle = line; c.lineWidth = 1; c.beginPath(); c.moveTo(0, shore); c.lineTo(p.w, shore); c.stroke();
  d.teams.forEach((t, i) => {
    const a = smooth(grow * 3 - 1.4 - (0.5 * i) / d.teams.length);
    const [x, y] = foot(d, v, i);
    post(p, x, shore, (shore - y) * out(clamp(a)), colors[i], t.own, a * (only < 0 || only === i ? 1 : 0.26));
    spot.push([x, y, d.flows.length + i], [x, mix(y, shore, 0.35), d.flows.length + i], [x, mix(y, shore, 0.7), d.flows.length + i]);
  });
  c.globalAlpha = 1;
  plain(p);
  mark(d, spot);
}
/** Where the newest balance of a constructor stands. */
function foot(d: TideData, v: Sea, i: number): [number, number] {
  const s = v.off(d.days);
  const [x, y] = v.at(v.lane(i), s);
  return [x, y - v.px(d.teams[i].balance / 1000, s)];
}

function words(p: Pen, d: TideData) {
  const { ink } = p;
  const v = sea(p, d);
  const a = smooth(p.grow * 3 - 2);
  const n = d.teams.length;
  // The months stand in one column left of the lights, from the shore to the horizon as far as there is room for them.
  let above = Infinity;
  if (!p.narrow) for (const m of [...d.months].reverse()) {
    const s = v.off(m.day);
    const [, y] = v.at(0, s);
    if (y > p.h * 0.62 || above - y < 15) continue;
    above = y;
    word(p, m.label, p.w * 0.53, y, { size: 11, color: ink.mute, align: "right", a: a * clamp(1.2 - s * 0.1, 0.65) });
  }
  // Every constructor has its name over its post; one without room goes higher, on a thin line.
  const only = p.at < 0 ? -1 : p.at < d.flows.length ? d.flows[p.at][0] : p.at - d.flows.length;
  const taken: [number, number, number, number][] = [];
  const order = d.teams.map((_, i) => i).sort((x, y) => Number(d.teams[y].own) - Number(d.teams[x].own) || y - x);
  for (const i of order) {
    const t = d.teams[i];
    const big = t.own || i === only;
    if (p.narrow && !big && i !== n - 1) continue;
    const [x, y] = foot(d, v, i);
    const size = big ? 15 : 12;
    // The balance of one's own constructor stands large beside the picture already.
    const sum = i === only || (i === n - 1 && !t.own);
    const half = Math.max(t.short.length * size * 0.33, sum ? 24 : 0);
    const tall = sum ? 36 : 18;
    const at = clamp(x, half + 12, p.w - half - 14);
    let low = Math.min(y, v.at(0, 1)[1]) - 12;
    for (let tries = 0; tries < 12 && taken.some(([l, r, t, b]) => at + half + 7 > l && at - half - 7 < r && low - tall < b && low > t); tries++) low -= 8;
    taken.push([at - half, at + half, low - tall, low]);
    const k = a * (only < 0 || only === i ? 1 : 0.35);
    if (y - low > 26) { p.c.globalAlpha = 0.4 * k; p.c.strokeStyle = ink.fg; p.c.lineWidth = 1; p.c.beginPath(); p.c.moveTo(x, y - 6); p.c.lineTo(x, low + 2); p.c.stroke(); p.c.globalAlpha = 1; }
    if (tall > 18) clear(p, fmtMoney(t.balance), at, low - 6, 12, { align: "center", color: t.balance < 0 ? ink.accent : ink.fg, a: k });
    clear(p, t.short, at, low - (tall > 18 ? 23 : 7), size, { face: "sans", weight: 800, align: "center", a: k });
  }
}

const art: Art<TideData> = { paint, words, hit: (x, y, _w, _h, d) => nearest(d, x, y), alive: true, takes: 2.6, rest: 7, bloom: 0.5 };

const dayOf = (d: TideData, n: number) => fmtDate(new Date(Date.parse(d.from) + n * 86_400_000).toISOString().slice(0, 10));
/** The money of the season as lights over dark water. */
export function FinanceLight({ data: d, label }: { data: TideData; label: string }) {
  const team = (i: number) => d.teams[i < d.flows.length ? d.flows[i][0] : i - d.flows.length];
  const says = (i: number) => {
    if (i >= d.flows.length) return `${team(i).name}: ${fmtMoney(team(i).balance)}`;
    const [, day, received, paid] = d.flows[i];
    return `${team(i).name}, ${dayOf(d, day)}: ${[received && `${fmtMoney(received * 1000)} received`, paid && `${fmtMoney(paid * 1000)} paid`].filter(Boolean).join(", ")}`;
  };
  return <Light data={d} art={art} label={label} says={says} href={(i) => `/teams/${team(i).id}?tab=money`} />;
}
