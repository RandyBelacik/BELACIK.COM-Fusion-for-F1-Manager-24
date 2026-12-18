"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, BoxplotChart, LineChart, RadarChart, ScatterChart } from "echarts/charts";
import {
  AxisPointerComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";

echarts.use([
  LineChart,
  BarChart,
  RadarChart,
  ScatterChart,
  BoxplotChart,
  RadarComponent,
  AxisPointerComponent,
  MarkAreaComponent,
  TitleComponent,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkLineComponent,
  SVGRenderer,
]);

/** Shared chart styling: matches the CSS tokens in globals.css. */
export const chartTheme = {
  text: "#514c47",
  muted: "#6f6964",
  line: "#e4e1dd",
  tooltipBg: "#ffffff",
  font: "var(--font-geist-sans), system-ui, sans-serif",
  mono: "var(--font-geist-mono), ui-monospace, monospace",
};

import { SERIES_COLORS } from "./palette";

export { SERIES_COLORS };

export function baseOption(): EChartsCoreOption {
  return {
    backgroundColor: "transparent",
    textStyle: {
      color: chartTheme.text,
      fontFamily: chartTheme.font,
      fontSize: 11,
    },
    animationDuration: 700,
    animationEasing: "cubicOut",
    tooltip: {
      backgroundColor: chartTheme.tooltipBg,
      borderColor: "#cfcac4",
      borderWidth: 1,
      padding: [8, 10],
      textStyle: {
        color: "#161513",
        fontSize: 12,
        fontFamily: chartTheme.font,
      },
      extraCssText: "border-radius:6px;box-shadow:0 2px 4px rgba(22,21,19,.06),0 16px 32px -12px rgba(22,21,19,.28);",
      axisPointer: { lineStyle: { color: "#9a938c", type: "dashed" as const }, crossStyle: { color: "#9a938c" } },
    },
    legend: {
      textStyle: { color: chartTheme.text, fontSize: 11 },
      icon: "roundRect",
      itemWidth: 10,
      itemHeight: 3,
      top: 0,
      type: "scroll",
      pageTextStyle: { color: chartTheme.text },
    },
    grid: { left: 8, right: 16, top: 48, bottom: 8, containLabel: true },
  };
}

export function axisStyle(name?: string) {
  return {
    name,
    nameTextStyle: { color: chartTheme.muted, fontSize: 10 },
    axisLine: { lineStyle: { color: chartTheme.line } },
    axisTick: { show: false },
    axisLabel: {
      color: chartTheme.text,
      fontSize: 10,
      fontFamily: chartTheme.font,
    },
    splitLine: {
      lineStyle: { color: chartTheme.line, type: [3, 3] as number[] },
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
  }, [option]);

  return <div ref={ref} role="img" aria-label={ariaLabel} style={{ height, width: "100%" }} />;
}
