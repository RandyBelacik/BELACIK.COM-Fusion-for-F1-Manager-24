"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkLineComponent, SVGRenderer]);

/** Shared chart styling: matches the CSS tokens in globals.css. */
export const chartTheme = {
  text: "#8d9aaa",
  muted: "#5d6a79",
  line: "#1f2a37",
  tooltipBg: "#17212d",
  font: "var(--font-geist-sans), system-ui, sans-serif",
  mono: "var(--font-geist-mono), ui-monospace, monospace",
};

/** Fallback series palette for entrants without a team colour. */
export const SERIES_COLORS = ["#3685ff", "#42c8d5", "#e8b45c", "#ef626c", "#36c98f", "#9b7bff", "#f08a4b", "#c25b9a", "#d9d9d9", "#5ea3a3"];

export function baseOption(): EChartsCoreOption {
  return {
    backgroundColor: "transparent",
    textStyle: { color: chartTheme.text, fontFamily: chartTheme.font, fontSize: 11 },
    animationDuration: 400,
    tooltip: {
      backgroundColor: chartTheme.tooltipBg,
      borderColor: "#2b3846",
      borderWidth: 1,
      padding: [8, 10],
      textStyle: { color: "#f1f4f8", fontSize: 12, fontFamily: chartTheme.font },
      extraCssText: "border-radius:4px;box-shadow:0 8px 24px rgba(0,0,0,.4);",
    },
    legend: { textStyle: { color: chartTheme.text, fontSize: 11 }, icon: "roundRect", itemWidth: 10, itemHeight: 3, top: 0, type: "scroll", pageTextStyle: { color: chartTheme.text } },
    grid: { left: 8, right: 16, top: 48, bottom: 8, containLabel: true },
  };
}

export function axisStyle(name?: string) {
  return {
    name,
    nameTextStyle: { color: chartTheme.muted, fontSize: 10 },
    axisLine: { lineStyle: { color: chartTheme.line } },
    axisTick: { show: false },
    axisLabel: { color: chartTheme.text, fontSize: 10, fontFamily: chartTheme.mono },
    splitLine: { lineStyle: { color: chartTheme.line, type: "dashed" as const } },
  };
}

export function EChart({ option, height = 300, ariaLabel }: { option: EChartsCoreOption; height?: number; ariaLabel: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const instance = echarts.init(ref.current, undefined, { renderer: "svg" });
    chart.current = instance;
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
