"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BoxplotChart, LineChart, ScatterChart } from "echarts/charts";
import {
  AxisPointerComponent,
  DataZoomComponent,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";
import { SERIES_COLORS, SERIES_COLORS_PRINT } from "./palette";

echarts.use([
  LineChart,
  ScatterChart,
  BoxplotChart,
  AxisPointerComponent,
  MarkAreaComponent,
  TitleComponent,
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  MarkLineComponent,
  SVGRenderer,
]);

/**
 * Shared chart styling for the dark workspace (values match the CSS tokens in globals.css; ECharts writes
 * colours into SVG attributes, where CSS variables do not resolve, so they are literal here).
 */
export const chartTheme = {
  text: "#b4bcc7",
  muted: "#97a1ae",
  ink: "#e6e9ed",
  line: "#242b34",
  axis: "#3f4956",
  zero: "#56606d",
  dimmed: "#56606d",
  pointer: "#6c7787",
  tooltipBg: "#242b34",
  tooltipBorder: "#3f4956",
  font: "var(--font-sans)",
  mono: "var(--font-mono)",
};

/** Paper versions of the screen colours; charts are redrawn with them while the page prints. */
const PRINT: Record<string, string> = {
  "#b4bcc7": "#4a5360",
  "#97a1ae": "#5f6875",
  "#e6e9ed": "#14181d",
  "#242b34": "#dde1e6",
  "#3f4956": "#c5cbd3",
  "#56606d": "#b3bac4",
  "#6c7787": "#7f8894",
  ...Object.fromEntries(SERIES_COLORS.map((c, i) => [c, SERIES_COLORS_PRINT[i]])),
};
function toPrint(v: unknown): unknown {
  if (typeof v === "string") return PRINT[v] ?? v;
  if (Array.isArray(v)) return v.map(toPrint);
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toPrint(x)]));
  return v;
}

export { SERIES_COLORS };

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function baseOption(): EChartsCoreOption {
  return {
    backgroundColor: "transparent",
    textStyle: {
      color: chartTheme.text,
      fontFamily: chartTheme.font,
      fontSize: 11,
    },
    animation: !reducedMotion(),
    animationDuration: 300,
    animationEasing: "cubicOut",
    tooltip: {
      backgroundColor: chartTheme.tooltipBg,
      borderColor: chartTheme.tooltipBorder,
      borderWidth: 1,
      padding: [8, 10],
      textStyle: {
        color: chartTheme.ink,
        fontSize: 12,
        fontFamily: chartTheme.font,
      },
      extraCssText: "border-radius:4px;box-shadow:0 12px 28px -10px rgba(0,0,0,.6);",
      axisPointer: { lineStyle: { color: chartTheme.pointer, type: "solid" as const }, crossStyle: { color: chartTheme.pointer } },
    },
    grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
  };
}

export function axisStyle(name?: string) {
  return {
    name,
    nameLocation: "end" as const,
    nameGap: 10,
    nameTextStyle: { color: chartTheme.muted, fontSize: 11, align: "left" as const },
    axisLine: { lineStyle: { color: chartTheme.axis } },
    axisTick: { show: false },
    axisLabel: {
      color: chartTheme.text,
      fontSize: 11,
      fontFamily: chartTheme.font,
    },
    splitLine: {
      lineStyle: { color: chartTheme.line, type: "solid" as const },
    },
  };
}

export type EChartInstance = echarts.ECharts;

export function EChart({
  option,
  height = 300,
  ariaLabel,
  onInit,
}: {
  option: EChartsCoreOption;
  height?: number;
  ariaLabel: string;
  /** Called once with the instance (for event listeners); the instance is disposed on unmount. */
  onInit?: (chart: echarts.ECharts) => void;
}) {
  const initRef = useRef(onInit);
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const instance = echarts.init(ref.current, undefined, { renderer: "svg" });
    chart.current = instance;
    initRef.current?.(instance);
    const ro = new ResizeObserver(() => instance.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true });
    const before = () => chart.current?.setOption({ ...(toPrint(option) as EChartsCoreOption), animation: false }, { notMerge: true });
    const after = () => chart.current?.setOption(option, { notMerge: true });
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, [option]);

  return <div ref={ref} role="img" aria-label={ariaLabel} style={{ height, width: "100%" }} />;
}
