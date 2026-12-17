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
  text: "#514c47",
  muted: "#6f6964",
  line: "#e4e1dd",
  tooltipBg: "#ffffff",
  font: "var(--font-geist-sans), system-ui, sans-serif",
  mono: "var(--font-geist-mono), ui-monospace, monospace",
};

/** Fallback series palette for entrants without a team colour. */
/** Oracle Redwood data-visualisation palette (--oj-palette-dvt-rgb-1..12). */
export const SERIES_COLORS = ["#245d63", "#d7790f", "#31a09c", "#4e4137", "#699e61", "#b47282", "#83401e", "#9e7fcc", "#a88e00", "#58316e", "#5999b5", "#317a45"];

export function baseOption(): EChartsCoreOption {
  return {
    backgroundColor: "transparent",
    textStyle: { color: chartTheme.text, fontFamily: chartTheme.font, fontSize: 11 },
    animationDuration: 400,
    tooltip: {
      backgroundColor: chartTheme.tooltipBg,
      borderColor: "#cfcac4",
      borderWidth: 1,
      padding: [8, 10],
      textStyle: { color: "#161513", fontSize: 12, fontFamily: chartTheme.font },
      extraCssText: "border-radius:4px;box-shadow:0 4px 8px rgba(0,0,0,.16);",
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
    axisLabel: { color: chartTheme.text, fontSize: 10, fontFamily: chartTheme.font },
    splitLine: { lineStyle: { color: chartTheme.line, type: "solid" as const } },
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
