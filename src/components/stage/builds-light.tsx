"use client";

import type { ChangeKind, Release } from "@/lib/changelog";
import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, type Ink, type Pen } from "./light";

const color = (kind: ChangeKind, ink: Ink) => ({ added: ink.accent, changed: ink.paper ? "#3f55b8" : "#8aa2ff", fixed: ink.paper ? ink.fg : "#ffffff", removed: ink.paper ? "#b8391a" : "#ff6a3c" })[kind];

type Ray = { release: number; kind: ChangeKind; a: number; long: number };
const kept = new WeakMap<Release[], Ray[]>();
/** A ray for every change, release after release clockwise; as long as the release is large. */
function rays(d: Release[]): Ray[] {
  const had = kept.get(d);
  if (had) return had;
  const most = Math.max(...d.map((r) => r.changes.length));
  const gap = 2.2;
  const slots = d.reduce((n, r) => n + r.changes.length + gap, 0);
  let slot = gap / 2;
  const list = d.flatMap((r, release) => {
    const made = r.changes.map(({ kind }, i): Ray => ({ release, kind, a: -TAU / 4 + ((slot + i + 0.5) / slots) * TAU, long: 0.1 + 0.42 * Math.sqrt(r.changes.length / most) }));
    slot += r.changes.length + gap;
    return made;
  });
  kept.set(d, list);
  return list;
}

/** The words of the page stand inside the ring, so it takes the whole field. */
function eye(p: Pick<Pen, "w" | "h" | "narrow" | "look">) {
  const zoom = p.narrow ? p.w * 0.34 : Math.min(p.w * 0.28, p.h * 0.355);
  return eyeOf({ yaw: 0, pitch: p.narrow ? 1.35 : 0.82 + p.look[1] * 0.04, far: 4.6, zoom, x: p.w * 0.5 + p.look[0] * 8, y: p.h * (p.narrow ? 0.46 : 0.455) });
}

function paint(p: Pen, d: Release[]) {
  const { c, ink } = p;
  const see = eye(p);
  const list = rays(d);
  shine(p);
  const [cx, cy] = see(0, 0, 0);
  halo(p, cx, cy, p.w * 0.45, ink.accent, 0.1 * smooth(p.grow * 2));
  // A light goes round once in a while, from the first change to the newest.
  const lamp = p.grow < 1 ? p.grow : ((p.t / 16) % 1.4);
  list.forEach((r, i) => {
    const share = i / list.length;
    const come = out(clamp((p.grow * 1.25 - share) * 4));
    if (come <= 0) return;
    const quiet = p.at >= 0 ? (p.at === r.release ? 1.4 : 0.2) : 1;
    const near = Math.max(0, 1 - Math.abs(share - lamp) * 26);
    const col = color(r.kind, ink);
    const [x0, y0, k] = see(Math.cos(r.a), 0, Math.sin(r.a));
    const [x1, y1] = see(Math.cos(r.a) * (1 + r.long * come), 0.02, Math.sin(r.a) * (1 + r.long * come));
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, col); g.addColorStop(1, alpha(col, 0.06));
    c.strokeStyle = g; c.lineCap = "round";
    const heat = clamp((ink.paper ? 0.8 : mix(0.62, 0.95, share)) * quiet + near * 0.4);
    if (!ink.paper) { c.globalAlpha = 0.16 * heat; c.lineWidth = 6 * k; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    c.globalAlpha = heat; c.lineWidth = (p.narrow ? 1.1 : 1.8) * k * (1 + near * 0.8); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    halo(p, x0, y0, (5 + near * 16) * k, near > 0.3 && !ink.paper ? "#ffffff" : col, 0.75 * heat);
  });
  plain(p);
}

function hit(x: number, y: number, w: number, h: number, d: Release[]) {
  const see = eye({ w, h, narrow: w < 720, look: [0, 0] });
  let [best, far] = [-1, 26];
  for (const r of rays(d)) for (const s of [0, 0.33, 0.66, 1]) { const q = 1 + r.long * s; const [px, py] = see(Math.cos(r.a) * q, 0, Math.sin(r.a) * q); const gone = Math.hypot(px - x, py - y); if (gone < far) [best, far] = [r.release, gone]; }
  return best;
}
const art: Art<Release[]> = { paint, hit, alive: true, takes: 2.8, rest: 40, bloom: 0.5 };

/** Every change of the application as a ray, clockwise from the first build to the newest. */
export function BuildsLight({ data, label, chosen, pick }: { data: Release[]; label: string; chosen: number; pick: (i: number) => void }) {
  return <Light data={data} art={art} label={label} chosen={chosen} pick={pick} says={(i) => { const r = data[i]; return r ? `${r.build}, ${r.title}: ${r.changes.length} ${r.changes.length === 1 ? "change" : "changes"}` : ""; }} />;
}
