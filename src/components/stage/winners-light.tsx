"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { clamp, halo, plain, shine, smooth, tint, tube, type Pen } from "./light";

/** One race: in which lane it was won and in whose colour. Without a lane it has not been run. */
export type Won = { id: number; says: string; lane: number | null; color: string | null; /** First race of a season. */ opens: boolean; next: boolean };
export type WinnersData = { races: Won[]; lanes: number };

/** The canvas is this much larger than the lines on every side, so that no light ends at an edge. */
const PAD = 24;
const spot = (w: number, h: number, d: WinnersData, i: number): [number, number] => [((i + 0.5) / d.races.length) * w, (((d.races[i].lane ?? 0) + 0.5) / d.lanes) * h];

function paint(p: Pen, d: WinnersData) {
  const { c, ink } = p;
  const [w, h] = [p.w - 2 * PAD, p.h - 2 * PAD];
  c.translate(PAD, PAD);
  const n = d.races.length;
  const step = w / n;
  const run = d.races.findLastIndex((r) => r.lane != null) + 1;
  const head = smooth(p.grow) * run;
  shine(p);
  // A line for every winner and a cut at every season.
  c.strokeStyle = ink.line; c.lineWidth = 1;
  for (let l = 0; l < d.lanes; l++) { const y = ((l + 0.5) / d.lanes) * h; c.globalAlpha = 0.55; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  d.races.forEach((r, i) => { if (r.opens && i) { c.globalAlpha = 0.9; c.beginPath(); c.moveTo(i * step, 0); c.lineTo(i * step, h); c.stroke(); } });
  const thick = Math.min(22, (h / d.lanes) * 0.26);
  const half = Math.min(step * 0.5, Math.max(step * 0.36, 3));
  d.races.slice(0, run).forEach((r, i) => {
    const come = clamp(head - i);
    if (r.lane == null || come <= 0) return;
    const [x, y] = spot(w, h, d, i);
    const col = tint(r.color, ink);
    const quiet = p.at >= 0 && p.at !== i ? 0.28 : 1;
    // The win goes over from one to the other.
    const before = i ? d.races[i - 1] : null;
    if (before?.lane != null && before.lane !== r.lane) {
      const [x0, y0] = spot(w, h, d, i - 1);
      const from = tint(before.color, ink);
      const g = c.createLinearGradient(0, y0, 0, y);
      g.addColorStop(0, from); g.addColorStop(1, col);
      const path = () => { c.moveTo(x0 + half, y0); c.bezierCurveTo(x0 + step * 0.72, y0, x - step * 0.72, y, x - half, y); };
      tube(p, path, g, 2.2, 0.75 * come * quiet, g);
    }
    // Wins in a row are one bar with a hair between the races.
    const [a, b] = [x - half, x - half + 2 * half * come];
    halo(p, x, y, thick * 2.2, col, 0.24 * come * quiet);
    c.globalAlpha = quiet; c.fillStyle = col;
    c.fillRect(a, y - thick / 2, b - a, thick);
    if (!ink.paper) { c.globalAlpha = 0.8 * quiet; c.fillStyle = "#ffffff"; c.fillRect(a, y - thick * 0.14, b - a, thick * 0.28); }
  });
  if (p.grow < 1 && run) { const i = Math.min(run - 1, Math.floor(head)); const [x, y] = spot(w, h, d, i); halo(p, x, y, 90, tint(d.races[i].color, ink), 0.8 * (1 - p.grow ** 6)); }
  // The next race waits at the end of it, on nobody's line.
  const next = d.races.findIndex((r) => r.next);
  if (next >= 0) { const x = (next + 0.5) * step; c.strokeStyle = ink.accent; c.lineWidth = 2; c.globalAlpha = 0.9 * smooth(p.grow * 4 - 3); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  plain(p);
}

const hit = (px: number, py: number, pw: number, ph: number, d: WinnersData) => {
  const [x, y, w, h] = [px - PAD, py - PAD, pw - 2 * PAD, ph - 2 * PAD];
  const i = Math.floor((x / w) * d.races.length);
  const r = d.races[i];
  return r && (r.next || (r.lane != null && Math.abs((r.lane + 0.5) / d.lanes - y / h) < 0.5 / d.lanes)) ? i : -1;
};

const art: Art<WinnersData> = { paint, hit, takes: 2.4, bloom: 0.3 };

/** One light through all races: it stands in the line of whoever won. */
export function WinnersLight({ data, label }: { data: WinnersData; label: string }) {
  return <Light data={data} art={art} label={label} className="winners-art" says={(i) => data.races[i].says} href={(i) => `/races/${data.races[i].id}`} />;
}
