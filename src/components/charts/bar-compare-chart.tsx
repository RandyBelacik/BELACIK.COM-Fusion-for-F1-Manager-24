"use client";

import { resolveSeriesColors } from "@/lib/color";
import { useMemo } from "react";
import { axisStyle, baseOption, chartTheme, EChart, SERIES_COLORS } from "./echart";

/**
 * Grouped horizontal bars: one group per metric, one bar per entrant. Metrics with different units
 * should be drawn in separate charts; callers pass a single unit per chart.
 */
export function BarCompareChart({
  metrics,
  entrants,
  unit,
  height,
  ariaLabel,
}: {
  metrics: string[];
  entrants: {
    name: string;
    color?: string | null;
    values: (number | null)[];
  }[];
  unit?: string;
  height?: number;
  ariaLabel: string;
}) {
  const colors = useMemo(() => resolveSeriesColors(entrants.map((e) => ({ color: e.color, team: e.color ?? e.name })), SERIES_COLORS).colors, [entrants]);
  const option = useMemo(
    () => ({
      ...baseOption(),
      tooltip: {
        ...(baseOption().tooltip as object),
        trigger: "axis",
        axisPointer: {
          type: "shadow",
          shadowStyle: { color: "rgba(255,255,255,0.04)" },
        },
        valueFormatter: (v: number | null) => (v == null ? "n/a" : `${Number.isInteger(v) ? v : v.toFixed(2)}${unit ? ` ${unit}` : ""}`),
      },
      xAxis: { type: "value", ...axisStyle(unit) },
      yAxis: {
        type: "category",
        data: metrics,
        inverse: true,
        ...axisStyle(),
        axisLabel: {
          ...axisStyle().axisLabel,
          fontFamily: undefined,
          fontSize: 11,
        },
      },
      series: entrants.map((e, i) => ({
        name: e.name,
        type: "bar",
        data: e.values,
        barMaxWidth: 14,
        barGap: "20%",
        itemStyle: { borderRadius: [0, 2, 2, 0] },
        color: colors[i],
        label: {
          show: entrants.length <= 4,
          position: "right",
          color: chartTheme.ink,
          fontSize: 10,
          formatter: (p: { value: number | null }) => (p.value == null ? "n/a" : Number.isInteger(p.value) ? String(p.value) : p.value.toFixed(1)),
        },
      })),
    }),
    [metrics, entrants, unit, colors],
  );
  const h = height ?? Math.max(160, 48 + metrics.length * (18 + entrants.length * 14));
  return <EChart option={option} height={h} ariaLabel={ariaLabel} />;
}
