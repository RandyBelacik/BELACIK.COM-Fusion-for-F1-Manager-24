import { word, type Pen } from "./light";

/** A word in the middle of the light: the picture is darkened softly behind it, so that it keeps its contrast. */
export function clear(p: Pen, text: string, x: number, y: number, size: number, o: NonNullable<Parameters<typeof word>[4]> = {}) {
  const { c, ink } = p;
  const a = o.a ?? 1;
  if (a <= 0.01) return;
  c.save();
  c.font = `${o.weight ?? 500} ${size}px ${o.face === "sans" ? ink.sans : ink.mono}`;
  if (o.face === "sans" && "fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded";
  c.textAlign = o.align ?? "left";
  c.textBaseline = o.base ?? "middle";
  c.lineJoin = "round";
  c.strokeStyle = ink.bg;
  for (const [wide, k] of [[1.1, 0.1], [0.75, 0.14], [0.45, 0.2], [0.24, 0.3]]) { c.globalAlpha = k * a; c.lineWidth = wide * Math.min(26, size + 3); c.strokeText(text, x, y); }
  c.restore();
  word(p, text, x, y, { ...o, size });
}
