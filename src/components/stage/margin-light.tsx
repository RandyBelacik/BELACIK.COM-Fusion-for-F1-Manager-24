"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, out, plain, shine, smooth, TAU, tint, tube, turn, word, type Pen } from "./light";
import { clear } from "./words";

type Who = { code: string; name: string; color: string | null };
/** A session by what stood between first and second. */
export type Margin = { tag: string; race: string; href: string; first: Who; second: Who; ms: number };
export type MarginData = { list: Margin[]; /** The closest of them. */ least: number };

const TOP = 58;
function lay(w: number, h: number, d: MarginData) {
  const n = d.list.length;
  const most = Math.max(...d.list.map((m) => m.ms), 1);
  const [from, to] = [Math.max(26, w * 0.045), w - Math.max(26, w * 0.045)];
  return { step: (to - from) / Math.max(1, n - 1), x: (i: number) => (n < 2 ? w / 2 : from + ((to - from) * i) / (n - 1)), y: (ms: number) => TOP + 9 + (ms / most) * (h - TOP - 46) };
}

function paint(p: Pen, d: MarginData) {
  const { c, ink, w, h, grow } = p;
  const n = d.list.length;
  const { x, y, step } = lay(w, h, d);
  const chosen = p.at >= 0 ? p.at : d.least;
  const thick = clamp(step * 0.09, 1.1, 4.2);
  shine(p);
  d.list.forEach((m, i) => {
    const come = out(turn(grow, i, n, 0.5));
    if (come <= 0) return;
    const on = i === chosen;
    const heat = on ? 1 : p.at >= 0 ? 0.28 : 0.6;
    const [a, b] = [tint(m.first.color, ink), tint(m.second.color, ink)];
    const [px, py] = [x(i), TOP + (y(m.ms) - TOP) * come];
    const g = c.createLinearGradient(0, TOP, 0, Math.max(TOP + 1, py));
    g.addColorStop(0, a); g.addColorStop(1, b);
    // The light that falls from pole ends where the second lap ended.
    const spread = clamp(step * 0.42, 5, 34);
    const f = c.createLinearGradient(0, TOP, 0, Math.max(TOP + 1, py));
    f.addColorStop(0, alpha(a, 0.26 * heat)); f.addColorStop(1, alpha(b, 0.03));
    c.fillStyle = f; c.globalAlpha = 1; c.beginPath(); c.moveTo(px - 1, TOP); c.lineTo(px + 1, TOP); c.lineTo(px + spread, py); c.lineTo(px - spread, py); c.closePath(); c.fill();
    tube(p, () => { c.moveTo(px, TOP); c.lineTo(px, py); }, g, thick * (on ? 1.5 : 1), heat);
    tube(p, () => { c.moveTo(px - spread, py); c.lineTo(px + spread, py); }, b, thick, heat);
    halo(p, px, TOP, on ? 46 : 22, a, 0.8 * heat);
    if (on) halo(p, px, py, 60, b, 0.7);
    c.globalAlpha = heat; c.fillStyle = ink.paper ? a : "#ffffff"; c.beginPath(); c.arc(px, TOP, thick * 1.3, 0, TAU); c.fill();
  });
  // Pole is one wire through all sessions.
  const end = w * smooth(grow * 1.6);
  const hot = ink.paper ? ink.fg : "#ffe9f1";
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, alpha(hot, 0)); g.addColorStop(0.04, hot); g.addColorStop(0.96, hot); g.addColorStop(1, alpha(hot, 0));
  tube(p, () => { c.moveTo(0, TOP); c.lineTo(end, TOP); }, g, 2.4, 1, g);
  plain(p);
}

function words(p: Pen, d: MarginData) {
  const { ink } = p;
  const { x, y, step } = lay(p.w, p.h, d);
  const n = d.list.length;
  const chosen = p.at >= 0 ? p.at : d.least;
  const all = step >= 42;
  d.list.forEach((m, i) => {
    const on = i === chosen;
    if (!on && !all) return;
    const a = smooth(turn(p.grow, i, n, 0.5) * 2 - 1) * (p.at >= 0 && !on ? 0.45 : 1);
    const [px, py] = [clamp(x(i), 22, p.w - 22), y(m.ms)];
    word(p, m.first.code, px, TOP - 20, { face: "sans", weight: 850, size: on ? 17 : 13, align: "center", a, color: on ? ink.fg : ink.paper ? ink.fg : "#d5cbda" });
    word(p, m.tag, px, TOP - 40, { size: 11, align: "center", a, color: ink.mute });
    clear(p, (m.ms / 1000).toFixed(3), clamp(px, 28, p.w - 28), py + 17, on ? 14 : 12, { align: "center", a, color: on ? ink.fg : ink.mute, weight: on ? 700 : 500 });
  });
}

const hit = (px: number, _y: number, w: number, h: number, d: MarginData) => {
  const { x, step } = lay(w, h, d);
  let best = -1;
  let least = Math.max(14, step * 0.6);
  d.list.forEach((_, i) => { const far = Math.abs(x(i) - px); if (far < least) [least, best] = [far, i]; });
  return best;
};

const art: Art<MarginData> = { paint, words, hit, bloom: 0.36, takes: 1.8 };

/** Every session hanging from one wire: how far down the light falls is how long the second one needed more. */
export function MarginLight({ data, label }: { data: MarginData; label: string }) {
  return (
    <Light
      data={data} art={art} label={label} className="stage-art margin-art" href={(i) => data.list[i]?.href ?? null}
      says={(i) => { const m = data.list[i]; return m ? `${m.race}: ${m.first.name} ${(m.ms / 1000).toFixed(3)} s ahead of ${m.second.name}` : ""; }}
    />
  );
}
