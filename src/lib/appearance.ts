/**
 * How the application looks for one person: kept in this browser only. The choices become attributes on <html>, set by a
 * small script before the first paint, so a reload never flashes the other look and no page has to be dynamic.
 */
export type Look = "dark" | "light" | "system";
export type Accent = "plasma" | "cyan" | "green" | "amber" | "coral" | "blue";
export type Density = "compact" | "default" | "comfortable";
export type Motion = "system" | "off";
/** `slim`: icons, with the words while the pointer is on the menu. */
export type Rail = "slim" | "wide";
/** How much the pictures shine: `calm` keeps the colours of bright places, `full` lets them burn out to white. */
export type Shine = "calm" | "full";
export type Appearance = { look: Look; accent: Accent; motion: Motion; rail: Rail; /** Whether the Core stands behind the pages. */ behind: "on" | "off"; shine: Shine };

export const APPEARANCE_KEY = "fusion:appearance";
/** Row height of every table. Shared with the button in the table toolbar. */
export const DENSITY_KEY = "grid:density";
/** Whether records from before the career are shown beside those of the career. One switch for every page and the Core. */
export const BEFORE_KEY = "fusion:before";
export const parseBefore = (raw: unknown, fallback: boolean) => (typeof raw === "boolean" ? raw : fallback);
export const DEFAULT_APPEARANCE: Appearance = { look: "dark", accent: "plasma", motion: "system", rail: "slim", behind: "on", shine: "calm" };

export const LOOKS: Look[] = ["dark", "light", "system"];
export const ACCENTS: { id: Accent; label: string; dark: string; light: string }[] = [
  { id: "plasma", label: "Plasma", dark: "#ff4a8d", light: "#bf1650" },
  { id: "cyan", label: "Cyan", dark: "#58c7e0", light: "#0d6f86" },
  { id: "blue", label: "Blue", dark: "#82b1ff", light: "#1f5fc4" },
  { id: "green", label: "Green", dark: "#6fcf83", light: "#23743a" },
  { id: "amber", label: "Amber", dark: "#f0b34a", light: "#8a5a00" },
  { id: "coral", label: "Coral", dark: "#ff9478", light: "#b23c1c" },
];
export const DENSITIES: Density[] = ["compact", "default", "comfortable"];

const pick = <T extends string>(v: unknown, all: readonly T[], fallback: T): T => (all.includes(v as T) ? (v as T) : fallback);

export function parseAppearance(raw: unknown, fallback: Appearance = DEFAULT_APPEARANCE): Appearance {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    look: pick(r.look, LOOKS, fallback.look),
    accent: pick(r.accent, ACCENTS.map((a) => a.id), fallback.accent),
    motion: pick(r.motion, ["system", "off"] as const, fallback.motion),
    rail: pick(r.rail, ["slim", "wide"] as const, fallback.rail),
    behind: pick(r.behind, ["on", "off"] as const, fallback.behind),
    shine: pick(r.shine, ["calm", "full"] as const, fallback.shine),
  };
}
/** Whether the pictures may shine as far as they can. Only in the browser. */
export const shinesFull = () => {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return false;
  // Asked many times in every frame, so it is read once and again only when it changes.
  if (full === null) {
    const read = () => { full = document.documentElement.dataset.shine === "full"; };
    read();
    new MutationObserver(read).observe(document.documentElement, { attributes: true, attributeFilter: ["data-shine"] });
  }
  return full === true;
};
let full: boolean | null = null;
export const parseDensity = (raw: unknown, fallback: Density = "default"): Density => pick(raw, DENSITIES, fallback);

/** Runs before the first paint and again whenever a choice changes. Self-contained, because its source is inlined. */
export function applyAppearance(appearanceKey: string, densityKey: string, beforeKey: string) {
  const read = (k: string) => {
    try {
      return JSON.parse(localStorage.getItem(k) || "null");
    } catch {
      return null;
    }
  };
  const a = read(appearanceKey) || {};
  const d = read(densityKey);
  const h = document.documentElement;
  const light = a.look === "light" || (a.look === "system" && matchMedia("(prefers-color-scheme: light)").matches);
  h.dataset.look = light ? "light" : "dark";
  if (["cyan", "green", "amber", "coral", "blue"].includes(a.accent)) h.dataset.accent = a.accent;
  else delete h.dataset.accent;
  if (a.motion === "off") h.dataset.motion = "off";
  else delete h.dataset.motion;
  if (a.rail === "wide") h.dataset.rail = "wide";
  else delete h.dataset.rail;
  if (a.shine === "full") h.dataset.shine = "full";
  else delete h.dataset.shine;
  if (d === "compact" || d === "comfortable") h.dataset.density = d;
  else delete h.dataset.density;
  if (read(beforeKey) === false) h.dataset.before = "off";
  else delete h.dataset.before;
}
