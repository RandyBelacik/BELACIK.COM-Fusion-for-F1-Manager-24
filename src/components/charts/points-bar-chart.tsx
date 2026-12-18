"use client";

import { teamColor } from "@/lib/color";
import { useMemo } from "react";
import { axisStyle, baseOption, chartTheme, EChart, SERIES_COLORS } from "./echart";

/**
 * Points per round as bars (one entrant), used on driver and team profiles. A zero-point finish draws a
 * flat stub on the baseline; a round without a result draws a hollow marker, so the two are never confused.
 */
export function PointsPerRoundChart({
  labels,
  values,
  color,
  ariaLabel,
}: {
  labels: string[];
  values: (number | null)[];
  color?: string | null;
  ariaLabel: string;
}) {
  const option = useMemo(
    () => ({
      ...baseOption(),
      legend: { show: false },
      grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
      tooltip: {
        ...(baseOption().tooltip as object),
        trigger: "axis",
        formatter: (ps: { dataIndex: number }[]) => {
          const i = ps[0]?.dataIndex ?? 0;
          const v = values[i];
          return `${labels[i]}<br/>${v == null ? "No result" : `${v} pts`}`;
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        ...axisStyle(),
        splitLine: { show: false },
      },
      // Every bar carries its value, so the y axis keeps only faint gridlines for scale.
      yAxis: { type: "value", minInterval: 1, ...axisStyle(), axisLabel: { show: false } },
      series: [
        {
          name: "Points",
          type: "bar",
          data: values,
          barMaxWidth: 12,
          itemStyle: { borderRadius: [1, 1, 0, 0] },
          label: {
            show: true,
            position: "top",
            color: chartTheme.ink,
            fontSize: 10,
            fontFamily: chartTheme.font,
            formatter: (p: { value: number | null }) => (p.value ? String(p.value) : ""),
          },
          color: color ? teamColor(color) : SERIES_COLORS[0],
        },
        {
          name: "Zero points",
          type: "scatter",
          data: values.map((v) => (v === 0 ? 0 : null)),
          symbol: "rect",
          symbolSize: [12, 2],
          color: color ? teamColor(color) : SERIES_COLORS[0],
          tooltip: { show: false },
        },
        {
          name: "No result",
          type: "scatter",
          data: values.map((v) => (v == null ? 0 : null)),
          symbol: "emptyCircle",
          symbolSize: 6,
          color: chartTheme.muted,
          tooltip: { show: false },
        },
      ],
    }),
    [labels, values, color],
  );
  return <EChart option={option} height={220} ariaLabel={ariaLabel} />;
}
