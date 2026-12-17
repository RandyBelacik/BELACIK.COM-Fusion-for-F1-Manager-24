"use client";

import { onLight } from "@/lib/color";
import { useMemo } from "react";
import { axisStyle, baseOption, EChart } from "./echart";

/** Points per round as bars (one entrant), used on driver and team profiles. */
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
        valueFormatter: (v: number | null) => (v == null ? "no result" : `${v} pts`),
      },
      xAxis: {
        type: "category",
        data: labels,
        ...axisStyle(),
        splitLine: { show: false },
      },
      yAxis: { type: "value", minInterval: 1, ...axisStyle("Points") },
      series: [
        {
          name: "Points",
          type: "bar",
          data: values,
          barMaxWidth: 18,
          itemStyle: { borderRadius: [2, 2, 0, 0] },
          color: color ? onLight(color) : "#0e7297",
        },
      ],
    }),
    [labels, values, color],
  );
  return <EChart option={option} height={220} ariaLabel={ariaLabel} />;
}
