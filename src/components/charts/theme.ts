/**
 * Chart colours as literal hex, because ECharts writes them into SVG attributes where CSS variables do not resolve. The
 * values equal the tokens in globals.css. No ECharts import here, so server components may use this file.
 */
export type ChartTheme = {
  name: "dark" | "light";
  /** What the chart stands on; also the fill of hollow marks. */
  surface: string;
  text: string;
  muted: string;
  ink: string;
  line: string;
  axis: string;
  zero: string;
  dimmed: string;
  pointer: string;
  tooltipBg: string;
  tooltipBorder: string;
  gold: string;
  best: string;
  neg: string;
};

export const CHART_THEMES: Record<"dark" | "light", ChartTheme> = {
  dark: {
    name: "dark",
    surface: "#07060a",
    text: "#c6bbcb",
    muted: "#9d91a4",
    ink: "#f5eff6",
    line: "#1d1725",
    axis: "#453a53",
    zero: "#7f718f",
    dimmed: "#5f536b",
    pointer: "#f5eff6",
    tooltipBg: "#18131f",
    tooltipBorder: "#453a53",
    gold: "#e3b341",
    best: "#b9a3ff",
    neg: "#ff7350",
  },
  light: {
    name: "light",
    surface: "#fbfaf8",
    text: "#4a414b",
    muted: "#665c66",
    ink: "#120e14",
    line: "#e6e1db",
    axis: "#bdb4ae",
    zero: "#83797c",
    dimmed: "#a2989c",
    pointer: "#120e14",
    tooltipBg: "#fbfaf8",
    tooltipBorder: "#bdb4ae",
    gold: "#8a6a00",
    best: "#6a3fc8",
    neg: "#b52f1b",
  },
};

export const FONT = "var(--font-sans)";
export const MONO = "var(--font-mono)";
