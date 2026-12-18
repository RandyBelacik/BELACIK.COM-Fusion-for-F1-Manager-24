"use client";

import { useMemo } from "react";
import { axisStyle, baseOption, EChart } from "@/components/charts/echart";

export type BoxRow = { name: string; color: string; box: [number, number, number, number, number] | null; values: number[] };

/**
 * Box plot of finishing positions (P1 at the top) with every individual finish drawn as a dot, so a
 * box built on three races is never mistaken for a large sample.
 */
export function BoxPlot({ rows }: { rows: BoxRow[] }) {
  const option = useMemo(() => {
    const base = baseOption();
    const max = Math.max(...rows.flatMap((r) => r.values), 3);
    return {
      ...base,
      animation: false,
      legend: { show: false },
      grid: { left: 8, right: 12, top: 12, bottom: 4, containLabel: true },
      tooltip: {
        ...(base.tooltip as object),
        trigger: "item",
        formatter: (p: { seriesType: string; name: string; value: number[]; dataIndex: number }) => {
          if (p.seriesType === "boxplot") {
            const r = rows[p.dataIndex];
            const [, mn, q1, md, q3, mx] = p.value;
            return `<b>${r.name}</b>, ${r.values.length} finishes<br/>Best P${mn} · Q1 ${+q1.toFixed(1)} · median ${+md.toFixed(1)} · Q3 ${+q3.toFixed(1)} · worst P${mx}`;
          }
          return `${rows[p.value[0]]?.name}: P${p.value[1]}`;
        },
      },
      xAxis: { type: "category", data: rows.map((r) => r.name), ...axisStyle(), splitLine: { show: false }, axisLabel: { ...axisStyle().axisLabel, fontFamily: "var(--font-geist-mono), monospace" } },
      yAxis: { type: "value", inverse: true, min: 1, max: Math.ceil(max), minInterval: 1, ...axisStyle("Position"), axisLabel: { ...axisStyle().axisLabel, formatter: "P{value}" } },
      series: [
        {
          type: "boxplot",
          data: rows.map((r) => ({ value: r.box ?? [], itemStyle: { color: `${r.color}26`, borderColor: r.color, borderWidth: 1.5 } })),
          boxWidth: [10, 34],
        },
        {
          type: "scatter",
          data: rows.flatMap((r, i) => r.values.map((v) => ({ value: [i, v], itemStyle: { color: r.color, opacity: 0.55 } }))),
          symbolSize: 5,
          z: 3,
        },
      ],
    };
  }, [rows]);
  return <EChart option={option} height={240} ariaLabel={`Finishing position distribution for ${rows.map((r) => r.name).join(", ")}`} />;
}
