"use client";

import { useMemo } from "react";
import { fmtPoints } from "@/lib/format";
import { axisStyle, baseOption, chartTheme, EChart } from "./echart";

export type RoundSeries = {
  name: string;
  values: (number | null)[];
  /** Resolved line colour; without one the line is grey context, unlabelled. */
  color?: string;
};
export type RoundMode = "gap" | "points" | "position";

const VALUE: Record<RoundMode, (v: number) => string> = {
  gap: (v) => (v === 0 ? "leader" : `−${fmtPoints(-v)}`),
  points: (v) => fmtPoints(v),
  position: (v) => `P${v}`,
};
/** At most this many coloured lines; more cannot be told apart. */
export const MAX_LINES = 5;

/**
 * The championship round by round. Coloured lines are the compared entrants, labelled at their end; everyone else
 * is grey context. `gap` counts down from the leader of each round, so the title fight fills the plot.
 */
export function RoundChart({ rounds, series, mode, height = 320, highlight, ariaLabel }: { rounds: number[]; series: RoundSeries[]; mode: RoundMode; height?: number; highlight?: string | null; ariaLabel: string }) {
  const option = useMemo(() => {
    const coloured = series.filter((s) => s.color || s.name === highlight);
    const end = (s: RoundSeries) => s.values.at(-1) ?? null;
    const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
    const lo = Math.min(mode === "position" ? 1 : 0, ...all);
    const hi = Math.max(mode === "gap" ? 0 : 1, ...all);
    const inverse = mode === "position";
    const plotPx = Math.max(120, height - 44);
    // Push labels of close finishes apart to 13 px, then back up from the bottom of the plot.
    const order = coloured
      .map((s) => ({ s, y: end(s) }))
      .filter((e): e is { s: RoundSeries; y: number } => e.y != null)
      .map((e) => ({ s: e.s, y: ((inverse ? e.y - lo : hi - e.y) / (hi - lo || 1)) * plotPx }))
      .sort((a, b) => a.y - b.y);
    const placed = order.map((e) => e.y);
    for (let k = 1; k < placed.length; k++) placed[k] = Math.max(placed[k], placed[k - 1] + 13);
    for (let k = placed.length - 1; k >= 0; k--) placed[k] = Math.min(placed[k], k === placed.length - 1 ? plotPx : placed[k + 1] - 13);
    const shift = new Map(order.map((e, k) => [e.s.name, placed[k] - e.y]));
    const labelText = (s: RoundSeries) => (end(s) == null ? s.name : `${s.name}  ${VALUE[mode](end(s)!)}`);
    return {
      ...baseOption(),
      animationDuration: 200,
      grid: { left: 8, right: Math.min(220, 20 + Math.max(0, ...coloured.map((s) => labelText(s).length)) * 6.3), top: 12, bottom: 6, containLabel: true },
      tooltip: {
        ...(baseOption().tooltip as object),
        trigger: "axis",
        formatter: (ps: { dataIndex: number }[]) => {
          const i = ps[0]?.dataIndex ?? 0;
          const best = (a: number, b: number) => (inverse ? a - b : b - a);
          const list = (coloured.length ? coloured : series)
            .filter((s) => s.values[i] != null)
            .sort((a, b) => best(a.values[i]!, b.values[i]!))
            .slice(0, 10)
            .map((s) => `<tr><td style="padding-right:14px"><span style="display:inline-block;width:10px;height:2px;margin-right:6px;vertical-align:middle;background:${s.color ?? chartTheme.ink}"></span>${escapeHtml(s.name)}</td><td style="text-align:right;font-variant-numeric:tabular-nums">${VALUE[mode](s.values[i]!)}</td></tr>`);
          return `<div style="color:${chartTheme.muted};margin-bottom:4px">After round ${rounds[i]}</div><table>${list.join("")}</table>`;
        },
      },
      xAxis: { type: "category", data: rounds.map((r) => `R${r}`), boundaryGap: false, ...axisStyle(), splitLine: { show: false } },
      yAxis: {
        type: "value",
        inverse,
        min: inverse ? 1 : undefined,
        max: mode === "gap" ? 0 : undefined,
        minInterval: 1,
        splitNumber: 5,
        ...axisStyle(),
        axisLabel: { ...axisStyle().axisLabel, formatter: (v: number) => String(v).replace("-", "−") },
      },
      series: series.map((s) => {
        const emphasised = s.name === highlight;
        const color = s.color ?? (emphasised ? chartTheme.ink : chartTheme.dimmed);
        return {
          name: s.name,
          type: "line",
          data: s.values,
          showSymbol: rounds.length === 1,
          symbol: "circle",
          symbolSize: 6,
          connectNulls: false,
          silent: !s.color,
          color,
          lineStyle: { width: emphasised ? 2.5 : s.color ? 1.75 : 1 },
          z: emphasised ? 5 : s.color ? 3 : 1,
          endLabel:
            rounds.length > 1 && (s.color || emphasised)
              ? { show: true, formatter: () => labelText(s), color: emphasised ? chartTheme.ink : chartTheme.text, fontSize: 11, fontWeight: emphasised ? 600 : 500, distance: 8, offset: [0, shift.get(s.name) ?? 0] }
              : undefined,
        };
      }),
    };
  }, [rounds, series, mode, highlight, height]);
  return <EChart option={option} height={height} ariaLabel={ariaLabel} />;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
