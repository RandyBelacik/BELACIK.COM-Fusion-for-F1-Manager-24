import { alpha, type Pen } from "./light";

/** What the pictures of the operations pages share: finding the thing under the pointer, and a dark place for words. */
export type Spot = [x: number, y: number, item: number];
const spots = new WeakMap<object, Spot[]>();
/** Remembers where things were painted, so that pointing at one needs no second calculation. */
export const mark = (data: object, list: Spot[]) => { spots.set(data, list); };
/** The item nearest to a place, or -1 when none is within reach. */
export function nearest(data: object, x: number, y: number, reach = 18): number {
  let [best, item] = [reach * reach, -1];
  for (const [sx, sy, i] of spots.get(data) ?? []) { const q = (sx - x) ** 2 + (sy - y) ** 2; if (q < best) [best, item] = [q, i]; }
  return item;
}
/** A soft patch of the ground behind words, where the picture would be too busy to read them. */
export function hush({ c, ink }: Pen, x: number, y: number, w: number, h: number, a = 1) {
  if (a <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(w / 2, h / 2);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, alpha(ink.bg, 0.6 * a)); g.addColorStop(0.55, alpha(ink.bg, 0.45 * a)); g.addColorStop(1, alpha(ink.bg, 0));
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
