"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { fmtPoints } from "@/lib/format";
import type { Stop } from "@/lib/analytics";
import { ChartFrame, type FrameEntity } from "./chart-frame";
import { axisStyle, baseOption, headOf, lineSeries, tooltipRows, type ChartCaps, type ChartEnv } from "./style";

export type RoundSeries = {
  /** `driver-12` or `team-3`. */
  id: string;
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

/** ECharts option of the season chart. Pure, so tests can check it without a browser. */
export function roundOption(env: ChartEnv, { rounds, series, mode, stops }: { rounds: number[]; series: RoundSeries[]; mode: RoundMode; stops?: Stop[] }): Record<string, unknown> {
  const { theme, prefs, height } = env;
  const base = baseOption(env);
  const coloured = series.filter((s) => s.color);
  const paint = (s: RoundSeries) => env.color(s.color!, s.id);
  const end = (s: RoundSeries) => s.values.at(-1) ?? null;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  const lo = Math.min(mode === "position" ? 1 : 0, ...all);
  const hi = Math.max(mode === "gap" ? 0 : 1, ...all);
  const inverse = mode === "position";
  const line = prefs.fontSize + 2;
  const plotPx = Math.max(120, height - 33 - prefs.fontSize);
  // Push labels of close finishes one line apart, then back up from the bottom of the plot.
  const order = coloured
    .map((s) => ({ s, y: end(s) }))
    .filter((e): e is { s: RoundSeries; y: number } => e.y != null)
    .map((e) => ({ s: e.s, y: ((inverse ? e.y - lo : hi - e.y) / (hi - lo || 1)) * plotPx }))
    .sort((a, b) => a.y - b.y);
  const placed = order.map((e) => e.y);
  for (let k = 1; k < placed.length; k++) placed[k] = Math.max(placed[k], placed[k - 1] + line);
  for (let k = placed.length - 1; k >= 0; k--) placed[k] = Math.min(placed[k], k === placed.length - 1 ? plotPx : placed[k + 1] - line);
  const shift = new Map(order.map((e, k) => [e.s.id, placed[k] - e.y]));
  const labelText = (s: RoundSeries) => (end(s) == null ? s.name : `${s.name}  ${VALUE[mode](end(s)!)}`);
  const endLabels = prefs.labels !== "none" && rounds.length > 1 && prefs.shape !== "bar";
  const caps = capsOf(mode, coloured.length);
  const axis = axisStyle(env, "y");
  const x = axisStyle(env, "x");
  const row = (i: number, list: RoundSeries[]) =>
    list
      .filter((s) => s.values[i] != null)
      .sort((a, b) => (inverse ? a.values[i]! - b.values[i]! : b.values[i]! - a.values[i]!))
      .slice(0, 10)
      .map((s) => ({ color: s.color ? paint(s) : theme.dimmed, name: s.name, value: VALUE[mode](s.values[i]!) }));
  return {
    ...base,
    grid: { left: 8, right: endLabels ? Math.min(260, 20 + Math.max(0, ...coloured.map((s) => labelText(s).length)) * prefs.fontSize * 0.58) : 16, top: 14, bottom: 6, containLabel: true },
    tooltip: {
      ...base.tooltip,
      formatter: (p: { dataIndex: number; seriesId?: string } | { dataIndex: number }[]) => {
        const one = Array.isArray(p) ? null : p;
        const i = (Array.isArray(p) ? p[0] : p)?.dataIndex ?? 0;
        const list = one ? series.filter((s) => s.id === one.seriesId) : coloured.length ? coloured : series;
        return `<div style="color:${theme.muted};margin-bottom:4px">${roundName(rounds, i, stops)}</div>${tooltipRows(row(i, list))}`;
      },
    },
    // Over several seasons the axis names the years, each where its first race stands.
    xAxis: stops
      ? { type: "category", data: rounds.map((r, i) => (i && stops[i].year === stops[i - 1].year ? `${stops[i].year} ${r}` : String(stops[i].year))), boundaryGap: prefs.shape === "bar" && !!caps.bar, ...x, axisLabel: { ...x.axisLabel, interval: (i: number) => !i || stops[i]?.year !== stops[i - 1].year, align: "left" }, axisTick: { show: true, interval: (i: number) => !i || stops[i]?.year !== stops[i - 1].year, lineStyle: { color: theme.axis } }, splitLine: { show: prefs.grid, interval: (i: number) => i > 0 && stops[i]?.year !== stops[i - 1].year, lineStyle: { color: theme.axis, type: "solid" } } }
      : { type: "category", data: rounds.map((r) => `R${r}`), boundaryGap: prefs.shape === "bar" && !!caps.bar, ...x },
    yAxis: {
      type: "value",
      inverse,
      min: inverse ? 1 : undefined,
      max: mode === "gap" ? 0 : undefined,
      minInterval: 1,
      splitNumber: 5,
      ...axis,
      axisLabel: { ...axis.axisLabel, formatter: (v: number) => String(v).replace("-", "−") },
    },
    dataZoom: rounds.length > 4 ? [{ type: "inside", zoomOnMouseWheel: "shift", moveOnMouseWheel: false, moveOnMouseMove: true, minValueSpan: 2 }] : undefined,
    series: series.map((s) => {
      const base = lineSeries(env, caps, { color: s.color ? paint(s) : undefined, points: rounds.length });
      return {
        ...base,
        id: s.id,
        name: s.name,
        data: s.values,
        markPoint: s.color ? headOf(env, paint(s), s.values) : undefined,
        label: base.label && { ...base.label, formatter: (p: { value: number; dataIndex: number }) => ((endLabels && p.dataIndex === rounds.length - 1) || (mode === "gap" && p.value === 0) ? "" : VALUE[mode](p.value)) },
        endLabel: endLabels && s.color ? { show: true, formatter: labelText(s), color: theme.text, fontSize: prefs.fontSize, fontWeight: 500, distance: 8, offset: [0, shift.get(s.id) ?? 0] } : undefined,
      };
    }),
  };
}

const roundName = (rounds: number[], i: number, stops?: Stop[]) => `After ${stops ? stops[i]?.label : `round ${rounds[i]}`}`;

/** Bars and fills start at zero, so only points can have them; an area under a position would point the wrong way. */
export const capsOf = (mode: RoundMode, coloured: number): ChartCaps => ({ step: true, area: mode === "points", bar: mode === "points" && coloured <= 3, labels: true, zoom: true });

/**
 * The championship round by round. Coloured lines are the compared entrants, labelled at their end; everyone else
 * is grey context. `gap` counts down from the leader of each round, so the title fight fills the plot.
 */
export function RoundChart({ id, title, subtitle, rounds, series, mode, height = 320, highlight, ariaLabel, toolbar, note, stops }: { id: string; title: string; subtitle?: string; rounds: number[]; /** Season and round of each entry, over several seasons. */ stops?: Stop[]; series: RoundSeries[]; mode: RoundMode; height?: number; highlight?: string | null; ariaLabel: string; toolbar?: ReactNode; note?: string }) {
  const build = useCallback((env: ChartEnv) => roundOption(env, { rounds, series, mode, stops }), [rounds, series, mode, stops]);
  const entities = useMemo<FrameEntity[]>(() => series.filter((s) => s.color).map((s) => ({ key: s.id, name: s.name, color: s.color! })), [series]);
  const shown = entities.length ? series.filter((s) => s.color) : series;
  return (
    <ChartFrame
      id={id}
      title={title}
      subtitle={subtitle}
      note={note}
      build={build}
      height={height}
      caps={capsOf(mode, entities.length)}
      entities={entities}
      steps={rounds.length}
      zoomKey={rounds.join()}
      highlight={highlight}
      ariaLabel={ariaLabel}
      toolbar={toolbar}
      describe={(i) => `${roundName(rounds, i, stops)}: ${shown.map((s) => `${s.name} ${s.values[i] == null ? "no value" : VALUE[mode](s.values[i]!)}`).join(", ")}`}
      table={() => ({ head: ["Round", ...series.map((s) => s.name)], rows: rounds.map((r, i) => [stops?.[i]?.label ?? r, ...series.map((s) => s.values[i])]) })}
    />
  );
}
