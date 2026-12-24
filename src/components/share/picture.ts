import { nameShare, paintShare } from "@/components/stage/share-light";
import { bloom, grain, tint, type Ink, type Pen } from "@/components/stage/light";
import { fmtPoints } from "@/lib/format";
import { figuresOf } from "@/lib/share/beside";
import { statsOf, yearsOf, type ShareCard } from "@/lib/share/card";
import { withCard } from "@/lib/share/png";
import { sceneOf } from "./scene";

export const SIZES = [{ id: "post", label: "Post, 4:5", w: 1080, h: 1350 }, { id: "story", label: "Story, 9:16", w: 1080, h: 1920 }] as const;
export type Size = (typeof SIZES)[number];

/** The shared careers as one picture that can stand on its own: who, how many races, the figures, and where it was made. */
export function drawResult(c: CanvasRenderingContext2D, { w, h }: Size, cards: ShareCard[], colours: string[], n: number, ink: Ink, cut: string) {
  const two = cards.length === 2;
  const rows = figuresOf(cards, n).filter((r) => ["wins", "podiums", "best", "firstPoints", "firstWin", "streak"].includes(r.id)).slice(0, h > 1500 ? 6 : 4);
  const [left, right, foot] = [72, w - 72, h - 56];
  const rowH = 62;
  const table = foot - 56 - rows.length * rowH;
  const names = table - (cards.length > 2 ? 96 : 44);
  const pen: Pen = { c, w, h: names - (cards.length > 2 ? 130 : two ? 210 : 240), grow: 1, t: 12.6, at: -1, look: [0, 0], ink, narrow: true };
  const scene = sceneOf(cards, colours, n);
  c.fillStyle = ink.bg; c.fillRect(0, 0, w, h);
  c.save(); paintShare(pen, scene); c.restore();
  if (!ink.paper) { bloom(c.canvas, c, 0.55); grain(c); }
  c.save(); nameShare(pen, scene, 1.7); c.restore();
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.textBaseline = "alphabetic";
  const sans = (weight: number, px: number, wide = true) => { c.font = `${weight} ${px}px ${ink.sans}`; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = wide ? "expanded" : "normal"; };
  /** A text no wider than its room: set smaller at first, then shortened. */
  const fit = (text: string, x: number, y: number, room: number, px: number, least: number, weight: number, color: string, align: CanvasTextAlign = "left") => {
    let size = px;
    for (sans(weight, size); size > least && c.measureText(text).width > room; size -= 2) sans(weight, size);
    let t = text;
    while (t.length > 2 && c.measureText(t).width > room) t = `${t.slice(0, t.endsWith("…") ? -2 : -1).trimEnd()}…`;
    c.fillStyle = color; c.textAlign = align; c.fillText(t, x, y);
    return size;
  };
  const stats = cards.map((x) => statsOf(x, n));
  const bar = (x: number, y: number, i: number) => { c.fillStyle = tint(colours[i], ink); c.fillRect(x, y, 56, 6); };
  const rule = (y: number) => { c.fillStyle = ink.line; c.fillRect(left, y, right - left, 1); };
  if (cards.length <= 2) {
    const room = two ? (right - left) / 2 - 24 : right - left;
    cards.forEach((card, i) => {
      const [x, align] = [i ? right : left, i ? "right" : "left"] as const;
      bar(i ? right - 56 : left, names - (two ? 190 : 224), i);
      fit(card.name, x, names - 128, room, two ? 50 : 84, 24, 850, ink.fg, align);
      fit(`${card.career === card.name ? "" : `${card.career}, `}${yearsOf(card)}`, x, names - 92, room, 22, 18, 500, ink.mute, align);
      if (two) { sans(850, 92); c.fillStyle = ink.fg; c.textAlign = align; c.fillText(fmtPoints(stats[i].points), x, names); }
    });
    if (two) { c.textAlign = "center"; c.fillStyle = ink.mute; c.font = `500 20px ${ink.mono}`; c.fillText("points", w / 2, names); }
    else { sans(850, 92); c.fillStyle = ink.fg; c.textAlign = "left"; c.fillText(fmtPoints(stats[0].points), left, names); const wide = c.measureText(fmtPoints(stats[0].points)).width; c.fillStyle = ink.mute; c.font = `500 22px ${ink.mono}`; c.fillText("points", left + wide + 18, names); }
  } else {
    const col = (right - left) * 0.7 / cards.length;
    cards.forEach((card, i) => { const x = right - (cards.length - 1 - i) * col; bar(x - 56, names - 26, i); fit(card.name, x, names + 26, col - 20, 26, 16, 800, ink.fg, "right"); fit(fmtPoints(stats[i].points), x, names + 80, col - 20, 44, 20, 850, ink.fg, "right"); });
    c.textAlign = "left"; c.fillStyle = ink.mute; c.font = `500 20px ${ink.mono}`; c.fillText("Points", left, names + 76);
  }
  rows.forEach((r, k) => {
    const y = table + k * rowH;
    rule(y);
    const put = (text: string, x: number, align: CanvasTextAlign, best: boolean) => { sans(750, 30); c.textAlign = align; c.fillStyle = best ? (ink.paper ? "#6a3fc8" : "#b9a3ff") : ink.fg; c.fillText(text, x, y + 42); };
    c.fillStyle = ink.mute; c.font = `500 20px ${ink.mono}`; c.textAlign = two ? "center" : "left"; c.fillText(r.label, two ? w / 2 : left, y + 40);
    if (two) { put(r.cells[0].text, left, "left", r.cells[0].best); put(r.cells[1].text, right, "right", r.cells[1].best); }
    else r.cells.forEach((cell, i) => put(cell.text, right - (cards.length - 1 - i) * (((right - left) * 0.7) / cards.length), "right", cell.best));
  });
  rule(table + rows.length * rowH);
  // The name of the application is written as in its bar.
  let x = left;
  const put = (text: string, font: string, colour: string) => { if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "normal"; c.textAlign = "left"; c.font = font; c.fillStyle = colour; c.fillText(text, x, foot); x += c.measureText(text).width; };
  put("BELACIK", `italic 800 24px ${cut}`, ink.fg);
  put(".COM ", `italic 400 24px ${cut}`, ink.fg);
  put("Fusion", `700 24px ${ink.sans}`, ink.paper ? "#a3278f" : "#e056c8");
  const same = stats.every((s) => s.races === stats[0].races);
  const said = cards.length === 1 ? `${stats[0].races === 1 ? "1 race" : `${stats[0].races} races`} in F1 Manager 24` : same ? `${stats[0].races === 1 ? "After the first race" : `After ${stats[0].races} races each`}` : `Whole careers: ${stats.map((s) => s.races).join(" and ")} races`;
  fit(said, right, foot, right - x - 32, 22, 15, 500, ink.mute, "right");
}

/** The picture as a file. It carries the careers it shows, so that dropped into this page it opens them again. */
export async function resultFile(size: Size, cards: ShareCard[], colours: string[], codes: string[], n: number, ink: Ink, cut: string): Promise<File | null> {
  const el = document.createElement("canvas");
  [el.width, el.height] = [size.w, size.h];
  const c = el.getContext("2d", { alpha: false });
  if (!c) return null;
  await Promise.all([`850 40px ${ink.sans}`, `500 20px ${ink.mono}`, `italic 800 24px ${cut}`].map((f) => document.fonts.load(f))).catch(() => {});
  drawResult(c, size, cards, colours, n, ink, cut);
  const blob = await new Promise<Blob | null>((done) => el.toBlob(done, "image/png"));
  if (!blob) return null;
  const png = withCard(new Uint8Array(await blob.arrayBuffer()), codes.join("."));
  return new File([png], `fusion-${size.id}.png`, { type: "image/png" });
}
