"use client";

import type { MouseEvent } from "react";
import { INTERNAL, type CarArea, type CarView } from "@/components/car/car-drawing";
import { carPick, carShot, inScene, NO_PICTURE, type CarItem } from "@/components/car/car-gl";
import { AREAS } from "@/components/car/car-solid";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, plain, shine, smooth, tint, turn, word, type Eye, type Pen } from "./light";
import { hush } from "./ops";

/** One part or area: its name, what is said of it, and the colour of its value when the car shows one. */
export type CarTag = { area: CarArea; name: string; value: string; color?: string };
export type CarLightData = { color: string | null; view: CarView; on: CarArea | null; /** The colours stand for a value. */ tinted: boolean; tags: CarTag[] };

type V = [number, number, number];
/** Where the parts go when the car is taken apart. The floor stays on the ground. */
const LIFT = 0.3;
const APART: Partial<Record<CarArea, { move: V; apart?: number }>> = {
  front_wing: { move: [-0.55, LIFT, 0] }, rear_wing: { move: [0.55, LIFT + 0.12, 0] }, body: { move: [0, 1, 0] }, cockpit: { move: [0, 1, 0] },
  side_pods: { move: [0, LIFT, 0], apart: 0.42 }, tyres: { move: [0, 0, 0], apart: 0.5 }, suspension: { move: [0, LIFT, 0], apart: 0.1 },
  engine: { move: [0, LIFT, 0] }, ers: { move: [0, LIFT, 0] }, gearbox: { move: [0, LIFT, 0] }, floor: { move: [0, 0, 0] },
};
/** From where a part is seen best: turned by, looked down on by. */
const SIGHT: Partial<Record<CarArea, [number, number]>> = { front_wing: [0.82, 0.2], suspension: [0.66, 0.2], cockpit: [0.62, 0.3], body: [0.42, 0.22], side_pods: [0.34, 0.16], floor: [0.24, 0.1], rear_wing: [-0.72, 0.2], engine: [0.3, 0.34], ers: [0.32, 0.34], gearbox: [-0.5, 0.34], tyres: [0.3, 0.12] };
/** The point a name leads to, and whether the name stands over it or under it. */
const POINT: Record<CarArea, [at: V, over: boolean]> = {
  front_wing: [[92, -140, 40], true], suspension: [[252, 92, 98], true], body: [[330, 0, 120], true], side_pods: [[600, 149, 74], false], floor: [[720, 160, 20], false], rear_wing: [[1096, 0, 188], true],
  engine: [[650, 0, 104], true], ers: [[540, 0, 60], true], gearbox: [[860, 0, 82], true], tyres: [[220, 200, 20], false], cockpit: [[456, 0, 163], true],
};

type State = { move: V; apart: number; glow: number; gain: number; xray: number; rgb: V };
type Scene = { t: number; yaw: number; pitch: number; parts: Map<CarArea, State>; eye: Eye; items: CarItem[] };
/** How every canvas stands now, so that a change moves there instead of jumping. */
const scenes = new WeakMap<HTMLCanvasElement, Scene>();
const shown = new WeakMap<CarLightData, Scene>();
const rgbOf = (hex: string): V => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as V;
const hexOf = (c: V) => `#${c.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, "0")).join("")}`;

function advance(p: Pen, d: CarLightData): Scene {
  const old = scenes.get(p.c.canvas);
  // Nothing moves: every change is there at once.
  const calm = p.t === 0 && p.grow === 1;
  const k = calm || !old ? 1 : 1 - Math.exp(-clamp(p.t - old.t, 0, 0.1) * 5);
  const to = (a: number | undefined, b: number, first = b) => mix(old && !calm ? (a ?? first) : calm ? b : first, b, k);
  const [yaw, pitch] = (d.on && SIGHT[d.on]) || [0.56, 0.19];
  const open = d.view === "exploded" ? 1 : 0;
  const see = d.view !== "bodywork" || (d.on != null && INTERNAL.includes(d.on));
  const base = rgbOf(tint(d.color, p.ink));
  const parts = new Map<CarArea, State>();
  for (const area of AREAS) {
    const was = old?.parts.get(area);
    const w = APART[area];
    const tag = d.tags.find((x) => x.area === area);
    const inside = INTERNAL.includes(area);
    const cover = area === "body" || area === "side_pods" || area === "cockpit";
    const lit = d.tinted && !tag?.color ? 0.3 : 1;
    const color = d.tinted && tag?.color ? rgbOf(tag.color) : base;
    const hot = d.on === area ? 1 : p.at >= 0 && d.tags[p.at]?.area === area ? 0.3 : 0;
    parts.set(area, {
      move: [0, 1, 2].map((i) => to(was?.move[i], (w?.move[i] ?? 0) * open)) as V,
      apart: to(was?.apart, (w?.apart ?? 0) * open),
      glow: to(was?.glow, d.tinted ? hot * 0.55 : hot),
      gain: to(was?.gain, inside && !see ? 0 : lit),
      xray: to(was?.xray, cover && (open ? area === "body" && d.on !== "body" && inside : see) && d.on !== area ? 1 : 0),
      rgb: [0, 1, 2].map((i) => to(was?.rgb[i], color[i])) as V,
    });
  }
  const next: Scene = { t: p.t, yaw: to(old?.yaw, yaw, yaw + 0.5), pitch: to(old?.pitch, pitch), parts, eye: null!, items: [] };
  const size = p.narrow ? p.w * 0.158 : Math.min(p.w * 0.132, p.h * 0.285);
  next.eye = {
    yaw: next.yaw + p.look[0] * 0.14 + Math.sin(p.t * 0.12) * 0.045, pitch: Math.max(0.05, next.pitch + p.look[1] * 0.05), far: 6.4,
    zoom: size * mix(1, 0.86, parts.get("body")!.move[1]), x: p.w * (p.narrow ? 0.5 : 0.65 + Math.min(0, next.yaw) * 0.13), y: p.h * (p.narrow ? 0.74 : 0.5 + 0.05 * parts.get("body")!.move[1]),
  };
  for (const [area, s] of parts) {
    // The lamps go on from the nose to the tail.
    const come = calm ? 1 : smooth(turn(p.grow, AREAS.indexOf(area), AREAS.length, 0.6));
    const item: CarItem = { area, move: s.move, apart: s.apart, color: hexOf(s.rgb), glow: s.glow, tinted: d.tinted && !!d.tags.find((x) => x.area === area)?.color };
    if (s.gain < 0.01) continue;
    if (s.xray < 0.5) next.items.push({ ...item, gain: s.gain * come * (1 - 1.6 * s.xray) });
    else next.items.push({ ...item, shell: true, gain: s.gain * come * (2 * s.xray - 1) });
  }
  scenes.set(p.c.canvas, next);
  return next;
}

function paint(p: Pen, d: CarLightData) {
  const { c, ink } = p;
  const now = advance(p, d);
  const { eye, items } = now;
  const el = carShot({ w: p.w, h: p.h, scale: c.canvas.width / p.w, eye, paper: ink.paper, bg: ink.bg, fg: ink.fg, items, floor: true });
  if (!el) return;
  shown.set(d, now);
  c.drawImage(el, 0, 0, p.w, p.h);
  if (ink.paper) return;
  // The air of the studio behind the car.
  shine(p);
  const [x, y] = eyeOf(eye)(0, 0.5, -0.8);
  halo(p, x, y, eye.zoom * 5, tint(d.color, ink), 0.034 * smooth(p.grow * 1.6));
  plain(p);
}

function words(p: Pen, d: CarLightData) {
  const { c, ink } = p;
  const now = shown.get(d);
  if (!now) return word(p, NO_PICTURE, p.w - 24, 84, { size: 12, color: ink.mute, align: "right" });
  // On a phone the picture is too small for names: the row under it says the same.
  if (p.narrow) return;
  const see = eyeOf(now.eye);
  const a = smooth(p.grow * 3 - 2);
  // A value on every part is named on every part; otherwise only what is chosen or pointed at.
  const some = d.tags.map((t, i) => ({ t, i })).filter(({ t, i }) => t.area === d.on || i === p.at || (d.tinted && t.color && now.parts.get(t.area)!.gain > 0.3));
  const spots = some.map(({ t }) => {
    const [at, over] = POINT[t.area];
    const s = now.parts.get(t.area)!;
    const [x, y, z] = inScene(...at);
    return { t, over, p: see(x + s.move[0], y + s.move[1], z + s.move[2] + Math.sign(at[1]) * s.apart) };
  }).sort((m, n) => m.p[0] - n.p[0]);
  const taken: [number, number, number][] = [];
  const say: (() => void)[] = [];
  for (const { t, over, p: [x, y] } of spots) {
    const wide = Math.max(t.name.length * 8.8, t.value.length * 6.7) / 2;
    const at = clamp(x, wide + 10, p.w - wide - 12);
    const step = over ? -4 : 4;
    let low = y + (over ? -54 : 66);
    while (taken.some(([tx, ty, tw]) => Math.abs(tx - at) < tw + wide + 12 && Math.abs(ty - low) < 38) && low > 60 && low < p.h - 40) low += step;
    low = clamp(low, 64, p.h - 30);
    taken.push([at, low, wide]);
    const on = t.area === d.on;
    c.globalAlpha = a * (on ? 0.9 : 0.5);
    c.strokeStyle = c.fillStyle = ink.fg;
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, y); c.lineTo(at, low + (over ? 20 : -18)); c.stroke();
    c.beginPath(); c.arc(x, y, on ? 3 : 2, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
    hush(p, at, low, wide * 2 + 48, 56, a * 1.5);
    say.push(() => {
      word(p, t.name, at, low - 7, { face: "sans", weight: 800, size: 13, align: "center", a });
      word(p, t.value, at, low + 9, { size: 11, align: "center", a });
    });
  }
  // The words come last, so that the dark place of one never lies on another.
  for (const f of say) f();
}

/** The part at a place of the picture, or -1. What is only a sheet of light can be looked through. */
function hit(x: number, y: number, _w: number, _h: number, d: CarLightData): number {
  const now = shown.get(d);
  const area = now && carPick(now.eye, now.items.filter((i) => !i.shell), x, y, 7);
  return area ? d.tags.findIndex((t) => t.area === area) : -1;
}

const art: Art<CarLightData> = { paint, words, hit, alive: true, takes: 2.6, rest: 0, bloom: 0.5 };

/** The car in a dark studio. Pressing a part chooses it, as the buttons under the picture do. */
export function CarLight({ data, label, onPick }: { data: CarLightData; label: string; onPick: (area: CarArea) => void }) {
  const press = (e: MouseEvent) => {
    // The choice changes this page and opens no other one, so the press ends here.
    e.stopPropagation();
    const b = (e.target as Element).getBoundingClientRect();
    const i = hit(e.clientX - b.left, e.clientY - b.top, b.width, b.height, data);
    if (i >= 0) onPick(data.tags[i].area);
  };
  return (
    <div className="contents" onClickCapture={press}>
      <Light data={data} art={art} label={label} says={(i) => `${data.tags[i].name}: ${data.tags[i].value}`} href={() => "#"} />
    </div>
  );
}
