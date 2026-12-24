import { onDark, onLight } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import { yearsOf, type ShareCard } from "@/lib/share/card";
import type { Figure } from "@/lib/share/figures";
import type { Ink } from "./poster-draw";
import { cardTone, drawCard, sitting } from "./share-draw";

/** The ways a card can be laid out. The Core stands in all of them; what is written on it and where changes. */
export const CARD_STYLES = [
  { id: "headline", label: "Headline", says: "The name as large as it fits, every race as a stroke of light" },
  { id: "halo", label: "Halo", says: "Every race as a ray around the Core, clockwise by date and as long as its points" },
  { id: "board", label: "Board", says: "Every season as a line of a timing screen" },
  { id: "collector", label: "Collector", says: "A framed card with its figures in four fields" },
  { id: "ticket", label: "Ticket", says: "A stub to tear off, with every race as a bar of its code" },
  { id: "quiet", label: "Quiet", says: "The Core, and one line below it" },
] as const;
export type CardStyle = (typeof CARD_STYLES)[number]["id"];
type C = CanvasRenderingContext2D & { fontStretch?: string };
type Seat = { x: number; y: number; room: number };

/** The middle of the halo, its inner edge and how far a ray can reach. */
const halo = (w: number, h: number) => { const flat = w > h; const m = Math.min(w, h); return { x: flat ? w * 0.7 : w / 2, y: flat ? h * 0.5 : h / m > 1.6 ? h * 0.36 : h * (h > w ? 0.4 : 0.365), r: m * (flat ? 0.31 : h > w ? 0.33 : 0.21), far: m * (h > w ? 0.12 : 0.08) }; };
/** Where the Core stands in a style, from -1 to 1, and how large. */
export function seatOf(style: CardStyle, w: number, h: number): Seat {
  if (style === "headline") return sitting(w, h);
  if (style === "halo") { const o = halo(w, h); return { x: (o.x / w) * 2 - 1, y: 1 - (o.y / h) * 2, room: w > h ? 0.74 : h > w ? 0.92 : 0.54 }; }
  const flat = w > h;
  if (style === "quiet") return { x: 0, y: 0.04, room: flat ? 1.12 : 1.2 };
  if (style === "ticket") return flat ? { x: -0.26, y: 0.02, room: 1.05 } : { x: 0, y: 0.24, room: 1.05 };
  if (style === "collector") return flat ? { x: 0.34, y: 0.02, room: 1.08 } : { x: 0, y: h / w > 1.6 ? 0.24 : 0.22, room: 1.04 };
  return flat ? { x: 0.42, y: 0.04, room: 1.05 } : { x: 0, y: 0.38, room: 0.96 };
}

/** A season of the card in figures, added up from its races. */
export function rowsOf(card: ShareCard) {
  let at = 0;
  return card.seasons.map((s) => {
    const own = card.races.slice(at, (at += s.races));
    return { year: s.year, place: s.place, done: s.done, races: own.length, wins: own.filter((r) => r.places[0] === 1).length, podiums: own.filter((r) => r.places.some((p) => p > 0 && p <= 3)).length, points: Math.round(own.reduce((a, r) => a + r.points, 0) * 10) / 10 };
  });
}

/** Everything on a card but the Core, in one of the styles. */
export function drawStyled(style: CardStyle, ctx: CanvasRenderingContext2D, w: number, h: number, card: ShareCard, figures: Figure[], ink: Ink, site: string) {
  if (style === "headline") return drawCard(ctx, w, h, card, figures, ink, site);
  const c = ctx as C;
  const t = cardTone(ink.paper);
  const hue = (ink.paper ? onLight : onDark)(card.color, t.accent);
  const a = (hex: string, x: number) => `${hex}${Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")}`;
  const flat = w > h;
  const tall = h / w > 1.6;
  const pad = flat ? 84 : 68;
  // A phone lays its clock over the top and its buttons over the foot.
  const [top, base] = [tall ? 150 : 74, h - (tall ? 190 : 60)];
  const wide = (on: boolean) => { if ("fontStretch" in c) c.fontStretch = on ? "expanded" : "normal"; };
  const sans = (px: number, weight = 850) => { wide(true); c.font = `${weight} ${px}px ${ink.sans}`; };
  const mono = (px: number, weight = 500) => { wide(false); c.font = `${weight} ${px}px ${ink.mono}`; };
  const fit = (text: string, room: number, most: number) => { sans(100); return Math.min(most, (room / Math.max(1, c.measureText(text).width)) * 100); };
  const put = (text: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => { c.textAlign = align; c.fillStyle = color; c.fillText(text, x, y); };
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, thick = 2) => { c.strokeStyle = color; c.lineWidth = thick; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  const cover = (g: CanvasGradient, stops: readonly (readonly [number, number])[]) => { for (const [at, x] of stops) g.addColorStop(at, a(t.ground, x)); c.fillStyle = g; c.fillRect(0, 0, w, h); };
  const signed = (x: number, y: number) => {
    let at = x;
    for (const [text, font, color] of [["BELACIK", `italic 800 26px ${ink.cut}`, t.fg], [".COM ", `italic 400 26px ${ink.cut}`, t.fg], ["Fusion", `700 26px ${ink.sans}`, ink.paper ? "#a3278f" : "#e056c8"]] as const) { wide(false); c.font = font; put(text, at, y, color); at += c.measureText(text).width; }
  };
  const over = [card.career && card.career !== card.name ? card.career : "", yearsOf(card)].filter(Boolean).join(", ");
  const made = card.demo ? "Demo career" : "F1 Manager 24";
  /** The figures side by side: value above, words below. */
  const row = (x: number, y: number, room: number, most: number, align: "left" | "center" = "left") => {
    const each = room / figures.length;
    const px = Math.min(most, ...figures.map((f) => fit(f.value, each - 24, most)));
    figures.forEach((f, i) => { const at = x + each * i + (align === "center" ? each / 2 : 0); sans(px); put(f.value, at, y, t.fg, align); label(f.label, at, y + 34, each - 16, align); });
  };
  /** Words below a figure, on two lines at most. */
  const label = (text: string, x: number, y: number, room: number, align: CanvasTextAlign = "left") => {
    wide(false); c.font = `500 22px ${ink.sans}`;
    const rows = [""];
    for (const word of text.split(" ")) { const next = `${rows.at(-1)} ${word}`.trim(); if (rows.at(-1) && c.measureText(next).width > room) rows.push(word); else rows[rows.length - 1] = next; }
    rows.slice(0, 2).forEach((r, i) => put(r, x, y + i * 26, t.mute, align));
  };
  c.save();
  c.textBaseline = "alphabetic";

  if (style === "halo") {
    const o = halo(w, h);
    const n = card.races.length;
    const most = Math.max(1, ...card.races.map((r) => r.points));
    // Behind the rays it is dark, so that they can be read; the Core shines in the middle.
    const g = c.createRadialGradient(o.x, o.y, o.r * 0.7, o.x, o.y, Math.max(w, h) * 0.8);
    cover(g, [[0, 0], [0.12, 0.55], [0.42, 0.9], [1, 0.97]]);
    const starts: number[] = [];
    let sum = 0;
    for (const s of card.seasons) { starts.push(sum); sum += s.races; }
    const gap = card.seasons.length > 1 ? 0.045 : 0;
    const each = (Math.PI * 2 - gap * card.seasons.length) / n;
    const thick = Math.max(1.4, Math.min(11, each * o.r * 0.56));
    c.lineCap = "round";
    card.seasons.forEach((s, si) => {
      const from = -Math.PI / 2 + starts[si] * each + si * gap + gap / 2;
      c.strokeStyle = a(t.fg, 0.22); c.lineWidth = 1.5; c.beginPath(); c.arc(o.x, o.y, o.r - 9, from, from + s.races * each); c.stroke();
      for (let i = 0; i < s.races; i++) {
        const r = card.races[starts[si] + i];
        const v = from + (i + 0.5) * each;
        const [cos, sin] = [Math.cos(v), Math.sin(v)];
        const long = r.points > 0 ? 10 + o.far * (r.points / most) : 3;
        const win = r.places[0] === 1;
        const podium = r.places.some((p) => p > 0 && p <= 3);
        if (win && !ink.paper) { c.globalCompositeOperation = "lighter"; c.strokeStyle = a(hue, 0.3); c.lineWidth = thick * 3; c.beginPath(); c.moveTo(o.x + cos * o.r, o.y + sin * o.r); c.lineTo(o.x + cos * (o.r + long), o.y + sin * (o.r + long)); c.stroke(); c.globalCompositeOperation = "source-over"; }
        c.strokeStyle = r.points <= 0 ? a(t.fg, 0.3) : win ? (ink.paper ? t.fg : "#ffffff") : a(hue, podium ? 1 : 0.6);
        c.lineWidth = thick; c.beginPath(); c.moveTo(o.x + cos * o.r, o.y + sin * o.r); c.lineTo(o.x + cos * (o.r + long), o.y + sin * (o.r + long)); c.stroke();
      }
      // The year stands beyond the rays at the middle of its season, as long as there is room for all of them.
      if (card.seasons.length <= 12) { const v = from + (s.races * each) / 2; mono(20); c.textBaseline = "middle"; put(String(s.year), o.x + Math.cos(v) * (o.r + o.far + 34), o.y + Math.sin(v) * (o.r + o.far + 24), t.mute, "center"); c.textBaseline = "alphabetic"; }
    });
    signed(pad, top);
    mono(21); put(made, w - pad, top, t.mute, "right");
    if (flat) {
      const room = w * 0.36;
      const px = fit(card.name, room, 120);
      c.fillStyle = hue; c.fillRect(pad, h * 0.4 - px - 34, 44, 7);
      mono(23); put(over, pad + 60, h * 0.4 - px - 24, t.fg);
      sans(px); put(card.name, pad - px * 0.045, h * 0.4, t.fg);
      figures.forEach((f, i) => { const [x, y] = [pad + (i % 2) * (room / 2), h * 0.4 + 130 + Math.floor(i / 2) * 150]; sans(fit(f.value, room / 2 - 24, 78)); put(f.value, x, y, t.fg); label(f.label, x, y + 34, room / 2 - 16); });
    } else {
      const figY = base - 96;
      row(pad, figY, w - pad * 2, 82, "center");
      const px = fit(card.name, w - pad * 2, h > w ? 128 : 84);
      const y = figY - 118;
      sans(px); put(card.name, w / 2, y, t.fg, "center");
      mono(23); put(over, w / 2, y - px * 0.86 - 12, t.mute, "center");
    }
    mono(19); put(site, flat ? pad : w / 2, base, t.mute, flat ? "left" : "center");
  } else if (style === "board") {
    const all = rowsOf(card);
    const [x0, x1] = [pad, flat ? w * 0.56 : w - pad];
    const high = flat ? 74 : 72;
    const space = Math.floor((h * (flat ? 0.5 : tall ? 0.42 : h > w ? 0.4 : 0.36)) / high) - 1;
    const shown = all.slice(-Math.max(1, Math.min(8, space)));
    const y0 = base - 40 - shown.length * high;
    cover(flat ? c.createLinearGradient(0, 0, w * 0.74, 0) : c.createLinearGradient(0, h, 0, h * 0.26), [[0, 0.97], [0.62, 0.92], [0.8, 0.62], [1, 0]]);
    signed(pad, top);
    mono(21); put(made, w - pad, top, t.mute, "right");
    const px = fit(card.name, x1 - x0, flat ? 116 : 124);
    const ny = y0 - 78;
    c.fillStyle = hue; c.fillRect(x0, ny - px - 28, 44, 7);
    mono(23); put(over, x0 + 60, ny - px - 18, t.fg);
    sans(px); put(card.name, x0 - px * 0.045, ny, t.fg);
    const room = x1 - x0;
    const at = [0, 0.2, 0.36, 0.52, 0.7, 1].map((v) => x0 + room * v);
    mono(19);
    ["Season", "Place", "Wins", "Podiums", "", "Points"].forEach((s, i) => put(s, i === 5 ? at[5] : at[i], y0 - 14, t.mute, i === 5 ? "right" : "left"));
    const best = Math.max(1, ...all.map((r) => r.points));
    shown.forEach((r, i) => {
      const y = y0 + i * high;
      line(x0, y, x1, y, a(t.fg, 0.2), 1.5);
      const title = r.done && r.place === 1;
      if (title) { c.fillStyle = a(hue, 0.2); c.fillRect(x0 - 12, y + 2, room + 24, high - 3); }
      c.fillStyle = title ? hue : a(hue, 0.75);
      c.fillRect(at[4], y + high / 2 - 4, (at[5] - at[4] - 110) * (r.points / best), 8);
      const by = y + high * 0.65;
      sans(36, 800); put(String(r.year), at[0], by, t.fg);
      sans(36, 850); put(r.place ? `P${r.place}` : "—", at[1], by, title ? (ink.paper ? "#7a5400" : "#ffcf5c") : t.fg);
      mono(30, 600); put(String(r.wins), at[2], by, r.wins ? t.fg : t.mute); put(String(r.podiums), at[3], by, r.podiums ? t.fg : t.mute); put(fmtPoints(r.points), at[5], by, t.fg, "right");
    });
    line(x0, base - 40, x1, base - 40, a(t.fg, 0.2), 1.5);
    const rest = all.length - shown.length;
    mono(19); put(site, x0, base, t.mute); put(rest ? `and ${rest} earlier` : `${card.races.length} races`, x1, base, t.mute, "right");
  } else if (style === "collector") {
    const [m, cut] = [tall ? 46 : 30, 56];
    const [fy, fh] = [tall ? 110 : m, h - (tall ? 260 : m * 2)];
    const frame = (d: number) => { const [x, y, r, b, k] = [m + d, fy + d, w - m - d, fy + fh - d, cut - d * 0.6]; c.beginPath(); c.moveTo(x + k, y); c.lineTo(r, y); c.lineTo(r, b - k); c.lineTo(r - k, b); c.lineTo(x, b); c.lineTo(x, y + k); c.closePath(); };
    cover(flat ? c.createLinearGradient(0, 0, w * 0.7, 0) : c.createLinearGradient(0, h, 0, h * 0.36), [[0, 0.98], [0.5, 0.9], [0.78, 0.5], [1, 0]]);
    // The edge has the light of the colour, brighter where it is cut.
    const g = c.createLinearGradient(m, fy, w - m, fy + fh);
    for (const [at, x] of [[0, 1], [0.22, 0.35], [0.5, 0.9], [0.78, 0.3], [1, 1]] as const) g.addColorStop(at, a(hue, x));
    c.save(); frame(0); c.rect(0, 0, w, h); c.fillStyle = t.ground; c.fill("evenodd"); c.restore();
    frame(0); c.strokeStyle = g; c.lineWidth = 7; c.stroke();
    frame(14); c.strokeStyle = a(t.fg, 0.28); c.lineWidth = 1.5; c.stroke();
    const [x0, x1] = [m + 52, flat ? w * 0.52 : w - m - 52];
    const foot = fy + fh - 52;
    signed(m + 78, fy + 66);
    mono(21); put(made, w - m - 48, fy + 64, t.mute, "right");
    const cell = [(x1 - x0) / Math.min(2, figures.length), 122] as const;
    const lines_ = Math.ceil(figures.length / 2);
    const y0 = foot - 34 - lines_ * cell[1];
    figures.forEach((f, i) => {
      const [x, y] = [x0 + (i % 2) * cell[0], y0 + Math.floor(i / 2) * cell[1]];
      c.fillStyle = a(hue, ink.paper ? 0.1 : 0.12); c.fillRect(x, y, cell[0] - 10, cell[1] - 10);
      c.fillStyle = hue; c.fillRect(x, y, 5, cell[1] - 10);
      const px = fit(f.value, cell[0] * 0.46, 70);
      sans(px); put(f.value, x + 24, y + 76, t.fg);
      const used = c.measureText(f.value).width;
      label(f.label, x + 24 + used + 16, y + 52, cell[0] - used - 66);
    });
    const px = fit(card.name, x1 - x0, flat ? 112 : 128);
    sans(px); put(card.name, x0 - px * 0.045, y0 - 36, t.fg);
    c.fillStyle = hue; c.fillRect(x0, y0 - 36 - px - 24, 44, 7);
    mono(23); put(over, x0 + 60, y0 - 36 - px - 14, t.fg);
    mono(19); put(site, x0, foot, t.mute); put(`${card.records.toLocaleString("en-GB")} records`, x1, foot, t.mute, "right");
  } else if (style === "ticket") {
    // The stub: below on a high card, to the right on a wide one, behind a row of holes.
    const s = flat ? { x: w * 0.68, y: 0, w: w * 0.32, h } : { x: 0, y: h * (tall ? 0.6 : h > w ? 0.6 : 0.56), w, h: h - h * (tall ? 0.6 : h > w ? 0.6 : 0.56) };
    cover(c.createLinearGradient(0, 0, 0, 220), [[0, 0.8], [1, 0]]);
    c.fillStyle = hue; c.fillRect(s.x, s.y, s.w, s.h);
    const on = (() => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hue.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.19 ? "#0a0508" : "#ffffff"; })();
    c.fillStyle = t.ground;
    const holes = flat ? Math.floor(h / 40) : Math.floor(w / 40);
    for (let i = 0; i <= holes; i++) { c.beginPath(); c.arc(flat ? s.x : (i + 0.5) * (w / holes), flat ? (i + 0.5) * (h / holes) : s.y, 9, 0, Math.PI * 2); c.fill(); }
    signed(pad, top);
    if (!flat) { mono(21); put(made, w - pad, top, t.mute, "right"); }
    const [x0, x1] = [s.x + (flat ? 60 : pad), s.x + s.w - (flat ? 56 : pad)];
    const end = flat ? h - 64 : base;
    let y = s.y + (flat ? 120 : 84);
    mono(22, 600); put(over, x0, y, on);
    const px = fit(card.name, x1 - x0, flat ? 96 : h > w ? 132 : 88);
    y += px * 0.95 + 6; sans(px); put(card.name, x0 - px * 0.045, y, on);
    if (flat) figures.forEach((f, i) => { const fy = y + 110 + i * 104; sans(58); put(f.value, x0, fy, on); const used = c.measureText(f.value).width; wide(false); c.font = `500 22px ${ink.sans}`; put(f.label.length > 26 ? `${f.label.slice(0, 25)}…` : f.label, x0 + used + 18, fy - 6, on); });
    else { const each = (x1 - x0) / figures.length; const size = Math.min(72, ...figures.map((f) => fit(f.value, each - 24, 72))); figures.forEach((f, i) => { sans(size); put(f.value, x0 + each * i, y + 98, on); wide(false); c.font = `500 20px ${ink.sans}`; let l = f.label; while (l.length > 4 && c.measureText(l).width > each - 14) l = `${l.slice(0, -2).trimEnd()}…`; put(l, x0 + each * i, y + 130, on); }); }
    // The code: one bar for each race, as thick as its points; a win reaches further down.
    const codeH = flat ? 110 : h > w ? 104 : 46;
    const cy = end - 34 - codeH;
    const total = card.races.reduce((n, r) => n + 1.2 + r.points / 6, 0);
    const unit = (x1 - x0) / total;
    let at = x0;
    c.fillStyle = on;
    for (const r of card.races) { const thick = 1.2 + r.points / 6; c.globalAlpha = r.points > 0 ? 1 : 0.55; c.fillRect(at, cy, Math.max(0.8, thick * unit * 0.62), codeH - (r.places[0] === 1 ? 0 : 14)); at += thick * unit; }
    c.globalAlpha = 1;
    mono(18, 600); put(site, x0, end, on); put(flat ? "" : `${card.races.length} races`, x1, end, on, "right");
  } else {
    cover(c.createLinearGradient(0, h, 0, h * 0.72), [[0, 0.86], [0.5, 0.6], [1, 0]]);
    signed(pad, top);
    const px = fit(card.name, w * 0.6, 54);
    c.fillStyle = hue; c.fillRect(pad, base - px * 0.72, 7, px * 0.74);
    sans(px); put(card.name, pad + 24, base, t.fg);
    mono(20); put(yearsOf(card), w - pad, base - 30, t.fg, "right"); put(site, w - pad, base, t.mute, "right");
  }
  c.restore();
}
