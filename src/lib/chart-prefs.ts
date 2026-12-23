/**
 * How a person wants charts to look. Three layers, the later one wins: built-in, "all charts" (settings page), one
 * chart. Only differences are stored, so an unchanged value follows later releases. Kept in this browser.
 */
export type LineStyle = "solid" | "dashed" | "dotted";
export type Shape = "line" | "step" | "bar";
export type LegendPlace = "none" | "top" | "bottom" | "right";
export type DataLabels = "end" | "all" | "none";
export type TooltipMode = "axis" | "item" | "off";
export type ChartPrefs = {
  /** null follows the theme. */
  background: string | null;
  grid: boolean;
  gridColor: string | null;
  gridStyle: LineStyle;
  lineWidth: number;
  lineStyle: LineStyle;
  shape: Shape;
  points: boolean;
  pointSize: number;
  area: boolean;
  /** Of the area or bar fill, in percent. */
  opacity: number;
  legend: LegendPlace;
  xAxis: boolean;
  yAxis: boolean;
  axisLabels: boolean;
  labels: DataLabels;
  tooltip: TooltipMode;
  fontSize: number;
  /** null is the height the page gives it. */
  height: number | null;
};
export type ChartOverrides = Partial<ChartPrefs>;
export type SavedLook = { name: string; prefs: ChartOverrides };

export const CHART_DEFAULTS: ChartPrefs = {
  background: null,
  grid: true,
  gridColor: null,
  gridStyle: "solid",
  lineWidth: 2,
  lineStyle: "solid",
  shape: "line",
  points: false,
  pointSize: 6,
  area: false,
  opacity: 18,
  legend: "none",
  xAxis: true,
  yAxis: true,
  axisLabels: true,
  labels: "end",
  tooltip: "axis",
  fontSize: 11,
  height: null,
};
export const LIMITS = {
  lineWidth: { min: 1, max: 6, step: 0.5 },
  pointSize: { min: 3, max: 14, step: 1 },
  opacity: { min: 5, max: 90, step: 5 },
  fontSize: { min: 10, max: 18, step: 1 },
  height: { min: 200, max: 900, step: 20 },
} as const;
export const CHOICES = {
  gridStyle: ["solid", "dashed", "dotted"],
  lineStyle: ["solid", "dashed", "dotted"],
  shape: ["line", "step", "bar"],
  legend: ["none", "top", "bottom", "right"],
  labels: ["end", "all", "none"],
  tooltip: ["axis", "item", "off"],
} as const satisfies Partial<Record<keyof ChartPrefs, readonly string[]>>;

/** Starting points anyone can apply; every one can then be changed. */
export const BUILT_IN_LOOKS: SavedLook[] = [
  { name: "Standard", prefs: {} },
  { name: "Presentation", prefs: { lineWidth: 3.5, fontSize: 15, legend: "bottom", height: 480, gridStyle: "dotted" } },
  { name: "Every value", prefs: { points: true, pointSize: 7, labels: "all", lineWidth: 1.5 } },
  { name: "Quiet", prefs: { grid: false, yAxis: false, lineWidth: 2.5 } },
];
export const MAX_SAVED = 20;

export const DEFAULTS_KEY = "chart:defaults";
export const COLORS_KEY = "chart:colors";
export const SAVED_KEY = "chart:saved";
export const chartKey = (id: string) => `chart:look:${id}`;

const HEX = /^#[0-9a-f]{6}$/i;
/** `#abc`, `abc`, `#aabbcc` and `aabbcc` become `#aabbcc`; anything else null. */
export function parseHex(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(s)) s = [...s].map((c) => c + c).join("");
  return HEX.test(`#${s}`) ? `#${s}` : null;
}

/** Keeps known keys with valid values; stored data may come from another release or be edited by hand. */
export function parseOverrides(raw: unknown): ChartOverrides {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(CHART_DEFAULTS) as (keyof ChartPrefs)[]) {
    const v = r[k];
    if (v === undefined) continue;
    if (k === "background" || k === "gridColor") {
      const hex = parseHex(v);
      if (hex) out[k] = hex;
      else if (v === null) out[k] = null;
    } else if (k in LIMITS) {
      const { min, max } = LIMITS[k as keyof typeof LIMITS];
      if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.min(max, Math.max(min, v));
      else if (k === "height" && v === null) out[k] = null;
    } else if (k in CHOICES) {
      if ((CHOICES[k as keyof typeof CHOICES] as readonly unknown[]).includes(v)) out[k] = v;
    } else if (typeof v === "boolean") out[k] = v;
  }
  return out as ChartOverrides;
}

export const mergePrefs = (...layers: ChartOverrides[]): ChartPrefs => Object.assign({}, CHART_DEFAULTS, ...layers);
/** What differs from the layers below, which is all that is stored. */
export function diffPrefs(next: ChartPrefs, base: ChartPrefs): ChartOverrides {
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== base[k as keyof ChartPrefs])) as ChartOverrides;
}

/** Colour of one driver or constructor in every chart. */
export type EntityKey = `driver-${number}` | `team-${number}`;
export type EntityColors = Record<string, string>;
export function parseColors(raw: unknown): EntityColors {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([k, v]) => (/^(driver|team|title)-\d+$/.test(k) && parseHex(v) ? [[k, parseHex(v)!]] : [])));
}
export function parseSaved(raw: unknown): SavedLook[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => (x && typeof x.name === "string" && x.name.trim() ? [{ name: x.name.slice(0, 40), prefs: parseOverrides(x.prefs) }] : [])).slice(0, MAX_SAVED);
}

/** Look of the charts made of rows (bars, dots on a line), kept per chart like that of the drawn ones. */
export type RowPrefs = { color: string | null; mark: number; row: number; text: number };
export const ROW_DEFAULTS: RowPrefs = { color: null, mark: 1, row: 1, text: 1 };
export const ROW_LIMITS = { mark: { min: 0.4, max: 2, step: 0.1 }, row: { min: 0.8, max: 2, step: 0.1 }, text: { min: 0.8, max: 1.6, step: 0.1 } } as const;
export const rowKey = (id: string) => `chart:rows:${id}`;
export function parseRowPrefs(raw: unknown, base: RowPrefs): RowPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const within = (k: keyof typeof ROW_LIMITS) => (typeof r[k] === "number" && Number.isFinite(r[k]) ? Math.min(ROW_LIMITS[k].max, Math.max(ROW_LIMITS[k].min, r[k])) : base[k]);
  return { color: parseHex(r.color), mark: within("mark"), row: within("row"), text: within("text") };
}
