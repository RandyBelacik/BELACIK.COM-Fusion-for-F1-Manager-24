"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, halo, mix, out, plain, shine, smooth, tint, turn, type Pen } from "./light";
import { clear } from "./words";

/** How far second place was behind the winner in one race, in seconds, in the colour of the car that won. */
export type Gap = { id: number; says: string; s: number; color: string | null };
export type GapsData = { gaps: Gap[]; /** End of the scale, in seconds. */ most: number };

/** The canvas is this much larger than the scale at both sides. */
const PAD = 24;
const FOOT = 34;
const placeOf = (w: number, d: GapsData, s: number) => PAD + 6 + (s / d.most) * (w - 2 * PAD - 12);
/** Whole steps for the scale, so that its numbers stay apart. */
const stepOf = (w: number, d: GapsData) => [1, 2, 5, 10, 20, 30, 60].find((n) => (n / d.most) * (w - 2 * PAD) >= 44) ?? 120;

function paint(p: Pen, d: GapsData) {
  const { c, ink, w } = p;
  const floor = p.h - FOOT;
  const top = 14;
  shine(p);
  c.lineCap = "butt";
  c.strokeStyle = ink.line; c.lineWidth = 1; c.globalAlpha = 0.9;
  c.beginPath(); c.moveTo(PAD, floor); c.lineTo(w - PAD, floor); c.stroke();
  // Every second place leaves the line of the winner and stops where it was when he crossed it.
  d.gaps.forEach((g, i) => {
    const come = out(turn(p.grow, i, d.gaps.length, 0.7));
    const x = mix(placeOf(w, d, 0), placeOf(w, d, g.s), come);
    const col = tint(g.color, ink);
    const lit = p.at === i;
    const a = smooth(p.grow * 5) * (p.at >= 0 && !lit ? 0.22 : 1);
    const wash = c.createLinearGradient(0, top, 0, floor);
    wash.addColorStop(0, alpha(col, 0)); wash.addColorStop(0.5, alpha(col, 0.8)); wash.addColorStop(1, col);
    for (const [wide, k] of ink.paper ? [[2.4, 0.95]] : [[22, 0.05], [9, 0.12], [3, 0.9]]) { c.globalAlpha = k * a; c.strokeStyle = wash; c.lineWidth = wide * (lit ? 1.5 : 1); c.beginPath(); c.moveTo(x, top); c.lineTo(x, floor); c.stroke(); }
    if (!ink.paper) { const hot = c.createLinearGradient(0, top, 0, floor); hot.addColorStop(0.35, alpha("#ffffff", 0)); hot.addColorStop(1, "#ffffff"); c.globalAlpha = 0.9 * a; c.strokeStyle = hot; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x, top); c.lineTo(x, floor); c.stroke(); }
    halo(p, x, floor, 16, col, 0.5 * a);
  });
  // The line the winner crosses.
  const x = placeOf(w, d, 0);
  c.globalAlpha = 1; c.strokeStyle = ink.fg; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, floor + 6); c.stroke();
  plain(p);
}

function words(p: Pen, d: GapsData) {
  const step = stepOf(p.w, d);
  for (let s = 0; s <= d.most; s += step) clear(p, s ? `${s}` : "0 s", placeOf(p.w, d, s) - (s ? 0 : 3), p.h - FOOT + 18, 11, { align: s ? "center" : "left", color: p.ink.mute });
}

function hit(x: number, _y: number, w: number, _h: number, d: GapsData) {
  let [best, least] = [-1, 14];
  d.gaps.forEach((g, i) => { const off = Math.abs(placeOf(w, d, g.s) - x); if (off < least) [best, least] = [i, off]; });
  return best;
}

const art: Art<GapsData> = { paint, words, hit, takes: 2, bloom: 0.4 };

/** All races of a page on one scale: how far second place was behind at the line. */
export function GapsLight({ data, label }: { data: GapsData; label: string }) {
  return <Light data={data} art={art} label={label} className="gaps-art" says={(i) => data.gaps[i].says} href={(i) => `/races/${data.gaps[i].id}`} />;
}
