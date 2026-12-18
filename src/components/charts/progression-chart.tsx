"use client";

import { resolveSeriesColors } from "@/lib/color";
import { useMemo } from "react";
import { axisStyle, baseOption, chartTheme, EChart, SERIES_COLORS } from "./echart";

export type ProgressionSeriesInput = {
  name: string;
  color?: string | null;
  values: number[];
};

/**
 * Cumulative championship points (or position) by round. Every line is labelled at its end (no legend);
 * colours come from `resolveSeriesColors` (team colours, or the categorical palette when teams clash or teammates
 * are compared) and the chart says when it switched. Position mode puts P1 at the top.
 */
export function ProgressionChart({
  rounds,
  roundLabels,
  series,
  height = 320,
  mode = "points",
  ariaLabel,
  highlight,
  fixedColors,
}: {
  rounds: number[];
  roundLabels?: string[];
  series: ProgressionSeriesInput[];
  height?: number;
  mode?: "points" | "position";
  ariaLabel: string;
  /** Name of a series to emphasise (others fade), e.g. the table row under the pointer. */
  highlight?: string | null;
  /** The caller already resolved the colours (e.g. to share them with a table): use them as given. */
  fixedColors?: boolean;
}) {
  const resolved = useMemo(
    () =>
      fixedColors
        ? { colors: series.map((s, i) => s.color ?? SERIES_COLORS[i % SERIES_COLORS.length]), fallback: false, reason: null }
        : resolveSeriesColors(
            series.map((s) => ({ color: s.color, team: s.color ?? s.name })),
            SERIES_COLORS,
          ),
    [series, fixedColors],
  );
  const option = useMemo(() => {
    const isPos = mode === "position";
    const labels = roundLabels ?? rounds.map((r) => `R${r}`);
    const dim = (name: string) => Boolean(highlight && highlight !== name);
    // End labels: spread vertically so close finishes stay readable (approximate pixel scale of the plot area).
    const plotPx = Math.max(120, height - 70);
    const ends = series.map((s) => [...s.values].reverse().find((v) => v != null) ?? null);
    const finite = ends.filter((v): v is number => v != null);
    const lo = isPos ? 1 : 0;
    const hi = Math.max(lo + 1, ...finite, ...series.flatMap((s) => s.values.filter((v): v is number => v != null)));
    const toPx = (v: number) => ((isPos ? v - lo : hi - v) / (hi - lo)) * plotPx;
    const order = ends.map((v, i) => ({ i, y: v == null ? null : toPx(v) })).filter((e): e is { i: number; y: number } => e.y != null).sort((a, b) => a.y - b.y);
    // Push labels down to keep a 13 px gap, then back up from the bottom of the plot so none falls below it.
    const gap = 13;
    const placed = order.map((e) => e.y);
    for (let k = 1; k < placed.length; k++) placed[k] = Math.max(placed[k], placed[k - 1] + gap);
    for (let k = placed.length - 1; k >= 0; k--) placed[k] = Math.min(placed[k], k === placed.length - 1 ? plotPx : placed[k + 1] - gap);
    const shift = new Map<number, number>(order.map((e, k) => [e.i, placed[k] - e.y]));
    return {
      ...baseOption(),
      legend: { show: false },
      // End labels sit outside the plot: reserve room for the longest one (≈6.4 px per 11 px glyph).
      grid: { left: 8, right: Math.min(240, 24 + Math.max(0, ...series.map((s, i) => (dim(s.name) ? 0 : `${s.name}  ${ends[i] ?? ""}`.length))) * 6.4), top: 32, bottom: 8, containLabel: true },
      tooltip: {
        ...(baseOption().tooltip as object),
        trigger: "axis",
        order: isPos ? "valueAsc" : "valueDesc",
        valueFormatter: (v: number | null) => (v == null ? "no result" : isPos ? `P${v}` : `${v} pts`),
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
        ...axisStyle(isPos ? "Position" : "Cumulative points"),
      },
      series: series.map((s, i) => {
        const color = dim(s.name) ? chartTheme.dimmed : resolved.colors[i];
        const emphasised = highlight === s.name;
        return {
          name: s.name,
          type: "line",
          data: s.values,
          showSymbol: false,
          symbol: "circle",
          symbolSize: 6,
          smooth: false,
          connectNulls: false,
          lineStyle: { width: emphasised ? 2.5 : 2 },
          emphasis: { focus: "series", lineStyle: { width: 2.5 } },
          color,
          z: emphasised ? 5 : dim(s.name) ? 1 : 2,
          endLabel:
            rounds.length > 1 && !dim(s.name)
              ? {
                  show: true,
                  formatter: (p: { value: number | null }) => `${s.name}  ${p.value ?? ""}`,
                  color: emphasised ? chartTheme.ink : chartTheme.text,
                  fontSize: 11,
                  fontWeight: emphasised ? 600 : 500,
                  distance: 8,
                  offset: [0, shift.get(i) ?? 0],
                }
              : undefined,
        };
      }),
    };
  }, [rounds, roundLabels, series, mode, highlight, resolved, height]);
  return (
    <>
      <EChart option={option} height={height} ariaLabel={ariaLabel} />
      {resolved.reason === "clash" && <p className="mt-1 text-xs text-fg-3">Team colours are too similar to tell apart here, so chart colours are used.</p>}
    </>
  );
}
