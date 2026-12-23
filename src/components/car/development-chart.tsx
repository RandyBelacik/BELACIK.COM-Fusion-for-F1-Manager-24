"use client";

import { useCallback, useMemo } from "react";
import { ChartFrame, type FrameEntity } from "@/components/charts/chart-frame";
import { axisStyle, baseOption, lineSeries, tooltipRows, type ChartEnv } from "@/components/charts/style";
import type { DaySeries } from "@/lib/analytics/car";
import { fmtDate } from "@/lib/format";

export type DevelopmentEntrant = { id: number; name: string; color: string };

/** Values of one part over the season as steps. A design counts from the day it was finished. */
export function DevelopmentChart({ series, own, other, title, unit, format }: { series: DaySeries; own: DevelopmentEntrant; other: DevelopmentEntrant | null; title: string; unit: string; format: (v: number) => string }) {
  const lines = useMemo(
    () => [
      { id: `team-${own.id}`, name: own.name, color: own.color as string | undefined, values: series.own },
      ...(other ? [{ id: `team-${other.id}`, name: other.name, color: other.color as string | undefined, values: series.other }] : []),
      { id: "median", name: "Median of the field", color: undefined, values: series.median },
    ],
    [series, own, other],
  );
  const build = useCallback(
    (env: ChartEnv) => {
      const base = baseOption(env);
      const steps = { ...env, prefs: { ...env.prefs, shape: "step" as const } };
      const short = (d: string) => fmtDate(d).slice(0, 6);
      return {
        ...base,
        grid: { left: 8, right: env.prefs.labels === "none" ? 16 : Math.min(240, 24 + Math.max(...lines.map((l) => l.name.length + 7)) * env.prefs.fontSize * 0.56), top: 14, bottom: 6, containLabel: true },
        tooltip: {
          ...base.tooltip,
          formatter: (p: { dataIndex: number } | { dataIndex: number }[]) => {
            const i = (Array.isArray(p) ? p[0] : p)?.dataIndex ?? 0;
            return `<div style="color:${env.theme.muted};margin-bottom:4px">${fmtDate(series.days[i])}</div>${tooltipRows(lines.flatMap((l) => (l.values[i] == null ? [] : [{ color: l.color ? env.color(l.color, l.id) : env.theme.dimmed, name: l.name, value: format(l.values[i]!) }])))}`;
          },
        },
        xAxis: { type: "category", data: series.days, boundaryGap: false, ...axisStyle(env, "x"), axisLabel: { ...axisStyle(env, "x").axisLabel, interval: (_: number, d: string) => d.endsWith("-01"), formatter: short } },
        yAxis: { type: "value", scale: true, splitNumber: 4, ...axisStyle(env, "y"), axisLabel: { ...axisStyle(env, "y").axisLabel, formatter: (v: number) => format(v) } },
        dataZoom: [{ type: "inside", zoomOnMouseWheel: "shift", moveOnMouseWheel: false, moveOnMouseMove: true, minValueSpan: 14 }],
        series: lines.map((l) => {
          const look = lineSeries(steps, { step: true, labels: true }, { color: l.color ? env.color(l.color, l.id) : undefined });
          const last = l.values.at(-1);
          return {
            ...look,
            id: l.id,
            name: l.name,
            data: l.values,
            silent: false,
            // Marks and values only where a design was finished, not on every day.
            showSymbol: true,
            symbolSize: (_: unknown, p: { dataIndex: number }) => (l.color && series.stops.includes(p.dataIndex) && l.values[p.dataIndex] !== l.values[p.dataIndex - 1] ? Math.max(env.prefs.pointSize, 5) : 0),
            label: look.label && { ...look.label, show: true, formatter: (p: { dataIndex: number; value: number }) => (l.values[p.dataIndex] !== l.values[p.dataIndex - 1] ? format(p.value) : "") },
            lineStyle: l.color ? look.lineStyle : { ...look.lineStyle, width: 1.5, type: "dashed" as const, color: env.theme.muted, opacity: 1 },
            endLabel: env.prefs.labels !== "none" && last != null ? { show: true, formatter: `${l.name}  ${format(last)}`, color: env.theme.text, fontSize: env.prefs.fontSize, distance: 8 } : undefined,
            labelLayout: { moveOverlap: "shiftY" as const },
          };
        }),
      };
    },
    [lines, series, format],
  );
  const entities = useMemo<FrameEntity[]>(() => lines.filter((l) => l.color).map((l) => ({ key: l.id, name: l.name, color: l.color! })), [lines]);
  const table = () => ({
    head: ["Finished", ...lines.map((l) => l.name)],
    rows: series.stops.map((i) => [fmtDate(series.days[i]), ...lines.map((l) => (l.values[i] == null ? null : Math.round(l.values[i]! * 100) / 100))]),
  });
  return (
    <ChartFrame
      id="car-development"
      title={title}
      subtitle={`${unit}. Newest finished design on each day`}
      build={build}
      height={300}
      caps={{ step: false, labels: true, zoom: true }}
      entities={entities}
      steps={series.days.length}
      stops={series.stops}
      zoomKey={series.days[0] + series.days.length}
      ariaLabel={title}
      describe={(i) => `${fmtDate(series.days[i])}: ${lines.map((l) => `${l.name} ${l.values[i] == null ? "no value" : format(l.values[i]!)}`).join(", ")}`}
      table={table}
    />
  );
}
