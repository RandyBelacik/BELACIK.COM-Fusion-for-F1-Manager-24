"use client";

import { useMemo } from "react";
import { resolveSeriesColors } from "@/lib/color";
import { baseOption, chartTheme, EChart, SERIES_COLORS } from "./echart";

/** Attribute profile of one or more people on a 0–max scale. */
export function RatingsRadar({
  indicators,
  series,
  ariaLabel,
  height = 280,
}: {
  indicators: { name: string; max: number }[];
  series: { name: string; color?: string | null; values: number[] }[];
  ariaLabel: string;
  height?: number;
}) {
  const colors = useMemo(() => resolveSeriesColors(series.map((s) => ({ color: s.color, team: s.color ?? s.name })), SERIES_COLORS).colors, [series]);
  const option = useMemo(
    () => ({
      ...baseOption(),
      legend: {
        ...(baseOption().legend as object),
        show: series.length > 1,
        bottom: 0,
        top: "auto",
      },
      tooltip: { ...(baseOption().tooltip as object), trigger: "item" },
      radar: {
        indicator: indicators,
        radius: "66%",
        center: ["50%", series.length > 1 ? "46%" : "52%"],
        splitNumber: 4,
        axisName: {
          color: chartTheme.text,
          fontSize: 11,
          fontFamily: chartTheme.font,
        },
        splitLine: { lineStyle: { color: chartTheme.line } },
        splitArea: { show: false },
        axisLine: { lineStyle: { color: chartTheme.line } },
      },
      series: [
        {
          type: "radar",
          symbolSize: 3,
          data: series.map((s, i) => {
            const color = colors[i];
            return {
              name: s.name,
              value: s.values,
              lineStyle: { color, width: 2 },
              itemStyle: { color },
              areaStyle: { color, opacity: 0.12 },
            };
          }),
        },
      ],
    }),
    [indicators, series, colors],
  );
  return <EChart option={option} height={height} ariaLabel={ariaLabel} />;
}
