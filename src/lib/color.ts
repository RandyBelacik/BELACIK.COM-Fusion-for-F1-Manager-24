/**
 * Colour helpers for team colours. The application is dark by default and light by choice, the public site light.
 * Distance maths (OKLab, Machado 2009 colour-vision simulation) follows the data-visualisation method
 * documented in docs/archive/design/team/05-dataviz.md.
 */

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = (rgb: number[]) => `#${rgb.map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, "0")).join("")}`;
const s2lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((c) => s2lin(c / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a) ?? 0, luminance(b) ?? 0];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const mixHex = (hex: string, to: string, t: number) => {
  const [a, b] = [hexToRgb(hex)!, hexToRgb(to)!];
  return toHex(a.map((c, i) => c + (b[i] - c) * t));
};
/** The nearest shade of a colour that reaches `min`:1 on a surface, moving towards ink or white. */
export function readableOn(hex: string, surface: string, min = 3): string {
  const to = (luminance(surface) ?? 0) > 0.18 ? "#120e14" : "#ffffff";
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mixHex(hex, to, t);
    if (contrast(c, surface) >= min) return c;
  }
  return to;
}

/** A team colour that stays visible on paper: pale liveries are darkened until they reach 3:1 on white. */
export function onLight(hex: string | null | undefined, fallback = "#665c66"): string {
  return hex && luminance(hex) != null ? readableOn(hex, "#ffffff") : fallback;
}

/**
 * A team colour that stays visible on the dark workspace: dark liveries (navy, black, deep green) are
 * lightened towards white until they reach about 3:1 against the panel colour.
 */
export function onDark(hex: string | null | undefined, fallback = "#b4bcc7"): string {
  if (!hex) return fallback;
  const l = luminance(hex);
  if (l == null) return fallback;
  if (l > 0.14) return hex;
  const [r, g, b] = hexToRgb(hex)!;
  return toHex([r, g, b].map((c) => c * 0.4 + 255 * 0.6));
}

/**
 * Team colour for CSS: readable on the surface it stands on, dark or light. A value that already is CSS (a chart colour
 * from seriesCss) stays as it is. For SVG attributes use onDark or onLight.
 */
export const teamColor = (hex: string | null | undefined): string => (hex && !hex.startsWith("#") ? hex : `light-dark(${onLight(hex)}, ${onDark(hex)})`);

/** Text on a filled team colour: whichever of ink and white contrasts more. */
export const inkOn = (hex: string): "#0a0508" | "#ffffff" => ((luminance(hex) ?? 0) > 0.19 ? "#0a0508" : "#ffffff");

/** The same hue, lighter: used for the second driver of a team so teammates stay related but distinct. */
export function lighter(hex: string, amount = 0.35): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return toHex(rgb.map((c) => c + (255 - c) * amount));
}

// --- Perceptual distance (OKLab ΔE × 100), with protan/deutan simulation --------------------------------

const MACHADO = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
} as const;

function linRgb(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex) ?? [0, 0, 0];
  return [s2lin(r / 255), s2lin(g / 255), s2lin(b / 255)];
}

function oklab([r, g, b]: [number, number, number]): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function simulate(rgb: [number, number, number], kind: keyof typeof MACHADO): [number, number, number] {
  const M = MACHADO[kind];
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return [0, 1, 2].map((i) => clamp(M[i][0] * rgb[0] + M[i][1] * rgb[1] + M[i][2] * rgb[2])) as [number, number, number];
}

/** OKLab distance × 100 under normal vision, or simulated protanopia/deuteranopia. */
export function deltaE(a: string, b: string, kind?: keyof typeof MACHADO): number {
  const la = linRgb(a);
  const lb = linRgb(b);
  const pa = oklab(kind ? simulate(la, kind) : la);
  const pb = oklab(kind ? simulate(lb, kind) : lb);
  return 100 * Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
}

/** Floors from the data-visualisation method: normal vision 15, colour-vision deficiency 8. */
export const DELTA_E_FLOOR = { normal: 15, cvd: 8 } as const;

export function colorsClash(a: string, b: string): boolean {
  return deltaE(a, b) < DELTA_E_FLOOR.normal || deltaE(a, b, "protan") < DELTA_E_FLOOR.cvd || deltaE(a, b, "deutan") < DELTA_E_FLOOR.cvd;
}

export type SeriesEntity = { color: string | null | undefined; team?: string | number | null };

/**
 * Colours for a set of chart series, in the order they were chosen. Each entrant keeps its team colour as long as it can
 * be told apart from the ones before it (also with protan or deutan vision). A teammate, or a team that looks too much
 * like an earlier one, takes the palette colour farthest from all colours in the chart. Choosing one more
 * entrant therefore never recolours the others. `fallback` is true when someone does not have the team colour.
 */
export function resolveSeriesColors(entities: SeriesEntity[], palette: readonly string[]): { colors: string[]; fallback: boolean; reason: "clash" | "teammates" | null } {
  const own = entities.map((e) => (e.color ? onDark(e.color) : null));
  const colors: string[] = [];
  let reason: "clash" | "teammates" | null = null;
  entities.forEach((e, i) => {
    const mate = e.team != null && entities.findIndex((x) => x.team === e.team) < i;
    const free = (c: string, others: (string | null)[]) => others.every((o) => o == null || !colorsClash(c, o));
    if (own[i] && !mate && free(own[i]!, colors)) return colors.push(own[i]!);
    reason ??= mate ? "teammates" : "clash";
    // The palette colour farthest from everything drawn and from every team in the chart, so no line borrows an identity.
    const far = (c: string) => Math.min(...[...colors, ...own].flatMap((o) => (o == null || o === c ? [] : [deltaE(c, o), 2 * deltaE(c, o, "protan"), 2 * deltaE(c, o, "deutan")])), 100);
    const spare = palette.filter((c) => !colors.includes(c)).sort((a, b) => far(b) - far(a));
    return colors.push(spare[0] ?? lighter(own[i] ?? palette[i % palette.length]));
  });
  return { colors, fallback: reason != null, reason };
}

/** Step 1 (lowest) to 5 (highest) of the sequential table shading; none when all values are equal. */
export const heatOf = (v: number, lo: number, hi: number): number | undefined => (hi > lo ? 1 + Math.min(4, Math.floor(((v - lo) / (hi - lo)) * 5)) : undefined);
