/**
 * Colour helpers for team colours. The application is dark (graphite panels, #1c2128), the public site light.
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

/**
 * A team colour that stays visible on a white surface: very light colours (white or pale liveries)
 * are darkened towards grey, everything else is returned unchanged.
 */
export function onLight(hex: string | null | undefined, fallback = "#5f6875"): string {
  if (!hex) return fallback;
  const l = luminance(hex);
  if (l == null) return fallback;
  if (l < 0.62) return hex;
  const [r, g, b] = hexToRgb(hex)!;
  const mix = (c: number, t: number) => c * 0.45 + t * 0.55;
  return toHex([mix(r, 0x5f), mix(g, 0x68), mix(b, 0x75)]);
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

/** Team colour for the application surface (dark). One place to change if the app surface changes. */
export const teamColor = onDark;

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
 * Colours for a set of chart series. Team colours are used when every pair of different teams stays
 * distinguishable (including for protan/deutan vision); otherwise the whole chart switches to the validated
 * categorical palette, in entity order, and `fallback` is true so the chart can say so. Teammates also switch
 * the chart to the palette when it has a colour for every series (a lighter tint of one hue is too weak to compare
 * two series); only in crowded charts (more series than palette colours) do teammates keep the hue, the second lighter.
 */
export function resolveSeriesColors(
  entities: SeriesEntity[],
  palette: readonly string[],
): { colors: string[]; fallback: boolean; reason: "clash" | "teammates" | null } {
  const base = entities.map((e) => teamColor(e.color));
  const teamOf = entities.map((e, i) => e.team ?? `#${i}`);
  const firstIndex = new Map<string | number, number>();
  teamOf.forEach((t, i) => firstIndex.has(t) || firstIndex.set(t, i));
  const leaders = [...firstIndex.values()];
  let clash = entities.some((e) => !e.color);
  for (let i = 0; i < leaders.length && !clash; i++)
    for (let j = i + 1; j < leaders.length && !clash; j++) clash = colorsClash(base[leaders[i]], base[leaders[j]]);
  const paletteFor = (reason: "clash" | "teammates") => ({ colors: entities.map((_, i) => palette[i % palette.length]), fallback: true, reason });
  if (clash) return paletteFor("clash");
  if (leaders.length < entities.length && entities.length <= palette.length) return paletteFor("teammates");
  return { colors: base.map((c, i) => (firstIndex.get(teamOf[i]) === i ? c : lighter(c))), fallback: false, reason: null };
}

/** Step 1 (lowest) to 5 (highest) of the sequential table shading; none when all values are equal. */
export const heatOf = (v: number, lo: number, hi: number): number | undefined => (hi > lo ? 1 + Math.min(4, Math.floor(((v - lo) / (hi - lo)) * 5)) : undefined);
