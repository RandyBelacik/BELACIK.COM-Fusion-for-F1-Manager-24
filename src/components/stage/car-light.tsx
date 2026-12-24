"use client";

import { carShot, inScene, type CarItem } from "@/components/car/car-gl";
import { AREAS, carSolid } from "@/components/car/car-solid";
import type { CarArea } from "@/components/car/car-drawing";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, out, plain, shine, smooth, tint, turn, type Eye, type Pen } from "./light";

export type CarLightData = { color: string | null; on: CarArea | null };

const viewOf = (p: Pen): Eye => ({
  yaw: 0.56 + p.look[0] * 0.16 + Math.sin(p.t * 0.12) * 0.05, pitch: 0.19 + p.look[1] * 0.05, far: 6.4,
  zoom: p.narrow ? p.w * 0.16 : Math.min(p.w * 0.135, p.h * 0.36), x: p.w * (p.narrow ? 0.5 : 0.66), y: p.h * (p.narrow ? 0.72 : 0.6),
});

function paint(p: Pen, d: CarLightData) {
  const { c, ink } = p;
  const eye = viewOf(p);
  const col = tint(d.color, ink);
  const items: CarItem[] = AREAS.map((area) => ({ area, color: col, gain: smooth(p.grow * 2), glow: d.on === area ? 1 : 0 }));
  const el = carShot({ w: p.w, h: p.h, scale: c.canvas.width / p.w, eye, paper: ink.paper, bg: ink.bg, fg: ink.fg, items, floor: true });
  if (el) c.drawImage(el, 0, 0, p.w, p.h);
}
const art: Art<CarLightData> = { paint, alive: true, takes: 2.4, rest: 0, bloom: 0.5 };

export function CarLight({ data, label }: { data: CarLightData; label: string }) {
  return <Light data={data} art={art} label={label} />;
}
