"use client";

import { csvCell } from "@/lib/csv";
import { CHART_THEMES, type ChartTheme } from "./theme";

/*
 * Pictures of charts, made in the browser without a library: the chart is drawn again as SVG with a title and a legend,
 * its web fonts are put inside the file, and the browser paints it on a canvas. Nothing is uploaded.
 */
export type Ground = "dark" | "light" | "clear-dark" | "clear-light";
export const GROUNDS: { id: Ground; label: string }[] = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "clear-dark", label: "Transparent, for dark slides" },
  { id: "clear-light", label: "Transparent, for light slides" },
];
export const themeOf = (g: Ground): ChartTheme => CHART_THEMES[g.endsWith("dark") ? "dark" : "light"];
export const isClear = (g: Ground) => g.startsWith("clear");

/** `mark` is SVG drawn around 0,0 instead of the line of a series, for example the shape of an event. */
export type LegendItem = { name: string; color: string; mark?: string };
export type Sheet = { svg: string; width: number; height: number };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const FONT = "Archivo, ui-sans-serif, system-ui, sans-serif";

let ruler: CanvasRenderingContext2D | null = null;
function textWidth(s: string, font: string) {
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return s.length * 7;
  ruler.font = font;
  return ruler.measureText(s).width;
}

/** Puts title, subtitle and legend around a drawing. Every line is measured, so nothing is cut off. */
export function composeSheet({ body, title, subtitle, legend, theme, background, note }: { body: Sheet; title?: string; subtitle?: string; legend?: LegendItem[]; theme: ChartTheme; background: string | null; note?: string }): Sheet {
  const pad = 24;
  const width = body.width + pad * 2;
  const lines: string[] = [];
  let y = pad;
  const wrap = (text: string, font: string) => {
    const out: string[] = [];
    for (const word of text.split(" ")) {
      const next = out.length ? `${out[out.length - 1]} ${word}` : word;
      if (out.length && textWidth(next, font) <= body.width) out[out.length - 1] = next;
      else out.push(word);
    }
    return out;
  };
  if (title)
    for (const l of wrap(title, `700 18px Archivo`)) {
      y += 18;
      lines.push(`<text x="${pad}" y="${y}" font-size="18" font-weight="700" fill="${theme.ink}">${esc(l)}</text>`);
      y += 5;
    }
  if (subtitle)
    for (const l of wrap(subtitle, `400 12px Archivo`)) {
      y += 13;
      lines.push(`<text x="${pad}" y="${y}" font-size="12" fill="${theme.muted}">${esc(l)}</text>`);
      y += 3;
    }
  if (legend?.length) {
    y += 20;
    let x = pad;
    for (const l of legend) {
      const w = 22 + textWidth(l.name, "500 12px Archivo");
      if (x > pad && x + w > pad + body.width) {
        x = pad;
        y += 19;
      }
      lines.push(`${l.mark ? `<g transform="translate(${x + 7} ${y - 4})">${l.mark}</g>` : `<rect x="${x}" y="${y - 6}" width="14" height="3" fill="${l.color}"/>`}<text x="${x + 20}" y="${y}" font-size="12" font-weight="500" fill="${theme.text}">${esc(l.name)}</text>`);
      x += w + 18;
    }
  }
  if (lines.length) y += 14;
  const chartY = y;
  y += body.height;
  if (note) {
    y += 22;
    lines.push(`<text x="${pad}" y="${y}" font-size="11" fill="${theme.muted}">${esc(note)}</text>`);
  }
  const height = Math.ceil(y + pad);
  const inner = body.svg.replace(/<svg\b([^>]*)>/, (_, attrs: string) => `<svg x="${pad}" y="${chartY}" ${/viewBox/.test(attrs) ? attrs : `${attrs} viewBox="0 0 ${body.width} ${body.height}"`}>`);
  return {
    width,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}">${background ? `<rect width="100%" height="100%" fill="${background}"/>` : ""}${lines.join("")}${inner}</svg>`,
  };
}

const files = new Map<string, Promise<string>>();
const dataUrl = (url: string) => {
  const known = files.get(url);
  if (known) return known;
  const loading = fetch(url)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("font"))))
    .then((b) => new Promise<string>((ok, no) => Object.assign(new FileReader(), { onload: (e: ProgressEvent<FileReader>) => ok(e.target!.result as string), onerror: no }).readAsDataURL(b)));
  loading.catch(() => files.delete(url));
  files.set(url, loading);
  return loading;
};

/** Whether any character of the picture falls into a font file's range, so only needed files are embedded. */
function covers(range: string, codes: Set<number>) {
  if (!range) return true;
  return range.split(",").some((part) => {
    const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(part);
    if (!m) return true;
    const lo = parseInt(m[1].replaceAll("?", "0"), 16);
    const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replaceAll("?", "F"), 16);
    for (const c of codes) if (c >= lo && c <= hi) return true;
    return false;
  });
}

/** The page's own web fonts as `@font-face` rules with the files inside; a picture cannot load anything. */
async function fontCss(svg: string): Promise<string> {
  const codes = new Set([...svg].map((c) => c.codePointAt(0)!));
  const out: Promise<string>[] = [];
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const r of rules) {
      if (!(r instanceof CSSFontFaceRule)) continue;
      const get = (p: string) => r.style.getPropertyValue(p);
      const family = get("font-family").replace(/["']/g, "");
      const italic = get("font-style") === "italic";
      if (/fallback/i.test(family) || !svg.includes(family) || (italic && !svg.includes("italic")) || !covers(get("unicode-range"), codes)) continue;
      const src = /url\(["']?([^"')]+)["']?\)/.exec(get("src"))?.[1];
      if (!src) continue;
      out.push(
        dataUrl(new URL(src, sheet.href ?? location.href).href).then(
          (d) => `@font-face{font-family:"${family}";src:url(${d}) format("woff2");font-weight:${get("font-weight") || "400"};font-stretch:${get("font-stretch") || "normal"};font-style:${italic ? "italic" : "normal"};}`,
        ),
      );
    }
  }
  return (await Promise.all(out)).join("");
}

/** Whether a computed colour is visible. Only a fourth number is an opacity: `rgb(255, 128, 0)` is orange. */
export function visibleColor(c: string): boolean {
  if (!c || c === "transparent") return false;
  const alpha = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+%?)\s*\)$/.exec(c)?.[1] ?? /\/\s*([\d.]+%?)\s*\)$/.exec(c)?.[1];
  return alpha == null || parseFloat(alpha) > 0;
}

/**
 * Names what a picture is about when its title does not: a chart called "Round by round" on the page of a driver needs
 * the driver and the season once it stands alone.
 */
export function pageSubject(title: string, subtitle?: string): string | undefined {
  const heading = document.querySelector("h1");
  const copy = heading?.cloneNode(true) as HTMLElement | undefined;
  copy?.querySelectorAll("[data-badge]").forEach((b) => b.remove());
  const name = copy?.textContent?.replace(/\s+/g, " ").trim();
  const season = document.querySelector<HTMLElement>("[data-season-shown]")?.dataset.seasonShown;
  const parts: string[] = [];
  const said = () => [title, subtitle, ...parts].join(" ").toLowerCase();
  // "2028 championship" names a page, not a subject: only its season is worth repeating.
  if (name && !(season && name.includes(season)) && !said().includes(name.toLowerCase())) parts.push(name);
  if (season && !said().includes(season.toLowerCase())) parts.push(season);
  return parts.length ? parts.join(", ") : undefined;
}

/** Canvas sizes that every current browser accepts. */
export const MAX_SIDE = 16_000;
export const fits = (s: { width: number; height: number }, scale: number) => Math.max(s.width, s.height) * scale <= MAX_SIDE;

export async function toPng(sheet: Sheet, scale: number): Promise<Blob> {
  if (!fits(sheet, scale)) throw new Error("The picture would be too large. Choose a smaller size.");
  await document.fonts.ready;
  const svg = sheet.svg.replaceAll("var(--font-sans)", FONT).replaceAll("var(--font-mono)", "'JetBrains Mono', monospace");
  const css = await fontCss(svg);
  const full = svg
    .replace(/^<svg([^>]*) width="[\d.]+" height="[\d.]+"/, `<svg$1 width="${sheet.width * scale}" height="${sheet.height * scale}"`)
    .replace(/>/, `><style>${css}</style>`);
  const url = URL.createObjectURL(new Blob([full], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Safari paints embedded fonts only from the second frame on.
    await new Promise((r) => setTimeout(r, 60));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(sheet.width * scale), height: Math.round(sheet.height * scale) });
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot draw the picture.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("This browser cannot write the picture.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const fileName = (title: string) =>
  title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "chart";

/** The parts of a CSS list, split at commas outside of brackets. */
const parts = (css: string, at: RegExp = /,/) => {
  const out = [""];
  let deep = 0;
  for (const ch of css) {
    if (ch === "(") deep++;
    if (ch === ")") deep--;
    if (!deep && at.test(ch)) out.push(""); else out[out.length - 1] += ch;
  }
  return out.map((x) => x.trim()).filter(Boolean);
};

const SIDES: Record<string, number> = { "to top": 0, "to right": 90, "to bottom": 180, "to left": 270 };
/** The straight gradients of a computed `background-image`, the lowest first. The line of each is in pixels of the box. */
export function gradientsOf(css: string, box: { width: number; height: number }): { line: [number, number, number, number]; stops: [color: string, at: number][] }[] {
  return parts(css).reverse().flatMap((layer) => {
    const inside = /^linear-gradient\((.*)\)$/.exec(layer)?.[1];
    if (!inside) return [];
    const list = parts(inside);
    const turned = /^(-?[\d.]+)deg$/.exec(list[0])?.[1];
    const angle = turned != null ? +turned : SIDES[list[0]];
    if (angle != null) list.shift();
    else if (/^(to|in|from) /.test(list[0])) return [];
    const [sin, cos] = [Math.sin(((angle ?? 180) * Math.PI) / 180), Math.cos(((angle ?? 180) * Math.PI) / 180)];
    const long = Math.abs(box.width * sin) + Math.abs(box.height * cos);
    // A colour may have two places, between which it stays the same.
    const stops = list.flatMap((x): [string, number | null][] => {
      const [color, ...at] = parts(x, /\s/);
      return at.length ? at.map((v) => [color, v.endsWith("%") ? parseFloat(v) / 100 : long ? parseFloat(v) / long : 0]) : [[color, null]];
    });
    if (stops.length < 2 || stops.some(([, v]) => Number.isNaN(v))) return [];
    stops[0][1] ??= 0;
    stops[stops.length - 1][1] ??= 1;
    for (let i = 1; i < stops.length; i++) {
      if (stops[i][1] != null) continue;
      const next = stops.findIndex(([, v], j) => j > i && v != null);
      stops[i][1] = stops[i - 1][1]! + (stops[next][1]! - stops[i - 1][1]!) / (next - i + 1);
    }
    const [cx, cy, dx, dy] = [box.width / 2, box.height / 2, (sin * long) / 2, (-cos * long) / 2];
    return [{ line: [cx - dx, cy - dy, cx + dx, cy + dy], stops: stops as [string, number][] }];
  });
}

/**
 * Draws a chart made of HTML (bars, dots and text from the server) as SVG, from the positions the browser gave it. The
 * copy is laid out outside the application shell in the colours of the chosen ground.
 */
export function drawHtml(source: HTMLElement, ground: Ground, width: number): Sheet {
  const host = document.createElement("div");
  host.style.cssText = `position:absolute;left:-99999px;top:0;width:${width}px;color:var(--color-fg);font-family:var(--font-sans)`;
  if (ground.endsWith("dark")) host.dataset.theme = "dark";
  else host.style.colorScheme = "light";
  const copy = source.cloneNode(true) as HTMLElement;
  copy.removeAttribute("id");
  copy.style.setProperty("max-height", "none");
  copy.style.setProperty("overflow", "visible");
  // What grows into place on the page stands in the picture from the start.
  for (const e of [copy, ...copy.querySelectorAll<HTMLElement>("*")]) e.style?.setProperty("animation", "none", "important");
  host.append(copy);
  document.body.append(host);
  try {
    const at = host.getBoundingClientRect();
    const out: string[] = [];
    const seen = visibleColor;
    const visit = (el: Element) => {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || el.classList.contains("sr-only") || el.classList.contains("no-print")) return;
      const b = el.getBoundingClientRect();
      const [x, y] = [b.left - at.left, b.top - at.top];
      const bw = parseFloat(cs.borderTopWidth) || 0;
      const ring = bw > 0 && parseFloat(cs.borderLeftWidth) > 0;
      if ((seen(cs.backgroundColor) || ring) && b.width && b.height) {
        const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, b.width / 2, b.height / 2);
        const i = ring ? bw / 2 : 0;
        out.push(`<rect x="${x + i}" y="${y + i}" width="${Math.max(0, b.width - 2 * i)}" height="${Math.max(0, b.height - 2 * i)}" rx="${Math.max(0, r - i)}" fill="${seen(cs.backgroundColor) ? cs.backgroundColor : "none"}" opacity="${cs.opacity}"${ring ? ` stroke="${cs.borderTopColor}" stroke-width="${bw}"` : ""}/>`);
      }
      if (cs.backgroundImage !== "none" && cs.backgroundClip !== "text" && b.width && b.height) {
        for (const g of gradientsOf(cs.backgroundImage, b)) {
          const id = `g${out.length}`;
          const [x1, y1, x2, y2] = g.line.map((v, i) => v + (i % 2 ? y : x));
          out.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${g.stops.map(([c, v]) => `<stop offset="${v}" style="stop-color:${c}"/>`).join("")}</linearGradient><rect x="${x}" y="${y}" width="${b.width}" height="${b.height}" rx="${Math.min(parseFloat(cs.borderTopLeftRadius) || 0, b.width / 2, b.height / 2)}" fill="url(#${id})" opacity="${cs.opacity}"/>`);
        }
      }
      const under = parseFloat(cs.borderBottomWidth) || 0;
      if (!ring && under && seen(cs.borderBottomColor)) out.push(`<rect x="${x}" y="${y + b.height - under}" width="${b.width}" height="${under}" fill="${cs.borderBottomColor}"/>`);
      for (const n of el.childNodes) {
        if (n.nodeType === Node.ELEMENT_NODE) visit(n as Element);
        else if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
          const range = document.createRange();
          range.selectNodeContents(n);
          const t = range.getClientRects()[0];
          if (!t) continue;
          const size = parseFloat(cs.fontSize);
          // Baseline of a line box: middle plus a third of the font size is within half a pixel for Archivo.
          out.push(`<text x="${t.left - at.left}" y="${t.top - at.top + t.height / 2 + size * 0.35}" font-size="${size}" font-weight="${cs.fontWeight}" fill="${cs.color}" opacity="${cs.opacity}" style="${/mono/i.test(cs.fontFamily) ? "font-family:var(--font-mono);" : ""}font-variant-numeric:${cs.fontVariantNumeric};font-stretch:${cs.fontStretch}${cs.letterSpacing === "normal" ? "" : `;letter-spacing:${cs.letterSpacing}`}">${esc(n.textContent.trim())}</text>`);
        }
      }
    };
    visit(copy);
    const height = Math.ceil(copy.getBoundingClientRect().height);
    const w = Math.max(width, copy.scrollWidth);
    return { width: w, height, svg: `<svg width="${w}" height="${height}" viewBox="0 0 ${w} ${height}">${out.join("")}</svg>` };
  } finally {
    host.remove();
  }
}

export const toTsv = ({ head, rows }: { head: string[]; rows: (string | number | null)[][] }) => [head, ...rows].map((r) => r.map((c) => csvCell(c).replace(/^"|"$/g, "").replace(/[\t\n]/g, " ")).join("\t")).join("\n");
