"use client";

import { useMemo } from "react";
import { teamColor } from "@/lib/color";
import { axisStyle, baseOption, chartTheme, EChart, SERIES_COLORS } from "./echart";

/** Horizontal bars, one per entrant, in the order given. `unit` is appended to values. */
export function HBarChart({
  rows,
  ariaLabel,
  unit = "",
  digits = 0,
  min,
}: {
  rows: { label: string; value: number | null; color?: string | null }[];
  ariaLabel: string;
  unit?: string;
  digits?: number;
  min?: number;
}) {
  const option = useMemo(() => {
    const fmt = (v: number | null) => (v == null ? "—" : v.toFixed(digits) + unit);
    return {
      ...baseOption(),
      legend: { show: false },
      grid: { left: 8, right: 56, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...(baseOption().tooltip as object),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        valueFormatter: fmt,
      },
      xAxis: { type: "value", min, ...axisStyle() },
      yAxis: {
        type: "category",
        inverse: true,
        data: rows.map((r) => r.label),
        ...axisStyle(),
        splitLine: { show: false },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 14,
          data: rows.map((r) => ({
            value: r.value,
            itemStyle: {
              color: teamColor(r.color, SERIES_COLORS[0]),
              borderRadius: [0, 2, 2, 0],
            },
          })),
          label: {
            show: true,
            position: "right",
            color: chartTheme.ink,
            fontSize: 10,
            formatter: (p: { value: number | null }) => fmt(p.value),
          },
        },
      ],
    };
  }, [rows, unit, digits, min]);
  return <EChart option={option} height={Math.max(160, rows.length * 26 + 24)} ariaLabel={ariaLabel} />;
}
