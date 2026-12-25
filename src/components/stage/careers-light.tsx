"use client";

import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, tint, word, type Pen } from "./light";
import { clear } from "./words";

/** A career as a ring: a loop for every race, season after season. */
export type CareerRing = { name: string; demo: boolean; seasons: { year: number; done: number; total: number; /** The colour of whoever won each race that was run, in the order of the rounds. */ won: (string | null)[] }[] };

/** Loops left out between two seasons. */
const GAP = 1.6;
function rings(p: Pick<Pen, "w" | "h" | "narrow" | "look" | "t">, d: CareerRing[]) {
  const n = d.length;
  const [x0, x1] = p.narrow ? [p.w * 0.04, p.w * 0.96] : [p.w * 0.46, p.w * 0.97];
  const cell = (x1 - x0) / n;
  return d.map((r, i) => {
    const zoom = Math.min(cell * 0.33, p.h * (p.narrow ? 0.34 : 0.31));
    const see = eyeOf({ yaw: p.look[0] * 0.1 + Math.sin(p.t * 0.09 + i) * 0.12, pitch: 0.62 + p.look[1] * 0.05, far: 4.4, zoom, x: x0 + cell * (i + 0.5), y: p.h * (p.narrow ? 0.45 : 0.42) });
    const slots = r.seasons.reduce((s, y) => s + Math.max(y.total, 1) + GAP, 0);
    // The first race stands at the back; the years run clockwise.
    const angle = (slot: number) => -TAU / 4 + (slot / slots) * TAU;
    return { see, zoom, angle };
  });
}

function paint(p: Pen, d: CareerRing[]) {
  const { c, ink } = p;
  const all = rings(p, d);
  shine(p);
  d.forEach((r, i) => {
    const { see, zoom, angle } = all[i];
    const [cx, cy] = see(0, 0, 0);
    const quiet = p.at >= 0 && p.at !== i ? 0.35 : 1;
    const col = r.demo ? (ink.paper ? "#6d6470" : "#b9aec6") : ink.accent;
    halo(p, cx, cy, zoom * 1.9, col, 0.08 * smooth(p.grow * 2) * quiet);
    const total = r.seasons.reduce((s, y) => s + y.total, 0);
    let [slot, k] = [GAP / 2, 0];
    for (const y of r.seasons) {
      for (let j = 0; j < Math.max(y.total, 1); j++, slot++, k++) {
        const a = angle(slot + 0.5);
        const come = out(clamp(p.grow * 2 - k / Math.max(1, total)));
        if (come <= 0 || (!y.total && !y.done)) continue;
        const run = j < y.done;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const near = clamp((sa + 1) / 2);
        c.beginPath();
        for (let s = 0; s <= 28; s++) {
          const b = (s / 28) * TAU;
          const m = 1 + Math.cos(b) * 0.36 * come;
          const [x, z] = see(ca * m, Math.sin(b) * 0.36 * come, sa * m);
          if (s) c.lineTo(x, z); else c.moveTo(x, z);
        }
        const tone = run && y.won[j] ? tint(y.won[j], ink) : col;
        c.strokeStyle = run ? tone : ink.paper ? ink.mute : "#8d80a6";
        if (run && !ink.paper) { c.globalAlpha = 0.16 * quiet * mix(0.5, 1, near); c.lineWidth = 5; c.stroke(); }
        c.globalAlpha = (run ? mix(0.42, 1, near) : 0.26) * quiet; c.lineWidth = run ? mix(0.9, 1.7, near) : 0.7; c.stroke();
        if (run && !ink.paper) { c.strokeStyle = "#ffffff"; c.globalAlpha = 0.5 * quiet * near; c.lineWidth = 0.6; c.stroke(); }
      }
      slot += GAP;
    }
  });
  plain(p);
}

function words(p: Pen, d: CareerRing[]) {
  const a = smooth(p.grow * 3 - 2);
  if (a <= 0) return;
  const all = rings(p, d);
  d.forEach((r, i) => {
    const { see, zoom, angle } = all[i];
    const dim = p.at >= 0 && p.at !== i ? 0.4 : 1;
    let slot = GAP / 2;
    // The years stand outside of the ring at the middle of their season.
    if (zoom > 90) for (const y of r.seasons) {
      const at = angle(slot + Math.max(y.total, 1) / 2);
      const [x, py] = see(Math.cos(at) * 1.62, -0.05, Math.sin(at) * 1.62);
      clear(p, String(y.year), x, py, clamp(zoom / 11, 12, 22), { face: "sans", weight: 850, align: "center", a: a * dim });
      slot += Math.max(y.total, 1) + GAP;
    }
    if (d.length < 2) return;
    const [x, y] = see(0, 0, 0);
    const size = clamp(zoom / 9, 11, 17);
    const most = Math.floor((p.narrow ? p.w * 0.92 : p.w * 0.51) / d.length / (size * 0.66));
    word(p, r.name.length > most ? `${r.name.slice(0, most - 1)}…` : r.name, x, y + zoom * 1.62, { face: "sans", weight: 800, size, align: "center", a: a * dim });
  });
}

const hit = (x: number, y: number, w: number, h: number, d: CareerRing[]) => rings({ w, h, narrow: w < 720, look: [0, 0], t: 0 }, d).findIndex(({ see, zoom }) => { const [cx, cy] = see(0, 0, 0); return Math.hypot(x - cx, (y - cy) * 1.4) < zoom * 1.5; });
const art: Art<CareerRing[]> = { paint, words, hit, alive: true, takes: 2, rest: 4, bloom: 0.4 };

/** The careers of a workspace, each as a ring with a loop for every race of its seasons. */
export function CareersLight({ data, label }: { data: CareerRing[]; label: string }) {
  return <Light data={data} art={art} label={label} says={(i) => { const r = data[i]; return r ? `${r.name}: ${r.seasons.map((y) => `${y.year}, ${y.done} of ${y.total} races`).join("; ")}` : ""; }} />;
}
