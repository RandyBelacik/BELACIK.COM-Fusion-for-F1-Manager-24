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
    surface: "#0b1114",
    text: "#b7c4c9",
    muted: "#93a4ac",
    ink: "#edf2f3",
    line: "#1d2a31",
    axis: "#425660",
    zero: "#708691",
    dimmed: "#5b6d76",
    pointer: "#edf2f3",
    tooltipBg: "#1a262c",
    tooltipBorder: "#425660",
    gold: "#e3b341",
    best: "#b9a3ff",
    neg: "#f2836f",
  },
  light: {
    name: "light",
    surface: "#ffffff",
    text: "#4a5360",
    muted: "#5f6875",
    ink: "#14181d",
    line: "#e4e7eb",
    axis: "#c5cbd3",
    zero: "#7f8894",
    dimmed: "#9ba4af",
    pointer: "#14181d",
    tooltipBg: "#ffffff",
    tooltipBorder: "#c5cbd3",
    gold: "#8a6a00",
    best: "#6a3fc8",
    neg: "#c2341f",
  },
};

export const FONT = "var(--font-sans)";
export const MONO = "var(--font-mono)";
