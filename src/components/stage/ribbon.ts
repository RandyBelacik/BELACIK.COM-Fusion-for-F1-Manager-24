import { clamp, type Pen } from "./light";

/** A place on the canvas and how large things are there. */
export type Spot = [x: number, y: number, k: number];

/** The outline of a line that is `wide` pixels wide where things have their size, and narrower where it is further off. */
function strip(c: CanvasRenderingContext2D, pts: Spot[], wide: number, least: number) {
  const n = pts.length;
  const side: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(n - 1, i + 1)]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const r = Math.max(least, wide * pts[i][2]) / 2;
    side.push([(-(b[1] - a[1]) / len) * r, ((b[0] - a[0]) / len) * r]);
  }
  c.beginPath();
  for (let i = 0; i < n; i++) c.lineTo(pts[i][0] + side[i][0], pts[i][1] + side[i][1]);
  for (let i = n - 1; i >= 0; i--) c.lineTo(pts[i][0] - side[i][0], pts[i][1] - side[i][1]);
  c.closePath();
  c.fill();
}

const SKIRT = [[10, 0.014], [8, 0.016], [6.2, 0.02], [4.8, 0.025], [3.7, 0.032], [2.8, 0.045], [2.1, 0.07]];

/** A tube of light that gets thinner with the distance, drawn in one piece so that nothing in it is laid over itself. */
export function ribbon({ c, ink }: Pen, pts: Spot[], color: string | CanvasGradient, width: number, heat = 1, core: string | CanvasGradient = "#ffffff") {
  if (pts.length < 2) return;
  const pass = (w: number, a: number, s: string | CanvasGradient, least: number) => { if (a <= 0.003) return; c.globalAlpha = clamp(a); c.fillStyle = s; strip(c, pts, w, least); };
  if (ink.paper) pass(width * 1.4, 0.3 + 0.65 * heat, color, 0.8);
  else {
    // The skirt fades out in small steps, because one wide step would show its edge.
    for (const [w, a] of SKIRT) pass(width * w, a * heat, color, w * 0.4);
    pass(width * 1.3, 0.35 + 0.6 * heat, color, 0.8);
    pass(width * 0.55, 0.9 * heat * heat, core, 0.5);
  }
  c.globalAlpha = 1;
}
