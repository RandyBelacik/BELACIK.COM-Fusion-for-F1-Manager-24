"use client";

import { onLight } from "@/lib/color";
import { useMemo } from "react";
import { axisStyle, baseOption, EChart, SERIES_COLORS } from "./echart";

export type ProgressionSeriesInput = {
  name: string;
  color?: string | null;
  values: number[];
};

/**
 * Cumulative championship points (or position) by round.
 * `invert` is used for position charts so that P1 sits at the top.
 */
export function ProgressionChart({
  rounds,
  roundLabels,
  series,
  height = 320,
  mode = "points",
  ariaLabel,
}: {
  rounds: number[];
  roundLabels?: string[];
  series: ProgressionSeriesInput[];
  height?: number;
  mode?: "points" | "position";
  ariaLabel: string;
}) {
  const option = useMemo(() => {
    const isPos = mode === "position";
    const labels = roundLabels ?? rounds.map((r) => `R${r}`);
    return {
      ...baseOption(),
      tooltip: {
        ...(baseOption().tooltip as object),
        trigger: "axis",
        order: isPos ? "valueAsc" : "valueDesc",
        valueFormatter: (v: number) => (isPos ? `P${v}` : `${v} pts`),
      },
      xAxis: {
        type: "category",
        data: labels,
        boundaryGap: false,
        ...axisStyle(),
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        inverse: isPos,
        min: isPos ? 1 : 0,
        minInterval: 1,
        ...axisStyle(isPos ? "Position" : "Points"),
      },
      series: series.map((s, i) => ({
        name: s.name,
        type: "line",
        data: s.values,
        showSymbol: rounds.length <= 12,
        symbolSize: 5,
        smooth: false,
        // Teammates share a team colour: the second and later series of a colour are dashed.
        lineStyle: {
          width: 2,
          type: s.color && series.slice(0, i).some((p) => p.color === s.color) ? "dashed" : "solid",
        },
        emphasis: { focus: "series" },
        color: s.color ? onLight(s.color) : SERIES_COLORS[i % SERIES_COLORS.length],
      })),
    };
  }, [rounds, roundLabels, series, mode]);
  return <EChart option={option} height={height} ariaLabel={ariaLabel} />;
}
