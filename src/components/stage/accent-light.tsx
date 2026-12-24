"use client";

import { ACCENTS, APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance } from "@/lib/appearance";
import { useStored } from "@/lib/use-stored";
import { Light, type Art } from "./canvas";
import { clamp, eyeOf, halo, mix, out, plain, shine, smooth, TAU, type Pen } from "./light";
import { ribbon, type Spot } from "./ribbon";

type AccentData = { /** Which of the accents is chosen. */ on: number };

/** How far each ring has lit up; a choice goes over from one to the next. */
const memory = new WeakMap<CanvasRenderingContext2D, { t: number; heat: number[] }>();
function heats(p: Pen, d: AccentData): number[] {
  let m = memory.get(p.c);
  if (!m) memory.set(p.c, (m = { t: p.t, heat: ACCENTS.map((_, i) => Number(i === d.on)) }));
  const dt = p.t - m.t;
  m.t = p.t;
  const step = dt <= 0 || dt > 0.5 ? 1 : 1 - Math.exp(-dt * 6);
  m.heat = m.heat.map((h, i) => mix(h, Number(i === d.on), step));
  return m.heat;
}

/** The moment of the picture that is seen. */
let shown = 0;
type Look = Pick<Pen, "w" | "h" | "narrow" | "look" | "t" | "grow">;
/** Rings inside one another like those of a gyroscope, each turning about its own axis. */
function ring(p: Look, i: number): Spot[] {
  const n = ACCENTS.length;
  const zoom = p.narrow ? Math.min(p.w * 0.4, p.h * 0.42) : Math.min(p.h * 0.36, p.w * 0.2);
  const see = eyeOf({ yaw: p.look[0] * 0.25, pitch: 0.25 + p.look[1] * 0.15, far: 3.4, zoom, x: p.narrow ? p.w * 0.5 : p.w * 0.72, y: p.narrow ? p.h * 0.5 : p.h * 0.45 });
  const r = 0.42 + 0.58 * (i / (n - 1));
  const speed = (0.34 - i * 0.035) * (i % 2 ? -1 : 1);
  const [a, b] = [i * 1.05 + p.t * speed + (1 - out(p.grow)) * 2.4, 0.5 + i * 0.63 + p.t * speed * 0.45];
  const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  return Array.from({ length: 97 }, (_, k): Spot => {
    const [x0, y0] = [Math.cos((k / 96) * TAU) * r, Math.sin((k / 96) * TAU) * r];
    const [y1, z1] = [y0 * ca, y0 * sa];
    return see(x0 * cb + z1 * sb, y1, z1 * cb - x0 * sb);
  });
}

function paint(p: Pen, d: AccentData) {
  const { ink } = p;
  const heat = heats(p, d);
  shown = p.t;
  const come = smooth(p.grow * 2);
  shine(p);
  ACCENTS.map((a, i) => ({ i, hex: ink.paper ? a.light : a.dark, h: heat[i], pts: ring(p, i) }))
    .sort((x, y) => x.h - y.h)
    .forEach(({ hex, h, pts, i }) => {
      const pointed = p.at === i;
      const [cx, cy] = [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length];
      const wide = Math.max(...pts.map((q) => q[0])) - cx;
      if (h > 0.02) { halo(p, cx, cy, wide * 2 + 120, hex, 0.3 * h * come); halo(p, cx, cy, 70, hex, 0.9 * h * come); halo(p, cx, cy, 22, ink.paper ? hex : "#ffffff", 0.9 * h * come); }
      ribbon(p, pts, hex, mix(p.narrow ? 1.6 : 2.2, p.narrow ? 5 : 8.5, h) * (pointed ? 1.4 : 1), clamp(mix(0.34, 1, h) + (pointed ? 0.3 : 0)) * come);
    });
  plain(p);
}

/** Which ring is at a place now: they turn, so it is asked at the moment of the last picture. */
const at = (x: number, y: number, w: number, h: number) => {
  let [best, far] = [-1, 16];
  ACCENTS.forEach((_, i) => { for (const q of ring({ w, h, narrow: w < 720, look: [0, 0], t: shown, grow: 1 }, i)) { const gone = Math.hypot(q[0] - x, q[1] - y); if (gone < far) [best, far] = [i, gone]; } });
  return best;
};
const art: Art<AccentData> = { paint, hit: at, alive: true, takes: 2, rest: 17.5, bloom: 0.55 };

/** The accents as rings; the one that is chosen shines. The same choice stands under it as buttons. */
export function AccentLight() {
  const [look, setLook] = useStored(APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance);
  const on = Math.max(0, ACCENTS.findIndex((a) => a.id === look.accent));
  return (
    <div
      className="contents"
      onClick={(e) => {
        if (!(e.target instanceof HTMLCanvasElement)) return;
        const b = e.target.getBoundingClientRect();
        const i = at(e.clientX - b.left, e.clientY - b.top, b.width, b.height);
        if (i >= 0) setLook({ ...look, accent: ACCENTS[i].id });
      }}
    >
      <Light data={{ on }} art={art} label={`${ACCENTS.length} rings of light in the colours that can be chosen. ${ACCENTS[on].label} is lit.`} says={(i) => ACCENTS[i]?.label ?? ""} />
    </div>
  );
}
