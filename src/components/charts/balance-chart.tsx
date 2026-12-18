"use client";

import { useMemo } from "react";
import { teamColor } from "@/lib/color";
import { axisStyle, baseOption, EChart, SERIES_COLORS } from "./echart";

export type BalanceSeriesInput = {
  name: string;
  color?: string | null;
  points: { date: string; balance: number }[];
};

function money(v: number) {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `${Math.round(a / 1e3)}K` : String(a);
  return (v < 0 ? "−$" : "$") + s;
}

/** Bank balance over time (step line, one or several teams). */
export function BalanceChart({ series, ariaLabel, height = 260 }: { series: BalanceSeriesInput[]; ariaLabel: string; height?: number }) {
  const option = useMemo(() => {
    const single = series.length === 1;
    return {
      ...baseOption(),
      legend: { ...(baseOption().legend as object), show: !single },
      grid: {
        left: 8,
        right: 16,
        top: single ? 16 : 40,
        bottom: 8,
        containLabel: true,
      },
      tooltip: {
        ...(baseOption().tooltip as object),
        trigger: "axis",
        valueFormatter: (v: number) => money(v),
      },
      xAxis: { type: "time", ...axisStyle(), splitLine: { show: false } },
      yAxis: {
        type: "value",
        scale: true,
        ...axisStyle(),
        axisLabel: {
          ...axisStyle().axisLabel,
          formatter: (v: number) => money(v),
        },
      },
      series: series.map((s, i) => {
        const color = s.color ? teamColor(s.color) : SERIES_COLORS[i % SERIES_COLORS.length];
        return {
          name: s.name,
          type: "line",
          step: "end",
          showSymbol: false,
          data: s.points.map((p) => [p.date, p.balance]),
          lineStyle: { width: single ? 2 : 1.5, color },
          itemStyle: { color },
          areaStyle: single ? { color, opacity: 0.08 } : undefined,
        };
      }),
    };
  }, [series]);
  return <EChart option={option} height={height} ariaLabel={ariaLabel} />;
}
