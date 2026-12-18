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

/**
 * Shared chart styling for the dark workspace (values match the CSS tokens in globals.css; ECharts writes
 * colours into SVG attributes, where CSS variables do not resolve, so they are literal here).
 */
export const chartTheme = {
  text: "#b4bcc7",
  muted: "#97a1ae",
  ink: "#e6e9ed",
  line: "#2b323c",
  axis: "#3c4552",
  zero: "#5b6472",
  dimmed: "#4a525e",
  pointer: "#6b7584",
  tooltipBg: "#232932",
  tooltipBorder: "#3c4552",
  font: "var(--font-sans)",
  mono: "var(--font-mono)",
};

import { SERIES_COLORS } from "./palette";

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
    legend: {
      textStyle: { color: chartTheme.text, fontSize: 11 },
      icon: "rect",
      itemWidth: 12,
      itemHeight: 2,
      left: 0,
      top: 0,
      type: "scroll",
      pageTextStyle: { color: chartTheme.text },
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
  }, [option]);

  return <div ref={ref} role="img" aria-label={ariaLabel} style={{ height, width: "100%" }} />;
}
