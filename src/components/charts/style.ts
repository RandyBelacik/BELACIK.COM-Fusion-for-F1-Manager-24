import { CHART_DEFAULTS, type ChartPrefs } from "@/lib/chart-prefs";
import { FONT, type ChartTheme } from "./theme";

/*
 * Turns the look a person chose into ECharts options. Every chart builds its option from these three functions, so a
 * setting means the same everywhere. Pure, tested without a browser.
 */
export type ChartEnv = {
  theme: ChartTheme;
  prefs: ChartPrefs;
  height: number;
  /** Colour of a series: the person's own, else the given one adapted to the surface. */
  color: (hex: string, key?: string) => string;
  /** Drawn for a file: no slider, no animation. */
  exporting?: boolean;
  /** Animations allowed. */
  motion?: boolean;
};

export function baseOption({ theme, prefs, exporting, motion = true }: ChartEnv) {
  return {
    backgroundColor: "transparent",
    textStyle: { color: theme.text, fontFamily: FONT, fontSize: prefs.fontSize },
    // The pointer moves a cursor; it does not light up every line at that round.
    axisPointer: { triggerEmphasis: false },
    animation: motion && !exporting,
    // A chart is drawn once from left to right; what changes afterwards changes at once.
    animationDuration: 900,
    animationDurationUpdate: 240,
    animationEasing: "cubicInOut" as const,
    animationEasingUpdate: "cubicOut" as const,
    tooltip: {
      show: prefs.tooltip !== "off" && !exporting,
      trigger: prefs.tooltip === "item" ? ("item" as const) : ("axis" as const),
      confine: true,
      transitionDuration: 0,
      backgroundColor: theme.tooltipBg,
      borderColor: theme.tooltipBorder,
      borderWidth: 1,
      padding: [8, 10],
      textStyle: { color: theme.ink, fontSize: 12, fontFamily: FONT },
      extraCssText: "border-radius:3px;box-shadow:0 12px 28px -10px rgba(0,0,0,.5);",
      axisPointer: { type: "line" as const, lineStyle: { color: theme.pointer, type: "solid" as const, width: 1 } },
    },
  };
}

export function axisStyle({ theme, prefs }: ChartEnv, dim: "x" | "y") {
  const on = dim === "x" ? prefs.xAxis : prefs.yAxis;
  return {
    axisLine: { show: on && dim === "x", lineStyle: { color: theme.axis } },
    axisTick: { show: false },
    axisLabel: { show: on && prefs.axisLabels, color: theme.muted, fontSize: prefs.fontSize, fontFamily: FONT },
    splitLine: { show: prefs.grid && dim === "y", lineStyle: { color: prefs.gridColor ?? theme.line, type: prefs.gridStyle } },
  };
}

/** Which looks make sense for a set of values. A bar or area from zero needs values that count up from zero. */
export type ChartCaps = { step?: boolean; bar?: boolean; area?: boolean; /** Values can be printed at every point. */ labels?: boolean; zoom?: boolean };

/** One line (or its step or bar form) in the person's look. `context` lines stay thin and grey. */
export function lineSeries({ theme, prefs }: ChartEnv, caps: ChartCaps, opts: { color?: string; points?: number; onlyPoint?: (i: number) => boolean }) {
  const context = !opts.color;
  const color = opts.color ?? theme.dimmed;
  const bar = prefs.shape === "bar" && caps.bar && !context;
  const isolated = opts.onlyPoint;
  const size = prefs.points || opts.points === 1 ? prefs.pointSize : 0;
  // The lines that were chosen shine in the dark look, as those of the Core do.
  const glow = !context && theme.name === "dark" ? { shadowBlur: 18, shadowColor: `${color}c0` } : {};
  // A chart that shows a value only under the pointer needs a mark to point at.
  const marks = !context && (size > 0 || prefs.tooltip === "item");
  return {
    type: bar ? ("bar" as const) : ("line" as const),
    step: prefs.shape === "step" && caps.step ? ("end" as const) : undefined,
    connectNulls: false,
    silent: context,
    color,
    symbol: "circle",
    showSymbol: marks || !!isolated,
    symbolSize: isolated && !marks ? (_: unknown, p: { dataIndex: number }) => (isolated(p.dataIndex) ? 6 : 0) : marks ? size || CHART_DEFAULTS.pointSize : 6,
    lineStyle: { width: context ? 1 : prefs.lineWidth, type: context ? ("solid" as const) : prefs.lineStyle, opacity: context ? 0.75 : 1, ...glow },
    itemStyle: bar ? { opacity: Math.max(0.35, prefs.opacity / 100 + 0.5) } : undefined,
    areaStyle: prefs.area && caps.area && !context && !bar ? { opacity: prefs.opacity / 100 } : undefined,
    labelLayout: prefs.labels === "all" ? { hideOverlap: true } : undefined,
    label: prefs.labels === "all" && caps.labels && !context && !bar ? { show: marks, position: "top" as const, color: theme.text, fontSize: Math.max(10, prefs.fontSize - 1), fontFamily: FONT, textBorderColor: theme.surface, textBorderWidth: 3 } : undefined,
    z: context ? 1 : 3,
    emphasis: { focus: context ? undefined : ("series" as const), lineStyle: { width: (context ? 1 : prefs.lineWidth) + 1.25, color: context ? theme.ink : undefined }, areaStyle: undefined },
    blur: { lineStyle: { opacity: 0.25 } },
  };
}

/** The newest value of a line as a point of light, so that the eye finds where it stands now. */
export function headOf({ theme, prefs }: ChartEnv, color: string, values: readonly (number | null)[]) {
  const last = values.findLastIndex((v) => v != null);
  if (last < 0 || prefs.shape === "bar") return undefined;
  const size = prefs.lineWidth * 1.5 + 5;
  return {
    silent: true, animation: false, symbol: "circle", symbolSize: size, label: { show: false }, data: [{ coord: [last, values[last]!] as [number, number] }],
    itemStyle: theme.name === "dark" ? { color: "#ffffff", borderColor: color, borderWidth: 2, shadowBlur: 20, shadowColor: color } : { color: theme.surface, borderColor: color, borderWidth: 2.5 },
  };
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Rows of a tooltip: colour, name, value. Names come from a save, so they are escaped. */
export const tooltipRows = (rows: { color: string; name: string; value: string }[]) =>
  `<table>${rows
    .map((r) => `<tr><td style="padding-right:14px"><span style="display:inline-block;width:10px;height:3px;margin-right:6px;vertical-align:middle;background:${r.color}"></span>${escapeHtml(r.name)}</td><td style="text-align:right;font-variant-numeric:tabular-nums">${escapeHtml(r.value)}</td></tr>`)
    .join("")}</table>`;
