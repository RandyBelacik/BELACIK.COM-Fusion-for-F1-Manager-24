import { onDark, onLight } from "@/lib/color";
import type { Figure } from "@/lib/share/figures";
import { yearsOf, type ShareCard } from "@/lib/share/card";
import type { Ink } from "./poster-draw";

export type CardTone = { ground: string; fg: string; mute: string; accent: string };
export const cardTone = (paper: boolean): CardTone => (paper ? { ground: "#f3f1ee", fg: "#120e14", mute: "#5d5560", accent: "#c0175f" } : { ground: "#06040a", fg: "#f7f3fb", mute: "#aba3b4", accent: "#ff4d8f" });

/** Where the Core stands on a card, from -1 to 1 like a camera sees it, and how large; and where the words begin. */
export function sitting(w: number, h: number): { x: number; y: number; room: number; words: { left: number; right: number; base: number } } {
  if (w > h) return { x: 0.36, y: 0.03, room: 1.2, words: { left: 96, right: w * 0.52, base: h - 84 } };
  const tall = h / w > 1.6;
  const pad = 68;
  return { x: 0, y: tall ? 0.3 : h > w ? 0.33 : 0.34, room: tall ? 1.18 : h > w ? 1.16 : 1.08, words: { left: pad, right: w - pad, base: h - (tall ? 210 : 64) } };
}

const alpha = (hex: string, a: number) => `${hex}${Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0")}`;
type Wide = CanvasRenderingContext2D & { fontStretch?: string };
const wide = (c: Wide, on: boolean) => { if ("fontStretch" in c) c.fontStretch = on ? "expanded" : "normal"; };

/**
 * The career as one line of light: a stroke for each race, as high as the points of that weekend, a win white. No two are the same.
 * A race without points leaves only its mark on the ground.
 */
export function drawStrip(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, card: ShareCard, paper: boolean, t: CardTone, font: string) {
  const n = card.races.length;
  const winters = card.seasons.length - 1;
  const gap = winters ? Math.min(14, (w * 0.12) / winters) : 0;
  const step = Math.min(120, (w - gap * winters) / n);
  const thick = Math.max(1.2, Math.min(14, step * 0.56));
  const top = Math.max(1, ...card.races.map((r) => r.points));
  const glow = Math.max(12, Math.min(44, thick * 4.5));
  const often = card.races.filter((r) => r.places[0] === 1).length / n;
  const share = Math.min(1, 1.4 / Math.max(1, (often * glow * 2) / step));
  const hue = (paper ? onLight : onDark)(card.color, t.accent);
  c.save();
  c.textAlign = "left";
  let [i, at, said] = [0, x, -Infinity];
  for (const s of card.seasons) {
    const from = at;
    for (let k = 0; k < s.races; k++, i++, at += step) {
      const r = card.races[i];
      const cx = at + step / 2;
      const high = (r.points / top) * h;
      const win = r.places[0] === 1;
      const podium = r.places.some((p) => p > 0 && p <= 3);
      c.fillStyle = alpha(t.fg, paper ? 0.28 : 0.24);
      c.fillRect(cx - thick / 2, y + 5, thick, 2);
      if (!high) continue;
      if (podium && !paper) {
        // Where many stand together each gives less, or a champion would be one white cloud.
        const far = win ? glow : glow * 0.6;
        const g = c.createRadialGradient(cx, y - high, 0, cx, y - high, far);
        g.addColorStop(0, alpha(hue, win ? 0.6 * share : 0.3 * share));
        g.addColorStop(1, alpha(hue, 0));
        c.globalCompositeOperation = "lighter";
        c.fillStyle = g;
        c.fillRect(cx - far, y - high - far, far * 2, far * 2);
        c.globalCompositeOperation = "source-over";
      }
      const g = c.createLinearGradient(0, y, 0, y - high);
      g.addColorStop(0, alpha(hue, paper ? 0.55 : 0.28));
      g.addColorStop(1, win ? (paper ? t.fg : "#ffffff") : alpha(hue, podium ? 1 : 0.8));
      c.fillStyle = g;
      c.fillRect(cx - thick / 2, y - high, thick, high);
    }
    // The year, wherever there is room for one more.
    c.font = `500 22px ${font}`;
    if (from > said + 14) { c.fillStyle = t.mute; c.fillText(String(s.year), from, y + 38); said = from + c.measureText(String(s.year)).width; }
    at += gap;
  }
  c.restore();
}

/** Name of one to three words on the lines on which it can be written largest. */
function lines(c: Wide, text: string, room: number, most: number, gain: number, font: (px: number) => string): { rows: string[]; px: number } {
  const words = text.split(" ");
  const ways = [[text], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])];
  c.font = font(100);
  wide(c, true);
  const sized = ways.map((rows) => ({ rows, px: Math.min(rows.length > 1 ? most * 0.8 : most, (room / Math.max(...rows.map((r) => c.measureText(r).width))) * 100) }));
  // One line is quieter, so two have to gain something.
  return sized.reduce((a, b) => (b.px > a.px * (a.rows.length === 1 ? gain : 1) ? b : a));
}

/** Everything on a card but the Core: the shade below the words, the name, the line of the races, the figures and where it was made. */
export function drawCard(ctx: CanvasRenderingContext2D, w: number, h: number, card: ShareCard, figures: Figure[], ink: Ink, site: string, shade = true) {
  const c = ctx as Wide;
  const t = cardTone(ink.paper);
  const { left, right, base } = sitting(w, h).words;
  const room = right - left;
  const flat = w > h;
  const tall = h / w > 1.6;
  const hue = (ink.paper ? onLight : onDark)(card.color, t.accent);
  c.save();
  c.textBaseline = "alphabetic";
  if (shade) {
    const g = flat ? c.createLinearGradient(0, 0, w * 0.66, 0) : c.createLinearGradient(0, h, 0, h * (tall ? 0.34 : 0.3));
    for (const [at, a] of flat ? ([[0, 0.94], [0.45, 0.78], [1, 0]] as const) : ([[0, 1], [0.42, 0.93], [0.62, 0.7], [1, 0]] as const)) g.addColorStop(at, alpha(t.ground, a));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const up = c.createLinearGradient(0, 0, 0, 150);
    up.addColorStop(0, alpha(t.ground, 0.75));
    up.addColorStop(1, alpha(t.ground, 0));
    c.fillStyle = up;
    c.fillRect(0, 0, w, 150);
  }
  const put = (text: string, x: number, y: number, font: string, colour: string, most = Infinity) => {
    c.font = font;
    c.fillStyle = colour;
    let s = text;
    while (s.length > 3 && c.measureText(s).width > most) s = `${s.slice(0, -2).trimEnd()}…`;
    c.fillText(s, x, y);
    return c.measureText(s).width;
  };

  // Where it was made, written as in the bar of the application.
  c.textAlign = "left";
  const head = tall ? 150 : 74;
  let x = left;
  x += put("BELACIK", x, head, `italic 800 28px ${ink.cut}`, t.fg);
  x += put(".COM ", x, head, `italic 400 28px ${ink.cut}`, t.fg);
  put("Fusion", x, head, `700 28px ${ink.sans}`, ink.paper ? "#a3278f" : "#e056c8");
  c.textAlign = "right";
  put(card.demo ? "Demonstration career" : "F1 Manager 24", w - left, head, `500 22px ${ink.mono}`, t.mute);
  c.textAlign = "left";

  // From the ground up: address, figures, races, name.
  const many = card.races.length;
  const beside = put(`${many} ${many === 1 ? "race" : "races"}`, left, base, `500 20px ${ink.mono}`, t.mute);
  c.textAlign = "right";
  c.font = `500 20px ${ink.mono}`;
  put(site, right, base, `500 ${Math.min(20, (20 * (room - beside - 30)) / c.measureText(site).width)}px ${ink.mono}`, t.mute);
  c.textAlign = "left";

  const figY = base - 116;
  const each = room / figures.length;
  const big = Math.min(92, ...figures.map((f) => { wide(c, true); c.font = `800 100px ${ink.sans}`; return ((each - 26) / c.measureText(f.value).width) * 100; }));
  figures.forEach((f, i) => {
    const at = left + each * i;
    wide(c, true);
    put(f.value, at - big * 0.04, figY, `800 ${big}px ${ink.sans}`, t.fg);
    wide(c, false);
    // The words of a figure may take two lines.
    c.font = `500 24px ${ink.sans}`;
    const [a, b] = c.measureText(f.label).width > each - 20 ? f.label.split(" ").reduce<[string, string]>(([p, q], word) => (!q && c.measureText(`${p} ${word}`).width <= each - 20 ? [`${p} ${word}`.trim(), ""] : [p, `${q} ${word}`.trim()]), ["", ""]) : [f.label, ""];
    put(a, at, figY + 36, `500 24px ${ink.sans}`, t.mute, each - 14);
    if (b) put(b, at, figY + 64, `500 24px ${ink.sans}`, t.mute, each - 14);
  });

  const high = tall ? 190 : flat ? 160 : h > w ? 118 : 88;
  const stripY = figY - big - 74;
  drawStrip(c, left, stripY, room, high, card, ink.paper, t, ink.mono);

  const name = lines(c, card.name, room, flat ? 138 : h > w ? 172 : 132, h > w ? 1.25 : 1.7, (px) => `850 ${px}px ${ink.sans}`);
  const nameY = stripY - high - (flat ? 60 : 44);
  const rise = name.px * 0.9;
  name.rows.forEach((row, i) => { wide(c, true); put(row, left - name.px * 0.045, nameY - (name.rows.length - 1 - i) * rise, `850 ${name.px}px ${ink.sans}`, t.fg); });
  wide(c, false);
  const over = nameY - (name.rows.length - 1) * rise - name.px * 0.9;
  c.fillStyle = hue;
  c.fillRect(left, over - 17, 44, 7);
  put([card.career && card.career !== card.name ? card.career : "", yearsOf(card), `${card.records.toLocaleString("en-GB")} records`].filter(Boolean).join(", "), left + 60, over - 5, `500 25px ${ink.mono}`, t.fg, room - 60);
  c.restore();
}
