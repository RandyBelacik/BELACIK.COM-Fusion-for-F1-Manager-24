"use client";

import { fmtDate, fmtMoney } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { hush, mark, nearest, type Spot } from "./ops";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, TAU, tint, word, type Pen } from "./light";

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

/** Height of a million at the shore, as a share of the height of the picture. */
const TALL = 0.0145;
/** How much farther away the first day is than the newest. */
const FAR = 5.4;

/** The view over the water: how far off a day is, and where a constructor and an amount stand at that distance. */
function sea(p: Pen, d: TideData) {
  const { w, h, narrow } = p;
  const n = d.teams.length;
  const rise = 1 - out(p.grow * 1.2);
  const sky = h * ((narrow ? 0.4 : 0.37) + Math.sin(p.t * 0.45) * 0.004 + p.look[1] * 0.014 + rise * 0.05);
  const lift = h * ((narrow ? 0.43 : 0.53) + rise * 0.2);
  const mid = w * (narrow ? 0.5 : 0.665) - p.look[0] * 10;
  const wide = w * (narrow ? 0.9 : 0.54);
  const big = h * (narrow ? 0.022 : TALL);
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

/** The crest between two constructors: a smooth line through every stored balance that never rises above its neighbours. */
function crestOf(levels: number[]): (x: number) => number {
  const n = levels.length;
  const step = levels.slice(1).map((v, i) => v - levels[i]);
  const lean = levels.map((_, i) => (i === 0 ? step[0] ?? 0 : i === n - 1 ? step[n - 2] : step[i - 1] * step[i] <= 0 ? 0 : (2 * step[i - 1] * step[i]) / (step[i - 1] + step[i])));
  return (x) => {
    const at = clamp(x) * (n - 1);
    const i = Math.min(Math.max(0, n - 2), Math.floor(at));
    const t = at - i;
    if (n < 2) return levels[0];
    return levels[i] * (1 + 2 * t) * (1 - t) ** 2 + lean[i] * t * (1 - t) ** 2 + levels[i + 1] * t * t * (3 - 2 * t) + lean[i + 1] * t * t * (t - 1);
  };
}

/** The wave at the shore. Its crest goes through the stored balances; the lines before it only carry its form. */
function wave(p: Pen, d: TideData, v: Sea, come: number) {
  if (come <= 0) return;
  const { c, ink } = p;
  const crest = crestOf(d.teams.map((t) => t.balance / 1000));
  const steps = 160;
  const s = v.off(d.days);
  const over = 0.7; // the water goes on beyond the first and the last constructor
  const pts = Array.from({ length: steps + 1 }, (_, i): [number, number, number] => {
    const lane = mix(-over, 1 + over, i / steps);
    const [x, y] = v.at(lane, s);
    const beyond = lane < 0 ? -lane / over : lane > 1 ? (lane - 1) / over : 0;
    return [x, y, v.px(crest(lane), s) * (1 - smooth(beyond * 1.3)) * come];
  });
  const line = (form: number, fall: number) => { c.beginPath(); pts.forEach(([x, y, up], i) => { const at = y + fall - up * form + Math.sin(i * 0.34 + p.t * 0.7 - fall * 0.09) * Math.min(1.3, fall / 9); if (i) c.lineTo(x, at); else c.moveTo(x, at); }); };
  // The body of the wave hides what lies behind it.
  plain(p);
  const high = Math.min(...pts.map(([, y, up]) => y - up));
  const g = c.createLinearGradient(0, high, 0, pts[0][1] + 20);
  g.addColorStop(0, alpha(ink.bg, 0.55)); g.addColorStop(1, alpha(ink.bg, 0.97));
  c.fillStyle = g; c.globalAlpha = come;
  line(1, 0); c.lineTo(pts.at(-1)![0], p.h); c.lineTo(pts[0][0], p.h); c.closePath(); c.fill();
  shine(p);
  c.lineJoin = "round";
  const many = 16;
  for (let k = many; k > 0; k--) {
    const u = k / many;
    c.strokeStyle = ink.paper ? "#7a6d80" : "#7d74cc"; c.lineWidth = 1; c.globalAlpha = come * 0.55 * (1 - u) ** 1.4;
    line(1 - u ** 0.8 * 0.85, u ** 1.4 * p.h * 0.13); c.stroke();
  }
  const [x0, x1] = [pts[0][0], pts.at(-1)![0]];
  const fade = (col: string) => { const f = c.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, alpha(col, 0)); f.addColorStop(0.32, col); f.addColorStop(0.75, col); f.addColorStop(1, alpha(col, 0.2)); return f; };
  for (const [wide, a, col] of ink.paper ? [[1.8, 0.95, "#3d3342"] as const] : [[8, 0.09, "#a99ff0"], [2.2, 0.85, "#b9b0f2"], [0.9, 1, "#ffffff"]] as const) { c.lineWidth = wide; c.globalAlpha = a * come; c.strokeStyle = fade(col); line(1, 0); c.stroke(); }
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
  wave(p, d, v, out(clamp(grow * 1.9 - 0.5)));
  // Where each constructor stands on the newest wave.
  d.teams.forEach((t, i) => {
    const a = smooth(grow * 3 - 2);
    const [x, y] = foot(d, v, i);
    spot.push([x, y, d.flows.length + i]);
    halo(p, x, y, t.own ? 30 : 18, colors[i], 0.7 * a);
    c.globalAlpha = a; c.fillStyle = ink.paper ? colors[i] : "#ffffff"; c.beginPath(); c.arc(x, y, t.own ? 3.6 : 2.2, 0, TAU); c.fill();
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
  const last = d.teams.length - 1;
  const crest = crestOf(d.teams.map((t) => t.balance / 1000));
  const [mid, shore] = v.at(0.5, v.off(d.days));
  const wide = v.at(1.5, v.off(d.days))[0] - mid;
  if (!p.narrow) for (const m of d.months) {
    const s = v.off(m.day);
    const [x, y] = v.at(1, s);
    const at = x + 58 / s ** 0.6;
    // Only where the wave does not stand in front of it.
    const lane = (at + 12 - mid) / wide + 0.5;
    if (at < p.w - 40 && y + 10 < shore - v.px(crest(lane), v.off(d.days))) word(p, m.label, at, y, { size: 11, color: ink.mute, a: a * clamp(1.3 - s * 0.14, 0.5) });
  }
  d.teams.forEach((t, i) => {
    if (!t.own && i !== last && (p.narrow || i !== 0)) return;
    const [x, y] = foot(d, v, i);
    if (x < p.w * (p.narrow ? 0 : 0.36) || (!p.narrow && x < p.w * 0.52 && y > p.h * 0.6)) return;
    const right = x > p.w - 130;
    const at = right ? Math.min(x + 8, p.w - 14) : x;
    const wide = t.short.length * (t.own ? 11 : 9);
    hush(p, right ? at - wide / 2 : at, y - 30, wide + 60, 58, a);
    word(p, t.short, at, y - 38, { face: "sans", weight: 800, size: t.own ? 15 : 13, align: right ? "right" : "center", a });
    word(p, fmtMoney(t.balance), at, y - 20, { size: t.own ? 12 : 11, color: t.balance < 0 ? ink.accent : ink.mute, align: right ? "right" : "center", a });
  });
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
