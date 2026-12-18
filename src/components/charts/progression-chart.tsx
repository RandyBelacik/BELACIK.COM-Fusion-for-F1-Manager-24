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
  highlight,
}: {
  rounds: number[];
  roundLabels?: string[];
  series: ProgressionSeriesInput[];
  height?: number;
  mode?: "points" | "position";
  ariaLabel: string;
  /** Name of a series to emphasise (others fade), e.g. the table row under the pointer. */
  highlight?: string | null;
}) {
  const option = useMemo(() => {
    const isPos = mode === "position";
    const labels = roundLabels ?? rounds.map((r) => `R${r}`);
    return {
      ...baseOption(),
      grid: { ...(baseOption().grid as object), right: 72 },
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
          width: highlight === s.name ? 3 : 1.5,
          opacity: highlight && highlight !== s.name ? 0.25 : 1,
          type: s.color && series.slice(0, i).some((p) => p.color === s.color) ? "dashed" : "solid",
        },
        emphasis: { focus: "series" },
        color: s.color ? onLight(s.color) : SERIES_COLORS[i % SERIES_COLORS.length],
        itemStyle: { opacity: highlight && highlight !== s.name ? 0.25 : 1 },
        z: highlight === s.name ? 5 : 2,
        endLabel: (highlight ? highlight === s.name : i < 3) && rounds.length > 1 ? { show: true, formatter: "{a}", color: "#514c47", fontSize: 10, fontWeight: 600, distance: 6 } : undefined,
      })),
    };
  }, [rounds, roundLabels, series, mode, highlight]);
  return <EChart option={option} height={height} ariaLabel={ariaLabel} />;
}
