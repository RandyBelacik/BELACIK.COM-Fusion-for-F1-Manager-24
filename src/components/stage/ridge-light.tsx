"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, out, plain, shine, smooth, tint, turn, type Pen } from "./light";

/** How a title was won: the lead of the champion over the best of the others after each round, negative while behind. */
export type Ridge = { id: number; note: string; color: string | null; leads: number[] };
export type RidgeData = { seasons: Ridge[]; /** Rounds of the longest season: one scale for all. */ rounds: number };

/** The canvas is this much larger than the rows on every side, so that no light ends at an edge. */
const PAD = 24;
/** The rows of the page are equally high, so the picture needs no more than their number. */
function shape(w: number, h: number, narrow: boolean, d: RidgeData) {
  const row = h / d.seasons.length;
  const [x0, x1] = narrow ? [0, w] : [w * 0.44, w - 152];
  const most = Math.max(1, ...d.seasons.flatMap((s) => s.leads));
  const least = Math.min(0, ...d.seasons.flatMap((s) => s.leads));
  // What lies below the line gets the room that is there, on the same scale as what lies above it.
  const one = Math.min((row * (narrow ? 0.44 : d.seasons.length > 1 ? 1.3 : 0.62)) / most, (row * (narrow ? 0.2 : 0.38)) / Math.max(1e-6, -least));
  return { row, base: (i: number) => (i + 0.76) * row, x: (round: number) => x0 + (round / Math.max(1, d.rounds)) * (x1 - x0), one };
}

function paint(p: Pen, d: RidgeData) {
  const { c, ink } = p;
  const [w, h] = [p.w - 2 * PAD, p.h - 2 * PAD];
  const s = shape(w, h, p.narrow, d);
  c.translate(PAD, PAD);
  d.seasons.forEach((season, i) => {
    const come = turn(p.grow, i, d.seasons.length, 0.6);
    const base = s.base(i);
    const col = tint(season.color, ink);
    const quiet = p.at >= 0 && p.at !== i ? 0.3 : 1;
    const upto = smooth(come) * season.leads.length;
    const pts: [number, number, number][] = [[s.x(0), base, 0]];
    season.leads.forEach((lead, n) => { const k = clamp(upto - n); if (k > 0) pts.push([s.x(n + k), base - (k < 1 ? pts.at(-1)![2] + (lead - pts.at(-1)![2]) * k : lead) * s.one, lead]); });
    const ridge = () => pts.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y)));
    const last = pts.at(-1)!;
    // A nearer ridge stands before the one behind it.
    plain(p);
    c.fillStyle = ink.bg; c.globalAlpha = 0.72;
    c.beginPath(); ridge(); c.lineTo(last[0], base); c.closePath(); c.fill();
    shine(p);
    c.strokeStyle = ink.line; c.lineWidth = 1; c.globalAlpha = 0.9 * out(come); c.beginPath(); c.moveTo(s.x(0), base); c.lineTo(s.x(d.rounds), base); c.stroke();
    const top = Math.max(1, ...season.leads) * s.one;
    const g = c.createLinearGradient(0, base - top, 0, base);
    g.addColorStop(0, alpha(col, ink.paper ? 0.55 : 0.62)); g.addColorStop(1, alpha(col, 0.03));
    c.save();
    c.beginPath(); c.rect(-PAD, -PAD, p.w, base + PAD); c.clip();
    c.fillStyle = g; c.globalAlpha = quiet; c.beginPath(); ridge(); c.lineTo(last[0], base); c.closePath(); c.fill();
    // One blade of light for each round.
    c.lineCap = "butt";
    pts.slice(1).forEach(([x, y], n) => { if (y >= base) return; const b = c.createLinearGradient(0, y, 0, base); b.addColorStop(0, alpha(col, 0.95)); b.addColorStop(1, alpha(col, 0)); c.strokeStyle = b; c.globalAlpha = (n % 5 === 4 ? 0.9 : 0.42) * quiet; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, base); c.stroke(); });
    c.restore();
    c.lineJoin = "round"; c.lineCap = "round";
    for (const [wide, a, color] of (ink.paper ? [[2.4, 1, col]] : [[14, 0.09, col], [6, 0.2, col], [3, 1, col], [1.3, 0.95, "#ffffff"]]) as [number, number, string][]) { c.strokeStyle = color; c.globalAlpha = a * quiet; c.lineWidth = wide; c.beginPath(); ridge(); c.stroke(); }
    if (come > 0) { halo(p, last[0], last[1], 32, col, 0.7 * quiet); c.globalAlpha = quiet; c.fillStyle = ink.paper ? col : "#ffffff"; c.beginPath(); c.arc(last[0], last[1], 4, 0, 7); c.fill(); }
  });
  plain(p);
}

const hit = (_x: number, y: number, _w: number, h: number, d: RidgeData) => Math.max(0, Math.min(d.seasons.length - 1, Math.floor(((y - PAD) / (h - 2 * PAD)) * d.seasons.length)));

const art: Art<RidgeData> = { paint, hit, takes: 2, bloom: 0.38 };

export function RidgeLight({ data, label }: { data: RidgeData; label: string }) {
  return <Light data={data} art={art} label={label} className="ridges-art" says={(i) => data.seasons[i].note} href={(i) => `/seasons/${data.seasons[i].id}`} />;
}
