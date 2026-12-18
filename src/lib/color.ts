/** Colour helpers for team colours on the light theme. */

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * A team colour that stays visible on a white surface: very light colours (white or pale liveries)
 * are darkened towards warm grey, everything else is returned unchanged.
 */
export function onLight(hex: string | null | undefined, fallback = "#6f6964"): string {
  if (!hex) return fallback;
  const l = luminance(hex);
  if (l == null) return fallback;
  if (l < 0.62) return hex;
  const [r, g, b] = hexToRgb(hex)!;
  const mix = (c: number, t: number) => Math.round(c * 0.45 + t * 0.55);
  return `#${[mix(r, 0x6f), mix(g, 0x69), mix(b, 0x64)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A team colour that stays visible on the dark analysis console: very dark liveries are lightened
 * towards white, everything else is returned unchanged.
 */
export function onDark(hex: string | null | undefined, fallback = "#d8d3cd"): string {
  if (!hex) return fallback;
  const l = luminance(hex);
  if (l == null) return fallback;
  if (l > 0.12) return hex;
  const [r, g, b] = hexToRgb(hex)!;
  const mix = (c: number) => Math.round(c * 0.4 + 255 * 0.6);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
