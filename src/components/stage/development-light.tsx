"use client";

import type { CarArea } from "@/components/car/car-drawing";
import { carPick, carShot, inScene, NO_PICTURE, type CarItem } from "@/components/car/car-gl";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, out, plain, shine, smooth, turn, word, type Eye, type Pen } from "./light";
import { hush } from "./ops";

/** A part, when each of its designs of this season was finished (0 the first day a design was finished, 1 the newest), and how much of the work on each one in progress is done (null: not stored). */
export type Sheets = { area: CarArea; name: string; done: number[]; open: (number | null)[]; href: string };
export type DevelopmentLightData = { color: string | null; on: CarArea | null; parts: Sheets[] };

/** The age of a design as heat: violet for the first of the season, gold for the newest. */
const HEAT = [[104, 78, 232], [214, 52, 176], [255, 106, 92], [255, 206, 104]] as const;
const PRESS = [[82, 60, 178], [168, 32, 110], [186, 66, 30], [150, 106, 0]] as const;
function heat(at: number, paper: boolean): string {
  const steps = paper ? PRESS : HEAT;
  const t = clamp(at) * (steps.length - 1);
  const i = Math.min(steps.length - 2, Math.floor(t));
  return `#${[0, 1, 2].map((k) => Math.round(mix(steps[i][k], steps[i + 1][k], t - i)).toString(16).padStart(2, "0")).join("")}`;
}

type V = [number, number, number];
type Tip = { at: V; side: -1 | 0 | 1 };
/** Where a part goes when the car comes apart, and the way its sheets are stacked; `apart` is for parts on both sides of the car. `tag` is where its name stands: a place on the part and the side of it. */
type Way = { move: V; way: V; apart?: number; wide?: number; step?: number; gain?: number; tag?: { at: V; side: -1 | 0 | 1 } };
const WAYS: Partial<Record<CarArea, Way>> = {
  front_wing: { move: [-0.7, 0.02, 0], way: [-1, 0.06, 0], tag: { at: [20, 0, 90], side: 0 } },
  rear_wing: { move: [0.3, 0.05, 0], way: [0.3, 1, 0], step: 1.3, tag: { at: [1120, 0, 235], side: 0 } },
  body: { move: [0, 0.5, 0], way: [0, 1, 0], tag: { at: [10, 0, 50], side: -1 } },
  cockpit: { move: [0, 0.5, 0], way: [0, 1, 0] },
  floor: { move: [0, -0.38, 0], way: [0, -1, 0], gain: 0.6, tag: { at: [1016, 105, 30], side: 1 } },
  side_pods: { move: [0, 0.1, 0], way: [0, 0, 0], apart: 0.42, wide: 1, tag: { at: [470, 150, 20], side: -1 } },
  suspension: { move: [0, 0, 0], way: [0, 0, 0], apart: 0.16, wide: 1, tag: { at: [1010, 100, 70], side: 1 } },
};
const STILL = { move: [0, 0, 0] as V, way: [0, 0, 0] as V, apart: 0, wide: 0, step: 1, gain: 1, tag: undefined as Way["tag"] };

const viewOf = (p: Pen): Eye => ({
  yaw: -0.68 + p.look[0] * 0.18 + Math.sin(p.t * 0.13) * 0.05, pitch: 0.24 + p.look[1] * 0.07, far: 7.5,
  zoom: p.narrow ? p.w * 0.145 : Math.min(p.w * 0.103, p.h * 0.188), x: p.w * (p.narrow ? 0.47 : 0.605), y: p.h * (p.narrow ? 0.6 : 0.5),
});

const last = new WeakMap<DevelopmentLightData, { eye: Eye; items: CarItem[] }>();

/** The car taken apart: every part as a body, and behind it a sheet of light for each design. */
function scene(p: Pen, d: DevelopmentLightData): { items: CarItem[]; tips: Map<CarArea, Tip> } {
  const { ink } = p;
  const open = out(clamp(p.grow * 1.9 - 0.25));
  const chosen = p.at >= 0 ? d.parts[p.at]?.area : d.on;
  const items: CarItem[] = [];
  const tips = new Map<CarArea, Tip>();
  for (const id of ["floor", "suspension", "gearbox", "ers", "engine", "front_wing", "body", "side_pods", "cockpit", "rear_wing"] as const) {
    const w = { ...STILL, ...WAYS[id] };
    const n = d.parts.findIndex((x) => x.area === id);
    const part = d.parts[n];
    const hot = chosen != null && (id === chosen || (id === "cockpit" && chosen === "body"));
    const far = chosen != null && !hot;
    const float = Math.sin(p.t * 0.6 + w.move[0] * 2 + w.move[1] * 3) * 0.015 * open;
    const at = (k: number): V => [(w.move[0] + w.way[0] * k) * open, (w.move[1] + w.way[1] * k) * open + float, (w.move[2] + w.way[2] * k) * open];
    const side = (k: number) => (w.apart ?? 0) * open + (w.wide ? k * open : 0);
    // The part itself has the colour of its newest design; what was not developed stays dark.
    const worked = id === "cockpit" ? undefined : part?.done.at(-1);
    items.push({ area: id, color: worked == null ? (ink.paper ? "#8d8290" : "#4a4354") : heat(worked, ink.paper), tinted: true, move: at(0), apart: side(0), gain: smooth(p.grow * 3) * (far ? 0.3 : 1) * (worked == null ? 0.6 : 0.85), glow: hot && id !== "cockpit" ? (d.on === id ? 0.85 : 0.6) : 0 });
    if (!part) continue;
    const all = part.done.length + part.open.length;
    const step = Math.min(0.24, 0.8 / Math.max(1, all)) * w.step;
    for (let i = 0; i < all; i++) {
      const come = smooth(turn(p.grow, i + 3, all + 3, 0.3));
      const k = step * (i + 1) * come;
      const share = i < part.done.length ? 1 : part.open[i - part.done.length];
      // Work in progress without a stored share has no length to draw.
      if (share == null || come <= 0) continue;
      items.push({ area: id, color: i < part.done.length ? heat(part.done[i], ink.paper) : ink.paper ? ink.fg : "#ffffff", tinted: true, move: at(k), apart: side(k), shell: true, upto: share, gain: w.gain * Math.min(1, 4 / all) ** 0.7 * come * mix(1, 0.6, i / Math.max(1, all - 1)) * (far ? 0.25 : hot ? 1.5 : 1) });
    }
    if (!w.tag) continue;
    // Beside the middle of its stack, or behind the last sheet where the sheets go to the front or the back.
    const reach = step * (w.tag.side ? all / 2 : all);
    const [base, move] = [inScene(...w.tag.at), at(reach)];
    tips.set(id, { at: [base[0] + move[0], base[1] + move[1], base[2] + move[2] + side(reach)], side: w.tag.side });
  }
  return { items, tips };
}

function paint(p: Pen, d: DevelopmentLightData) {
  const { c, ink } = p;
  const eye = viewOf(p);
  const { items } = scene(p, d);
  const el = carShot({ w: p.w, h: p.h, scale: c.canvas.width / p.w, eye, paper: ink.paper, bg: ink.bg, fg: ink.fg, items });
  if (!el) return;
  last.set(d, { eye, items });
  c.drawImage(el, 0, 0, p.w, p.h);
  if (ink.paper) return;
  shine(p);
  const see = eyeOf(eye);
  const [x, y] = see(0, 0.1, 0);
  halo(p, x, y, eye.zoom * 4.4, "#7a4fd0", 0.07 * smooth(p.grow * 2));
  plain(p);
}

function words(p: Pen, d: DevelopmentLightData) {
  const { ink } = p;
  const see = eyeOf(viewOf(p));
  if (!last.has(d)) return word(p, NO_PICTURE, p.w - 24, 84, { size: 12, color: ink.mute, align: "right" });
  const a = smooth(p.grow * 4 - 3);
  if (a <= 0) return;
  const { tips } = scene(p, d);
  for (const [i, part] of d.parts.entries()) {
    const tip = tips.get(part.area);
    const all = part.done.length + part.open.length;
    if (!tip || (!all && p.at !== i) || (p.narrow && p.at !== i && part.area !== d.on)) continue;
    const [x, y0] = see(...tip.at);
    const says = `${part.done.length} finished${part.open.length ? `, ${part.open.length} open` : ""}`;
    const wide = Math.max(part.name.length * 9, says.length * 6.7);
    const at = clamp(x + tip.side * (wide / 2 + 14), wide / 2 + 10, p.w - wide / 2 - 10);
    const y = clamp(y0, 62, p.h * 0.8);
    const dim = p.at >= 0 && p.at !== i ? 0.35 : 1;
    hush(p, at, y, wide + 34, 46, a * dim);
    word(p, part.name, at, y - 7, { face: "sans", weight: 800, size: 13, align: "center", a: a * dim });
    word(p, says, at, y + 9, { size: 11, color: ink.mute, align: "center", a: a * dim });
  }
}

function hit(x: number, y: number, _w: number, _h: number, d: DevelopmentLightData): number {
  const shown = last.get(d);
  if (!shown) return -1;
  const area = carPick(shown.eye, shown.items, x, y);
  return area ? d.parts.findIndex((q) => q.area === (area === "cockpit" ? "body" : area)) : -1;
}

const art: Art<DevelopmentLightData> = { paint, words, hit, alive: true, takes: 3.4, rest: 0, bloom: 0.55 };

const percent = (x: number | null) => (x == null ? "share not stored" : `${Math.round(x * 100)}% of the work done`);
/** The car of a constructor apart in space, a sheet of light for every design of the season. */
export function DevelopmentLight({ data, label }: { data: DevelopmentLightData; label: string }) {
  const says = (i: number) => { const x = data.parts[i]; return `${x.name}: ${x.done.length} ${x.done.length === 1 ? "design" : "designs"} finished this season${x.open.length ? `, ${x.open.length} in progress (${x.open.map(percent).join(", ")})` : ""}`; };
  return <Light data={data} art={art} label={label} says={says} href={(i) => data.parts[i].href} />;
}
