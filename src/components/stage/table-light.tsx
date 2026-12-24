"use client";

import { Light, type Art } from "./canvas";
import { alpha, clamp, eyeOf, halo, out, plain, shine, smooth, tint, turn, word, type Pen } from "./light";

/** A subject of the save: how many fields it has, and how far each field that is read goes: 1 read, and one more each for stored, shown and calculated with. */
export type FieldBlock = { name: string; href: string; fields: number; read: number[] };

const DEEP = 8;
type Block = { i: number; x: number; z: number; wide: number };
/** The subjects on a floor, those with the most fields read in front. */
const plans = new WeakMap<FieldBlock[], { blocks: Block[]; wide: number; deep: number }>();
function plan(list: FieldBlock[]) {
  const had = plans.get(list);
  if (had) return had;
  const widths = list.map((b) => Math.max(1, Math.ceil(b.fields / DEEP)));
  const wide = Math.max(...widths, Math.ceil(Math.sqrt(widths.reduce((a, w) => a + w + 1, 0) * DEEP * 2.1)));
  const blocks: Block[] = [];
  let [x, z] = [0, 0];
  widths.forEach((w, i) => {
    if (x && x + w > wide) { x = 0; z += DEEP + 6; }
    blocks.push({ i, x, z, wide: w });
    x += w + 2.6;
  });
  const made = { blocks, wide, deep: z + DEEP };
  plans.set(list, made);
  return made;
}
function eye(p: Pick<Pen, "w" | "h" | "narrow" | "look">, { wide, deep }: { wide: number; deep: number }) {
  const zoom = (p.narrow ? p.w * 0.92 : Math.min(p.w * 0.62, p.h * 1.3)) / Math.max(wide, deep * 1.3);
  const see = eyeOf({ yaw: -0.46 + p.look[0] * 0.07, pitch: 0.52 + p.look[1] * 0.04, far: wide * 1.35, zoom, x: p.narrow ? p.w * 0.53 : p.w * 0.715, y: p.narrow ? p.h * 0.52 : p.h * 0.43 });
  return (x: number, y: number, z: number) => see(x - wide / 2, y, deep / 2 - z);
}
type See = ReturnType<typeof eye>;
/** The place of a field in its subject: side by side from the front, so that what is read stands together. */
const cell = (b: Block, k: number): [number, number] => [b.x + Math.floor(k / DEEP), b.z + (k % DEEP)];

function paint(p: Pen, d: FieldBlock[]) {
  const { c, ink, grow } = p;
  const lay = plan(d);
  const see = eye(p, lay);
  const col = tint(ink.accent, ink);
  const quad = (x: number, z: number, w: number, h: number) => { [[x, z], [x + w, z], [x + w, z + h], [x, z + h]].forEach(([a, b], k) => { const [px, py] = see(a, 0, b); if (k) c.lineTo(px, py); else c.moveTo(px, py); }); c.closePath(); };
  const [mx, my] = see(lay.wide / 2, 0, lay.deep / 2);
  shine(p);
  halo(p, mx, my, Math.min(p.w, p.h) * 0.85, ink.accent, 0.16 * smooth(grow * 2));
  // The light that goes over the floor from the front to the back.
  const scan = grow < 1 ? -9 : ((p.t / 11) % 1.35) * lay.deep;
  const order = [...lay.blocks].sort((a, b) => b.z - a.z);
  for (const b of order) {
    const block = d[b.i];
    const chosen = p.at === b.i;
    const quiet = p.at >= 0 && !chosen ? 0.35 : 1;
    const come = smooth(grow * 2.4 - (b.z / lay.deep) * 0.8);
    if (come <= 0) continue;
    // A field that is not read is an empty place.
    c.fillStyle = ink.paper ? ink.fg : "#8f7fb4";
    c.globalAlpha = (ink.paper ? 0.13 : chosen ? 0.4 : 0.2) * come * quiet;
    c.beginPath();
    for (let k = block.read.length; k < block.fields; k++) { const [x, z] = cell(b, k); quad(x + 0.14, z + 0.14, 0.72, 0.72); }
    c.fill();
    if (!block.read.length) continue;
    c.fillStyle = col;
    c.globalAlpha = (ink.paper ? 0.55 : 0.8) * come * quiet;
    c.beginPath();
    for (let k = 0; k < block.read.length; k++) { const [x, z] = cell(b, k); quad(x + 0.08, z + 0.08, 0.84, 0.84); }
    c.fill();
    for (let k = block.read.length - 1; k >= 0; k--) {
      const [x, z] = cell(b, k);
      const rise = out(turn(clamp(grow * 1.3 - 0.3), z, lay.deep, 0.4));
      if (rise <= 0) continue;
      const tall = block.read[k] * 1.75 * rise;
      const [x0, y0, s] = see(x + 0.5, 0, z + 0.5);
      const [x1, y1] = see(x + 0.5, tall, z + 0.5);
      const near = Math.max(0, 1 - Math.abs(z - scan) / 2.6);
      const wide = Math.max(1, 0.34 * Math.abs(see(x + 1, 0, z)[0] - see(x, 0, z)[0]));
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, alpha(col, ink.paper ? 0.85 : 0.75)); g.addColorStop(0.7, alpha(col, ink.paper ? 0.5 : 0.34)); g.addColorStop(1, alpha(col, 0.1));
      c.fillStyle = g; c.globalAlpha = quiet * (0.8 + 0.2 * near);
      c.fillRect(x0 - wide / 2, y1, wide, y0 - y1);
      if (!ink.paper) { c.fillStyle = "#ffffff"; c.globalAlpha = quiet * (0.5 + 0.5 * near); c.fillRect(x0 - Math.max(0.35, wide * 0.17), y1, Math.max(0.7, wide * 0.34), y0 - y1); }
      const cap = Math.max(1.1, wide * 0.62) * (1 + near * 0.8);
      c.fillStyle = ink.paper ? ink.fg : "#ffffff"; c.globalAlpha = quiet;
      c.beginPath(); c.ellipse(x1, y1, cap, cap * 0.7, 0, 0, 7); c.fill();
      if (block.read[k] > 3 || near > 0.2) halo(p, x1, y1, 9 * s * (1 + near), col, 0.5 * quiet * Math.max(near, 0.5));
    }
  }
  c.globalAlpha = 1;
  plain(p);
}

/** The corner of a subject that is nearest to the reader, for its name. */
const front = (see: See, b: Block) => see(b.x, 0, b.z - 0.4);
function words(p: Pen, d: FieldBlock[]) {
  const { c, ink } = p;
  const lay = plan(d);
  const see = eye(p, lay);
  const a = smooth(p.grow * 3 - 2);
  if (a <= 0) return;
  const taken: [number, number, number][] = [];
  // Where light stands: a name over it could not be read.
  const lit = lay.blocks.filter((b) => d[b.i].read.length).map((b) => {
    const tall = Math.max(...d[b.i].read) * 1.75;
    const wide = Math.ceil(d[b.i].read.length / DEEP);
    const at = [0, wide].flatMap((x) => [0, DEEP].flatMap((z) => [0, tall].map((y) => see(b.x + x, y, b.z + z))));
    const [xs, ys] = [at.map((q) => q[0]), at.map((q) => q[1])];
    return { i: b.i, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), foot: Math.max(...ys) };
  });
  const size = p.narrow ? 11 : clamp(p.w / 140, 12, 17);
  const small = Math.max(11, size * 0.86);
  const list = lay.blocks.filter((b) => d[b.i].read.length).sort((x, y) => Number(y.i === p.at) - Number(x.i === p.at) || y.wide - x.wide);
  for (const b of list) {
    const [x, y] = front(see, b);
    const text = d[b.i].name;
    const count = `${d[b.i].read.length} of ${d[b.i].fields}`;
    c.font = `700 ${size}px ${ink.sans}`;
    const long = c.measureText(text).width * 1.24 + 6;
    const own = lit.find((l) => l.i === b.i)!;
    const room = Math.max(long, 60);
    // Before its subject, or above it when another one stands there.
    const spot = [[x + 2, y + size], [own.left, own.top - size * 2.1]].find(([lx, ly]) => lx + long <= p.w - (p.narrow ? 12 : 24) && lx >= 8 && ly > size && ly < p.h * (p.narrow ? 0.76 : 0.94)
      && !taken.some(([tx, ty, tw]) => Math.abs(ty - ly) < size * 2.35 && lx < tx + tw + 8 && lx + room > tx - 8)
      && !lit.some((l) => l.i !== b.i && lx < l.right && lx + room > l.left && ly - size * 0.6 < l.foot - 4 && ly + size * 1.8 > l.top));
    if (!spot) continue;
    const [lx, ly] = spot;
    taken.push([lx, ly, room]);
    // A name keeps its contrast over the light behind it.
    c.strokeStyle = ink.bg; c.lineWidth = 5; c.lineJoin = "round"; c.globalAlpha = 0.75 * a; c.textBaseline = "middle"; c.textAlign = "left";
    if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
    c.font = `700 ${size}px ${ink.sans}`; c.strokeText(text, lx, ly);
    if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "normal";
    c.font = `500 ${small}px ${ink.mono}`; c.strokeText(count, lx, ly + size * 1.17);
    word(p, text, lx, ly, { face: "sans", size, weight: 700, a, color: p.at < 0 || p.at === b.i ? ink.fg : ink.mute });
    word(p, count, lx, ly + size * 1.17, { size: small, a, color: ink.paper ? ink.mute : "#cfc4dc" });
  }
}
function hit(x: number, y: number, w: number, h: number, d: FieldBlock[]) {
  const lay = plan(d);
  const see = eye({ w, h, narrow: w < 720, look: [0, 0] }, lay);
  for (const b of lay.blocks) {
    const q = [[0, 0], [b.wide, 0], [b.wide, DEEP], [0, DEEP]].map(([dx, dz]) => see(b.x + dx, 0, b.z + dz));
    let yes = false;
    for (let i = 0, j = 3; i < 4; j = i++) if (q[i][1] > y !== q[j][1] > y && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) yes = !yes;
    if (yes) return b.i;
  }
  return -1;
}
const art: Art<FieldBlock[]> = { paint, words, swing: 0.6, hit, alive: true, takes: 2.6, rest: 3.2, bloom: 0.5 };

/** Every field of the save as a place on a floor; those that are read stand up as light, the higher the further they go. */
export function TableLight({ data, label }: { data: FieldBlock[]; label: string }) {
  return <Light className="stage-art floor-art" data={data} art={art} label={label} says={(i) => (data[i] ? `${data[i].name}: ${data[i].read.length} of ${data[i].fields} fields read` : "")} href={(i) => data[i]?.href ?? null} />;
}
