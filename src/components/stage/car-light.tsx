"use client";

import type { MouseEvent, PointerEvent } from "react";
import { INTERNAL, type CarArea, type CarView } from "@/components/car/car-drawing";
import { carSoon } from "@/components/car/car-soon";
import { cannot, carPick, carShot, inScene, NO_PICTURE, type CarItem } from "@/components/car/car-gl";
import { AREAS } from "@/components/car/car-solid";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, plain, shine, smooth, tint, turn, word, type Eye, type Pen } from "./light";
import { hush } from "./ops";

/** A value of a part as a band across it: which one, its colour and how brightly it burns, 0 to 1. */
export type CarBand = { stat: string; color: string; heat: number };
/** One part or area: its name, what is said of it, and the colour of its value, or one for each of its values, when the car shows them. */
export type CarTag = { area: CarArea; name: string; value: string; color?: string; bands?: CarBand[] };
export type CarLightData = {
  color: string | null; view: CarView; on: CarArea | null; tags: CarTag[];
  /** The colours stand for one value of each part, or for all of them; false is the livery. */
  tinted: false | "value" | "ranks";
  /** What is pointed at on the page: a part, one kind of value, or one value of a part. */
  near?: { area?: CarArea; stat?: string } | null;
  /** The car stands in the middle of the room with its words under it, instead of beside them. */
  middle?: boolean;
};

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

type State = { move: V; apart: number; glow: number; gain: number; xray: number; rgb: V; bands: { rgb: V; heat: number }[] };
type Scene = { t: number; yaw: number; pitch: number; parts: Map<CarArea, State>; eye: Eye; /** The eye without the slow turn: names keep their places by it. */ still: Eye; items: CarItem[] };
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
  const see = d.view !== "bodywork" || [d.on, d.near?.area].some((x) => x != null && INTERNAL.includes(x));
  const base = rgbOf(tint(d.color, p.ink));
  const parts = new Map<CarArea, State>();
  for (const area of AREAS) {
    const was = old?.parts.get(area);
    const w = APART[area];
    const tag = d.tags.find((x) => x.area === area);
    const inside = INTERNAL.includes(area);
    const cover = area === "body" || area === "side_pods" || area === "cockpit";
    const has = !d.tinted || !!(d.tinted === "ranks" ? tag?.bands?.length : tag?.color);
    const color = d.tinted === "value" && tag?.color ? rgbOf(tag.color) : base;
    const at = p.at >= 0 ? d.tags[p.at]?.area : d.near?.area;
    const stat = p.at >= 0 ? undefined : d.near?.stat;
    // What is pointed at stands at full power and the rest steps back; without it, what is chosen does.
    const mine = at || stat ? (!at || at === area) && (!stat || !!tag?.bands?.some((b) => b.stat === stat)) : !d.on || d.on === area;
    const lit = mine ? (has ? 1 : 0.42) : d.tinted ? 0.26 : 0.5;
    const hot = !d.tinted && (d.on === area || at === area) ? (d.on === area ? 1 : 0.4) : 0;
    const bands = d.tinted === "ranks" && tag?.bands ? tag.bands.map((b, i) => {
      const old = was?.bands.length === tag.bands!.length ? was.bands[i] : undefined;
      const want = stat && b.stat !== stat ? 0.05 : b.heat;
      const rgb = rgbOf(b.color);
      return { rgb: [0, 1, 2].map((j) => to(old?.rgb[j], rgb[j])) as V, heat: to(old?.heat, want) };
    }) : [];
    parts.set(area, {
      move: [0, 1, 2].map((i) => to(was?.move[i], (w?.move[i] ?? 0) * open)) as V,
      apart: to(was?.apart, (w?.apart ?? 0) * open),
      glow: to(was?.glow, hot),
      bands,
      gain: to(was?.gain, inside && !see ? 0 : lit),
      xray: to(was?.xray, cover && (open ? area === "body" && d.on !== "body" && inside : see) && d.on !== area ? 1 : 0),
      rgb: [0, 1, 2].map((i) => to(was?.rgb[i], color[i])) as V,
    });
  }
  const next: Scene = { t: p.t, yaw: to(old?.yaw, yaw, yaw + 0.5), pitch: to(old?.pitch, pitch), parts, eye: null!, still: null!, items: [] };
  const up = parts.get("body")!.move[1];
  const size = p.narrow ? p.w * 0.148 : d.middle ? Math.min(p.w * 0.147, p.h * 0.335) : Math.min(p.w * 0.132, p.h * 0.285);
  next.still = {
    yaw: next.yaw, pitch: next.pitch, far: 6.4, zoom: size * mix(1, d.middle ? 0.8 : 0.86, up),
    x: p.w * (p.narrow ? 0.525 : d.middle ? 0.515 + Math.min(0, next.yaw) * 0.09 : 0.65 + Math.min(0, next.yaw) * 0.13), y: p.h * (p.narrow ? 0.6 : d.middle ? 0.475 + 0.075 * up : 0.5 + 0.05 * up),
  };
  // It turns slowly to and fro, never so far that a part it shows is hidden.
  next.eye = { ...next.still, yaw: next.yaw + p.look[0] * 0.14 + Math.sin(p.t * 0.17) * (d.on || !d.middle ? 0.1 : 0.26), pitch: Math.max(0.05, next.pitch + p.look[1] * 0.05) };
  for (const [area, s] of parts) {
    // The lamps go on from the nose to the tail.
    const come = calm ? 1 : smooth(turn(p.grow, AREAS.indexOf(area), AREAS.length, 0.6));
    const item: CarItem = { area, move: s.move, apart: s.apart, color: hexOf(s.rgb), glow: s.glow, tinted: d.tinted === "value" && !!d.tags.find((x) => x.area === area)?.color, bands: s.bands.length ? s.bands.map((b) => ({ color: hexOf(b.rgb), heat: b.heat })) : undefined };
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
  const el = carShot({ w: p.w, h: p.h, scale: c.canvas.width / p.w, eye, paper: ink.paper, bg: ink.bg, fg: ink.fg, items, floor: true }, p.grow < 1);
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

/** What stands in the way of the words of the page: the lowest band of the picture belongs to them. */
const floorOf = (p: Pen, d: CarLightData) => (d.middle ? p.h * 0.74 : p.h - 30);

function words(p: Pen, d: CarLightData) {
  const { c, ink } = p;
  const now = shown.get(d);
  if (!now) return cannot() && word(p, NO_PICTURE, p.w - 24, 84, { size: 12, color: ink.mute, align: "right" });
  // On a phone the picture is too small for names: the parts under it say the same.
  if (p.narrow) return;
  const [see, calm] = [eyeOf(now.eye), eyeOf(now.still)];
  const a = smooth(p.grow * 3 - 2);
  const at = p.at >= 0 ? d.tags[p.at]?.area : d.near?.area;
  const seen = (t: CarTag) => now.parts.get(t.area)!.gain > 0.05 && (!d.tinted ? t.area === d.on || t.area === at : !!(t.bands?.length || t.color) || t.area === at || t.area === d.on);
  const spots = d.tags.filter(seen).map((t) => {
    const [point, over] = POINT[t.area];
    const s = now.parts.get(t.area)!;
    const [x, y, z] = inScene(...point);
    const place: V = [x + s.move[0], y + s.move[1], z + s.move[2] + Math.sign(point[1]) * s.apart];
    return { t, over, p: see(...place), q: calm(...place) };
  }).sort((m, n) => m.q[0] - n.q[0]);
  const taken: [number, number, number][] = [];
  const say: (() => void)[] = [];
  for (const { t, over, p: [x, y], q } of spots) {
    const wide = Math.max(t.name.length * 9.4, t.value.length * 6.7) / 2;
    const mid = clamp(q[0], wide + 14, p.w - wide - 16);
    const step = over ? -4 : 4;
    let low = q[1] + (over ? -58 : 60);
    while (taken.some(([tx, ty, tw]) => Math.abs(tx - mid) < tw + wide + 16 && Math.abs(ty - low) < 40) && low > 66 && low < floorOf(p, d)) low += step;
    low = clamp(low, 66, floorOf(p, d));
    // A name that finds no room is left out: pointing at the part still says it.
    if (taken.some(([tx, ty, tw]) => Math.abs(tx - mid) < tw + wide + 16 && Math.abs(ty - low) < 40)) continue;
    taken.push([mid, low, wide]);
    const on = at ? t.area === at : !d.on || t.area === d.on;
    const k = a * (on ? 1 : 0.4);
    c.globalAlpha = k * 0.55;
    c.strokeStyle = c.fillStyle = ink.fg;
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, y); c.lineTo(mid, low + (over ? 21 : -19)); c.stroke();
    c.globalAlpha = k;
    c.beginPath(); c.arc(x, y, 2.2, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
    hush(p, mid, low, wide * 2 + 48, 56, k * 1.4);
    say.push(() => {
      word(p, t.name, mid, low - 8, { face: "sans", weight: 800, size: 14, align: "center", a: k });
      word(p, t.value, mid, low + 9, { size: 11, align: "center", a: k });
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

const art: Art<CarLightData> = { paint, words, hit, before: carSoon, alive: true, takes: 2.6, rest: 0, bloom: 0.5 };

/** The car in a dark studio. Pressing a part chooses it, pointing at one tells the page. */
export function CarLight({ data, label, onPick, onPoint }: { data: CarLightData; label: string; onPick: (area: CarArea) => void; onPoint?: (area: CarArea | null) => void }) {
  const under = (e: MouseEvent | PointerEvent): CarArea | null => {
    const b = (e.target as Element).getBoundingClientRect();
    const i = hit(e.clientX - b.left, e.clientY - b.top, b.width, b.height, data);
    return i >= 0 ? data.tags[i].area : null;
  };
  const press = (e: MouseEvent) => {
    // The choice changes this page and opens no other one, so the press ends here.
    e.stopPropagation();
    const area = under(e);
    if (area) onPick(area);
  };
  return (
    <div className="contents" onClickCapture={press} onPointerMove={onPoint && ((e) => onPoint(under(e)))} onPointerLeave={onPoint && (() => onPoint(null))}>
      <Light data={data} art={art} label={label} says={(i) => `${data.tags[i].name}: ${data.tags[i].value}`} href={() => "#"} />
    </div>
  );
}
