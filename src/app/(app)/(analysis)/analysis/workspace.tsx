"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from "react";
import clsx from "clsx";
import Link from "next/link";
import { Check, Download, Info, Link2, Plus, RotateCcw, Search, X } from "lucide-react";
import { chartTheme, EChart, type EChartInstance } from "@/components/charts/echart";
import { SERIES_COLORS } from "@/components/charts/palette";
import { Panel } from "@/components/ui/panel";
import { TableWrap } from "@/components/ui/misc";
import {
  EVENT_LABELS,
  PARAMETERS,
  PARAMETER_BY_ID,
  rangeStatistics,
  fiveNumber,
  stdDev,
  type ChannelSet,
  type EventType,
  type ParameterDef,
  type ParameterId,
  type RoundEvent,
} from "@/lib/analytics";
import { resolveSeriesColors, teamColor } from "@/lib/color";
import type { SeasonCoverage } from "@/services/extended";
import { BoxPlot } from "./box-plot";
import { CoveragePanel } from "@/components/analysis/coverage";

export type WorkspaceDriver = {
  id: number;
  code: string;
  name: string;
  lastName: string;
  teamId: number | null;
  team: string | null;
  color: string | null;
  position: number;
};

export type WorkspaceData = {
  seasonId: number;
  year: number;
  rounds: number[];
  roundNames: string[];
  drivers: WorkspaceDriver[];
  channels: ChannelSet["channels"];
  events: RoundEvent[];
  coverage: SeasonCoverage;
};

export const MAX_DRIVERS = 6;
export const MAX_PARAMS = 4;
const DEFAULT_PARAMS: ParameterId[] = ["champ_pos", "finish", "gained"];

/* Shape carries the meaning; colour only separates results (ink) from non-finishes (red) and absences (grey). */
// Shapes carry the meaning (colour is a second cue: a win is gold like P1 in the tables). `dx` places each kind at its own
// slot inside the round, so a win, pole and fastest lap in one round sit side by side instead of on top of each other.
const EVENT_STYLE: Record<EventType, { color: string; symbol: string; size: number; dx: number }> = {
  win: { color: "#e3b341", symbol: "circle", size: 10, dx: 0 },
  podium: { color: "#e6e9ed", symbol: "emptyCircle", size: 9, dx: 0 },
  pole: { color: "#e6e9ed", symbol: "diamond", size: 10, dx: -14 },
  fastest_lap: { color: "#b9a3ff", symbol: "triangle", size: 9, dx: 14 },
  sprint_win: { color: "#e3b341", symbol: "emptyDiamond", size: 10, dx: 28 },
  dnf: { color: "#f2836f", symbol: "path://M2,0 L5,3 L8,0 L10,2 L7,5 L10,8 L8,10 L5,7 L2,10 L0,8 L3,5 L0,2 Z", size: 10, dx: 0 },
  dsq: { color: "#f2836f", symbol: "rect", size: 9, dx: 0 },
  dns: { color: "#97a1ae", symbol: "emptyRect", size: 9, dx: 0 },
};
/** Fill of hollow markers: the console surface, so "empty" shapes really read as outlines. */
const HOLLOW_FILL = "#13171c";
const EVENT_ORDER: EventType[] = ["win", "podium", "pole", "fastest_lap", "sprint_win", "dnf", "dsq", "dns"];

const C = {
  text: chartTheme.text,
  muted: chartTheme.muted,
  ink: chartTheme.ink,
  grid: chartTheme.line,
  axis: chartTheme.axis,
  font: chartTheme.font,
};

/** True when a series has a value at i and no value on either side (it would be invisible without a marker). */
function isolated(values: (number | null)[], i: number): boolean {
  return values[i] != null && values[i - 1] == null && values[i + 1] == null;
}

/** Formats one parameter value for readouts. Positions read "P3", gaps carry a sign. */
export function fmtParam(def: ParameterDef, v: number | null | undefined, opts: { unit?: boolean } = {}): string {
  if (v == null || Number.isNaN(v)) return "—";
  const unit = opts.unit ?? true;
  switch (def.unit) {
    case "pos":
      return def.decimals ? v.toFixed(def.decimals) : `P${v}`;
    case "%":
      return `${v > 0 ? "+" : ""}${v.toFixed(def.decimals)}${unit ? "%" : ""}`;
    case "places":
      return `${v > 0 ? "+" : ""}${v}`;
    case "pts":
      return `${Number.isInteger(v) ? v : v.toFixed(1)}${unit ? " pts" : ""}`;
  }
}

function parseList(raw: string | null): number[] {
  return (raw ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
}

export function AnalysisWorkspace({ data }: { data: WorkspaceData }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const driverById = useMemo(() => new Map(data.drivers.map((d) => [d.id, d])), [data.drivers]);
  const hasData = useMemo(() => {
    const m = new Map<ParameterId, boolean>();
    for (const p of PARAMETERS)
      m.set(
        p.id,
        Object.values(data.channels[p.id]).some((vs) => vs.some((v) => v != null)),
      );
    return m;
  }, [data.channels]);

  // Selection lives in the URL so a view can be bookmarked and shared (?d=ids&p=parameters).
  const selected = useMemo(() => {
    const ids = parseList(params.get("d")).filter((id) => driverById.has(id));
    return (ids.length ? ids : data.drivers.slice(0, 3).map((d) => d.id)).slice(0, MAX_DRIVERS);
  }, [params, driverById, data.drivers]);
  const paramIds = useMemo(() => {
    const ids = (params.get("p") ?? "")
      .split(",")
      .filter((p): p is ParameterId => PARAMETER_BY_ID.has(p as ParameterId) && hasData.get(p as ParameterId) === true);
    const fallback = DEFAULT_PARAMS.filter((p) => hasData.get(p));
    return [...new Set(ids.length ? ids : fallback)].slice(0, MAX_PARAMS);
  }, [params, hasData]);

  const update = useCallback(
    (next: { d?: number[]; p?: ParameterId[] }) => {
      const sp = new URLSearchParams(params);
      if (next.d) sp.set("d", next.d.join(","));
      if (next.p) sp.set("p", next.p.join(","));
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const n = data.rounds.length;
  const [cursor, setCursor] = useState(n - 1);
  const [range, setRange] = useState<[number, number]>([0, n - 1]);
  const chartRef = useRef<EChartInstance | null>(null);

  const drivers = useMemo(() => selected.map((id) => driverById.get(id)!), [selected, driverById]);
  const defs = useMemo(() => paramIds.map((id) => PARAMETER_BY_ID.get(id)!), [paramIds]);
  // One colour per driver for every chart, table key and the box plot (resolveSeriesColors: team colours, or the palette).
  const colors = useMemo(() => {
    const ds = selected.map((id) => driverById.get(id)!);
    const { colors: cs } = resolveSeriesColors(
      ds.map((d) => ({ color: d.color, team: d.team ?? d.id })),
      SERIES_COLORS,
    );
    return cs.map((color) => ({ color, dashed: false }));
  }, [selected, driverById]);

  const option = useMemo(() => buildOption(data, drivers, defs, colors), [data, drivers, defs, colors]);
  // A new option replaces the chart (zoom included), so the remembered range resets with it.
  const [optionSeen, setOptionSeen] = useState(option);
  if (optionSeen !== option) {
    setOptionSeen(option);
    setRange([0, n - 1]);
  }
  const chartHeight = useMemo(() => layout(defs.length, drivers.length).total, [defs.length, drivers.length]);

  const onInit = useCallback((chart: EChartInstance) => {
    chartRef.current = chart;
    chart.on("updateAxisPointer", (e: unknown) => {
      const info = (e as { axesInfo?: { axisDim: string; value: number }[] }).axesInfo?.find((a) => a.axisDim === "x");
      if (info && Number.isInteger(info.value)) setCursor(info.value);
    });
    chart.on("datazoom", () => {
      const dz = (chart.getOption() as { dataZoom?: { startValue?: number; endValue?: number }[] }).dataZoom?.[0];
      if (dz?.startValue != null && dz.endValue != null) setRange([dz.startValue, dz.endValue]);
    });
  }, []);

  const moveCursor = (to: number) => {
    const chart = chartRef.current;
    const i = Math.max(0, Math.min(n - 1, to));
    setCursor(i);
    if (!chart) return;
    const x = chart.convertToPixel({ xAxisIndex: 0 }, i) as unknown as number;
    if (!Number.isFinite(x)) return;
    chart.dispatchAction({ type: "showTip", x, y: layout(defs.length, drivers.length).tops[0] + 40 });
  };
  const onConsoleKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      moveCursor(cursor + (e.key === "ArrowRight" ? 1 : -1));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      moveCursor(e.key === "Home" ? 0 : n - 1);
    }
  };
  const resetZoom = () => {
    chartRef.current?.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
    setRange([0, n - 1]);
  };

  const exportCsv = () => {
    const head = ["round", "grand_prix", "driver", "team", "parameter", "unit", "provenance", "value"];
    const rows: (string | number)[][] = [];
    for (let i = range[0]; i <= range[1]; i++)
      for (const d of drivers)
        for (const def of defs) {
          const v = data.channels[def.id][d.id]?.[i];
          rows.push([data.rounds[i], data.roundNames[i], d.name, d.team ?? "", def.label, def.unit, def.provenance, v == null ? "" : +v.toFixed(6)]);
        }
    const cell = (v: string | number) => (typeof v === "number" ? String(v) : /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const csv = [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`\ufeff${csv}\r\n`], { type: "text/csv;charset=utf-8" }));
    a.download = `fusion-analysis-${data.year}-R${data.rounds[range[0]]}-R${data.rounds[range[1]]}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const [copied, setCopied] = useState(false);
  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => setCopied(false),
    );
  };

  const zoomed = range[0] > 0 || range[1] < n - 1;
  const rangeLabel = `R${data.rounds[range[0]]}–R${data.rounds[range[1]]}`;

  return (
    <div className="grid gap-4 xl:grid-cols-[17.5rem_minmax(0,1fr)]">
      <aside className="order-2 space-y-4 xl:sticky xl:top-14 xl:order-1 xl:self-start">
        <ParameterBrowser selected={paramIds} hasData={hasData} onChange={(p) => update({ p })} />
      </aside>

      <div className="order-1 min-w-0 space-y-4 xl:order-2">
        <section className="console" aria-label="Analysis console">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
            <DriverBar data={data} selected={selected} colors={colors} onChange={(d) => update({ d })} />
            <div className="ml-auto flex items-center gap-1">
              <ConsoleButton label="Reset zoom" onClick={resetZoom} disabled={!zoomed}>
                <RotateCcw className="size-3.5" />
              </ConsoleButton>
              <ConsoleButton label="Download the plotted values as CSV" onClick={exportCsv}>
                <Download className="size-3.5" />
              </ConsoleButton>
              <ConsoleButton label={copied ? "Link copied" : "Copy a link to this view"} onClick={copyLink}>
                {copied ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
              </ConsoleButton>
            </div>
          </div>
          <div
            tabIndex={0}
            onKeyDown={onConsoleKey}
            className="rounded-b-[inherit] px-1 pt-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7fc4dd]"
            aria-describedby="console-help"
          >
            {defs.length && drivers.length ? (
              <EChart
                option={option}
                height={chartHeight}
                onInit={onInit}
                ariaLabel={`${defs.map((d) => d.label).join(", ")} by round for ${drivers.map((d) => d.lastName).join(", ")}`}
              />
            ) : (
              <div className="flex h-64 items-center justify-center text-sm text-fg-3">Choose at least one driver and one parameter.</div>
            )}
          </div>
          <div id="console-help" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-4 py-2 text-[11px] text-fg-3">
            <EventLegend />
            <span className="ml-auto hidden md:inline">
              Shift+scroll or the slider zooms, drag pans. <kbd className="kbd-dark">←</kbd> <kbd className="kbd-dark">→</kbd> move the cursor. Click a driver
              code above the panels to hide it.
            </span>
          </div>
        </section>

        <div className="grid gap-4 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Readout data={data} drivers={drivers} colors={colors} defs={defs} cursor={cursor} range={range} rangeLabel={rangeLabel} zoomed={zoomed} />
          <Panel title="Finishing positions" subtitle={`Distribution of classified finishes, ${rangeLabel}`}>
            <Distribution data={data} drivers={drivers} colors={colors} range={range} />
          </Panel>
        </div>

        <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Parameter definitions" subtitle="Measured values come from the save; calculated ones use these formulas">
            <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {defs.map((d) => (
                <div key={d.id} className="min-w-0">
                  <dt className="flex items-center gap-2 text-[13px] font-semibold">
                    {d.label} <ProvenanceBadge p={d.provenance} />
                  </dt>
                  <dd className="mt-0.5 text-xs leading-5 text-fg-2">{d.formula}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-fg-3">
              Not in an F1 Manager 24 save, so not shown here: lap-by-lap times, sector times, tyre wear, car telemetry and positions on track.{" "}
              <Link href="/docs/methodology#parameters" className="link">
                Methodology
              </Link>
            </p>
          </Panel>
          <CoveragePanel coverage={data.coverage} rounds={n} />
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Chart option: one ECharts instance with a grid per parameter plus an event lane, so all panels
// share one x axis cursor and one zoom range (linked axis pointers and data zoom).
// ------------------------------------------------------------------------------------------------

function layout(params: number, drivers: number) {
  const top = 52;
  const gap = 50;
  const h = params <= 1 ? 250 : params === 2 ? 170 : 140;
  const lane = Math.max(56, drivers * 20 + 12);
  const tops = Array.from({ length: params }, (_, i) => top + i * (h + gap));
  const laneTop = top + params * (h + gap);
  return { h, lane, tops, laneTop, total: laneTop + lane + 62 };
}

function buildOption(data: WorkspaceData, drivers: WorkspaceDriver[], defs: ParameterDef[], colors: { color: string; dashed: boolean }[]) {
  const L = layout(defs.length, drivers.length);
  const labels = data.rounds.map((r) => `R${r}`);
  const grids = [...L.tops.map((top) => ({ top, height: L.h })), { top: L.laneTop, height: L.lane }].map((g) => ({
    ...g,
    left: 58,
    right: 22,
    containLabel: false,
  }));
  const all = grids.map((_, i) => i);
  const xAxis = grids.map((_, i) => ({
    type: "category",
    gridIndex: i,
    data: labels,
    boundaryGap: true,
    axisLine: { lineStyle: { color: C.axis } },
    axisTick: { show: false },
    axisLabel: { show: i === grids.length - 1, color: C.muted, fontSize: 10, fontFamily: C.font },
    splitLine: { show: true, lineStyle: { color: C.grid } },
    axisPointer: { show: true, type: "line", lineStyle: { color: chartTheme.pointer, width: 1 }, label: { show: false } },
  }));
  // Position axes get the ticks a results sheet uses (P1, then every 5th; every place on short ranges) instead of
  // ECharts' multiples of 3, which put P1 next to P3.
  const posTicks = (def: ParameterDef) => {
    const vals = drivers.flatMap((dr) => (data.channels[def.id][dr.id] ?? []).filter((v): v is number => v != null));
    const max = Math.max(1, ...vals);
    if (max <= 8) return Array.from({ length: Math.ceil(max) }, (_, k) => k + 1);
    return [1, ...Array.from({ length: Math.floor(max / 5) }, (_, k) => (k + 1) * 5)];
  };
  const yAxis = [
    ...defs.map((d, i) => ({
      type: "value",
      gridIndex: i,
      inverse: d.unit === "pos",
      min: d.unit === "pos" ? 1 : undefined,
      max: d.unit === "pos" && !d.decimals ? (v: { max: number }) => Math.max(v.max, posTicks(d).at(-1) ?? 1) : undefined,
      minInterval: d.decimals === 0 ? 1 : undefined,
      scale: d.unit === "%",
      splitNumber: 4,
      axisLine: { show: false },
      axisTick: { show: false, ...(d.unit === "pos" && !d.decimals ? { customValues: posTicks(d) } : {}) },
      axisLabel: {
        color: C.muted,
        fontSize: 10,
        fontFamily: C.font,
        ...(d.unit === "pos" && !d.decimals ? { customValues: posTicks(d) } : {}),
        formatter: (v: number) => (d.unit === "pos" && !d.decimals ? `P${v}` : d.unit === "%" ? `${+v.toFixed(2)}%` : String(+v.toFixed(2))),
      },
      splitLine: { lineStyle: { color: C.grid } },
    })),
    {
      type: "category",
      gridIndex: defs.length,
      data: drivers.map((d) => d.code),
      inverse: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: C.text, fontSize: 10, fontFamily: "var(--font-mono)" },
      splitLine: { show: true, lineStyle: { color: C.grid } },
    },
  ];
  const title = [
    ...defs.map((d, i) => ({
      text: d.label,
      subtext: `${d.provenance === "measured" ? "Measured" : "Calculated"}, ${d.unit === "pos" ? "position" : d.unit}`,
      left: 58,
      top: L.tops[i] - 42,
      itemGap: 2,
      textStyle: { color: C.ink, fontSize: 12, fontWeight: 600, fontFamily: C.font },
      subtextStyle: { color: C.muted, fontSize: 10, fontFamily: C.font },
    })),
    {
      text: "Events",
      left: 58,
      top: L.laneTop - 24,
      textStyle: { color: C.ink, fontSize: 12, fontWeight: 600, fontFamily: C.font },
    },
  ];

  const series: object[] = [];
  defs.forEach((def, gi) => {
    drivers.forEach((d, di) => {
      series.push({
        name: d.code,
        type: "line",
        xAxisIndex: gi,
        yAxisIndex: gi,
        data: data.channels[def.id][d.id] ?? [],
        connectNulls: false,
        // No markers at rest; a value with gaps on both sides gets a dot so it cannot disappear.
        showSymbol: true,
        symbol: "circle",
        symbolSize: (_: unknown, p: { dataIndex: number }) => (isolated(data.channels[def.id][d.id] ?? [], p.dataIndex) ? 6 : 0),
        lineStyle: { width: 2, type: "solid" },
        color: colors[di].color,
        emphasis: { focus: "series" },
        animation: false,
        ...(def.id === "gained" || def.id === "teammate_gap_pct"
          ? { markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: chartTheme.zero, type: "solid" }, data: [{ yAxis: 0 }] } }
          : {}),
      });
    });
  });
  const roundIdx = new Map(data.rounds.map((r, i) => [r, i]));
  const driverIdx = new Map(drivers.map((d, i) => [d.id, i]));
  for (const type of EVENT_ORDER) {
    const pts = data.events
      .filter((e) => e.type === type && driverIdx.has(e.driverId) && roundIdx.has(e.round))
      .map((e) => [roundIdx.get(e.round)!, driverIdx.get(e.driverId)!]);
    if (!pts.length) continue;
    const s = EVENT_STYLE[type];
    series.push({
      name: EVENT_LABELS[type],
      type: "scatter",
      xAxisIndex: defs.length,
      yAxisIndex: defs.length,
      data: pts,
      symbol: s.symbol.replace(/^empty(\w)/, (_, c: string) => c.toLowerCase()),
      symbolSize: s.size,
      symbolOffset: [s.dx, 0],
      itemStyle: s.symbol.startsWith("empty") ? { color: HOLLOW_FILL, borderColor: s.color, borderWidth: 1.5 } : { color: s.color, borderColor: s.color },
      animation: false,
      z: 5,
    });
  }

  return {
    backgroundColor: "transparent",
    animation: false,
    textStyle: { fontFamily: C.font, color: C.text },
    title,
    grid: grids,
    xAxis,
    yAxis,
    series,
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    legend: {
      data: drivers.map((d) => d.code),
      top: 2,
      right: 18,
      icon: "roundRect",
      itemWidth: 12,
      itemHeight: 3,
      textStyle: { color: C.text, fontSize: 11, fontFamily: "var(--font-mono)" },
      inactiveColor: chartTheme.dimmed,
    },
    dataZoom: [
      { type: "inside", xAxisIndex: all, zoomOnMouseWheel: "shift", moveOnMouseWheel: false, moveOnMouseMove: true },
      {
        type: "slider",
        xAxisIndex: all,
        bottom: 10,
        height: 18,
        left: 58,
        right: 22,
        borderColor: "rgba(255,255,255,0.12)",
        backgroundColor: "rgba(255,255,255,0.03)",
        fillerColor: "rgba(127,196,221,0.18)",
        dataBackground: { lineStyle: { color: "rgba(255,255,255,0.2)" }, areaStyle: { color: "rgba(255,255,255,0.06)" } },
        selectedDataBackground: { lineStyle: { color: "#7fc4dd" }, areaStyle: { color: "rgba(127,196,221,0.2)" } },
        handleStyle: { color: "#3a3632", borderColor: "#7fc4dd" },
        moveHandleStyle: { color: "rgba(127,196,221,0.5)" },
        textStyle: { color: C.muted, fontSize: 10 },
        labelFormatter: (i: number) => labels[i] ?? "",
        brushSelect: true,
      },
    ],
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: chartTheme.tooltipBg,
      borderColor: chartTheme.tooltipBorder,
      padding: [8, 10],
      textStyle: { color: C.ink, fontSize: 11, fontFamily: C.font },
      extraCssText: "border-radius:4px;box-shadow:0 12px 28px -10px rgba(0,0,0,.6);",
      formatter: (items: { axisValue?: string }[]) => tooltipHtml(data, drivers, defs, colors, labels.indexOf(items[0]?.axisValue ?? "")),
    },
  };
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Cursor readout: every plotted parameter for every selected driver at one round. */
function tooltipHtml(data: WorkspaceData, drivers: WorkspaceDriver[], defs: ParameterDef[], colors: { color: string }[], i: number) {
  if (i < 0) return "";
  const head = `<div style="font-weight:600;margin-bottom:4px">R${data.rounds[i]} ${esc(data.roundNames[i])}</div>`;
  const th = defs.map((d) => `<th style="text-align:right;padding:0 0 3px 10px;color:#97a1ae;font-weight:500">${esc(d.short)}</th>`).join("");
  const rows = drivers
    .map((d, di) => {
      const ev = data.events
        .filter((e) => e.driverId === d.id && e.round === data.rounds[i])
        .map((e) => EVENT_LABELS[e.type])
        .join(", ");
      const tds = defs
        .map(
          (def) =>
            `<td style="text-align:right;padding:1px 0 1px 10px;font-variant-numeric:tabular-nums">${esc(fmtParam(def, data.channels[def.id][d.id]?.[i], { unit: false }))}</td>`,
        )
        .join("");
      return `<tr><td style="padding:1px 0"><span style="display:inline-block;width:8px;height:2px;margin-right:6px;vertical-align:middle;background:${colors[di].color}"></span>${esc(d.code)}</td>${tds}<td style="padding-left:10px;color:#97a1ae">${esc(ev)}</td></tr>`;
    })
    .join("");
  return `${head}<table style="border-collapse:collapse"><thead><tr><th></th>${th}<th></th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ------------------------------------------------------------------------------------------------
// Side panels and controls
// ------------------------------------------------------------------------------------------------

function ProvenanceBadge({ p }: { p: ParameterDef["provenance"] }) {
  return (
    <span
      className={clsx(
        // Told apart by fill as well as wording: filled = measured, outlined = calculated.
        "inline-flex h-4 items-center rounded-sm border px-1 text-[10px] font-medium leading-none",
        p === "measured" ? "border-line-strong bg-line-strong text-fg" : "border-line-strong text-fg-3",
      )}
      title={p === "measured" ? "Recorded by the game in the save" : "Calculated by Fusion from recorded values"}
    >
      {p === "measured" ? "Measured" : "Calculated"}
    </span>
  );
}

function ParameterBrowser({
  selected,
  hasData,
  onChange,
}: {
  selected: ParameterId[];
  hasData: Map<ParameterId, boolean>;
  onChange: (p: ParameterId[]) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<ParameterId | null>(null);
  const terms = q.trim().toLowerCase();
  const shown = PARAMETERS.filter((p) => !terms || `${p.label} ${p.group} ${p.formula}`.toLowerCase().includes(terms));
  const groups = [...new Set(shown.map((p) => p.group))];
  const full = selected.length >= MAX_PARAMS;
  const toggle = (id: ParameterId) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <Panel
      title="Parameters"
      subtitle={`${selected.length} of ${MAX_PARAMS} plotted`}
      flush
      actions={
        selected.length > 0 && (
          <button type="button" className="link text-xs font-medium" onClick={() => onChange([])}>
            Clear
          </button>
        )
      }
    >
      <div className="border-b border-line p-3">
        <label className="relative block">
          <span className="sr-only">Filter parameters</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter parameters" className="field w-full pl-8" />
        </label>
      </div>
      {groups.map((g) => (
        <fieldset key={g} className="border-b border-line px-1 py-2 last:border-0">
          <legend className="px-3 pb-1 text-[11px] font-semibold text-fg-3">{g}</legend>
          {shown
            .filter((p) => p.group === g)
            .map((p) => {
              const on = selected.includes(p.id);
              const available = hasData.get(p.id) === true;
              const disabled = !available || (!on && full);
              return (
                <div key={p.id} className="rounded-md">
                  <div className={clsx("flex items-center gap-2 rounded-md px-2 py-1.5", !disabled && "hover:bg-elevated", on && "bg-accent-dim/60")}>
                    <input
                      id={`param-${p.id}`}
                      type="checkbox"
                      checked={on}
                      disabled={disabled}
                      onChange={() => toggle(p.id)}
                      className="size-3.5 accent-[var(--color-accent)]"
                    />
                    <label htmlFor={`param-${p.id}`} className={clsx("min-w-0 flex-1 truncate text-[13px]", disabled ? "text-fg-3" : "cursor-pointer")}>
                      {p.label}
                    </label>
                    {!available ? <span className="text-[10px] text-fg-3">no data</span> : <ProvenanceBadge p={p.provenance} />}
                    <button
                      type="button"
                      aria-expanded={open === p.id}
                      aria-label={`Definition of ${p.label}`}
                      onClick={() => setOpen(open === p.id ? null : p.id)}
                      className="rounded p-0.5 text-fg-3 hover:bg-line hover:text-fg"
                    >
                      <Info className="size-3.5" />
                    </button>
                  </div>
                  {open === p.id && <p className="mx-2 mb-1.5 rounded-md bg-elevated px-2.5 py-2 text-xs leading-5 text-fg-2">{p.formula}</p>}
                </div>
              );
            })}
        </fieldset>
      ))}
      {!shown.length && <p className="px-4 py-6 text-center text-xs text-fg-3">No parameter matches “{q}”.</p>}
    </Panel>
  );
}

function ConsoleButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="inline-flex size-7 items-center justify-center rounded-md text-fg-2 ring-1 ring-line-strong transition-colors hover:bg-elevated hover:text-fg disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function DriverBar({
  data,
  selected,
  colors,
  onChange,
}: {
  data: WorkspaceData;
  selected: number[];
  colors: { color: string; dashed: boolean }[];
  onChange: (ids: number[]) => void;
}) {
  const byId = new Map(data.drivers.map((d) => [d.id, d]));
  const rest = data.drivers.filter((d) => !selected.includes(d.id));
  const teams = [...new Map(data.drivers.filter((d) => d.teamId != null).map((d) => [d.teamId!, d.team!])).entries()];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {selected.map((id, i) => {
        const d = byId.get(id)!;
        return (
          <span
            key={id}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-elevated pl-2 pr-1 text-xs text-fg ring-1 ring-line-strong"
            title={`${d.name}, ${d.team ?? "no team"}`}
          >
            <span
              aria-hidden
              className="h-0.5 w-3 rounded-full"
              style={{ background: colors[i]?.dashed ? `repeating-linear-gradient(90deg,${colors[i].color} 0 3px,transparent 3px 5px)` : colors[i]?.color }}
            />
            <span className="font-mono text-[11px] font-semibold">{d.code}</span>
            <span className="hidden text-fg-3 sm:inline">P{d.position}</span>
            <button
              type="button"
              aria-label={`Remove ${d.name}`}
              onClick={() => onChange(selected.filter((x) => x !== id))}
              className="rounded p-0.5 text-fg-3 hover:bg-elevated hover:text-fg"
            >
              <X className="size-3" />
            </button>
          </span>
        );
      })}
      {selected.length < MAX_DRIVERS && rest.length > 0 && (
        <label className="relative inline-flex">
          <span className="sr-only">Add a driver</span>
          <Plus className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
          <select
            className="field field-dark h-7 w-[8.5rem] pl-7 text-xs"
            value=""
            onChange={(e) => e.target.value && onChange([...selected, Number(e.target.value)])}
          >
            <option value="">Add driver</option>
            {rest.map((d) => (
              <option key={d.id} value={d.id}>
                P{d.position} {d.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="inline-flex">
        <span className="sr-only">Preset</span>
        <select
          className="field field-dark h-7 w-[8.5rem] text-xs"
          value=""
          onChange={(e) => {
            const v = e.target.value;
            if (v === "top3") onChange(data.drivers.slice(0, 3).map((d) => d.id));
            else if (v === "top6") onChange(data.drivers.slice(0, 6).map((d) => d.id));
            else if (v.startsWith("team:"))
              onChange(
                data.drivers
                  .filter((d) => d.teamId === Number(v.slice(5)))
                  .map((d) => d.id)
                  .slice(0, MAX_DRIVERS),
              );
          }}
        >
          <option value="">Presets</option>
          <option value="top3">Top 3 in standings</option>
          <option value="top6">Top 6 in standings</option>
          <optgroup label="Teammates">
            {teams.map(([id, name]) => (
              <option key={id} value={`team:${id}`}>
                {name}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
    </div>
  );
}

function EventLegend() {
  const shapes: Record<string, string> = {
    circle: "rounded-full",
    emptyCircle: "rounded-full bg-transparent ring-[1.5px] ring-inset",
    diamond: "rotate-45 scale-[0.8]",
    emptyDiamond: "rotate-45 scale-[0.8] bg-transparent ring-[1.5px] ring-inset",
    rect: "",
    emptyRect: "bg-transparent ring-[1.5px] ring-inset",
  };
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-label="Event markers">
      {EVENT_ORDER.map((t) => {
        const s = EVENT_STYLE[t];
        const isPath = s.symbol.startsWith("path:");
        return (
          <li key={t} className="inline-flex items-center gap-1.5">
            {isPath ? (
              <X className="size-3" style={{ color: s.color }} strokeWidth={3} aria-hidden />
            ) : s.symbol === "triangle" ? (
              <span aria-hidden className="size-0 border-x-[5px] border-b-[8px] border-x-transparent" style={{ borderBottomColor: s.color }} />
            ) : (
              <span
                aria-hidden
                className={clsx("inline-block size-2", shapes[s.symbol])}
                style={{ background: s.symbol.startsWith("empty") ? "transparent" : s.color, color: s.color, ["--tw-ring-color" as string]: s.color }}
              />
            )}
            {EVENT_LABELS[t]}
          </li>
        );
      })}
    </ul>
  );
}

/** Range statistics of the readout, after the summary statistics of telemetry tools. Definitions: rangeStatistics(). */
type RangeStat = "mean" | "sd" | "change" | "slope";
const RANGE_STATS: Record<RangeStat, { label: string; subtitle: string; note: string }> = {
  mean: { label: "Mean (min to max)", subtitle: "Mean, with the lowest and highest value in brackets", note: "Positions show the mean to two decimals." },
  sd: { label: "Standard deviation", subtitle: "Population standard deviation: how far values spread around the mean", note: "Needs two values; lower means steadier." },
  change: { label: "Change", subtitle: "Last value in the range minus the first", note: "Needs two values. For positions, a negative change is an improvement." },
  slope: { label: "Trend per round", subtitle: "Least-squares slope of the value against the round", note: "Needs three values. A description of the range, not a forecast." },
};

function Readout({
  data,
  drivers,
  colors,
  defs,
  cursor,
  range,
  rangeLabel,
  zoomed,
}: {
  data: WorkspaceData;
  drivers: WorkspaceDriver[];
  colors: { color: string }[];
  defs: ParameterDef[];
  cursor: number;
  range: [number, number];
  rangeLabel: string;
  zoomed: boolean;
}) {
  const [mode, setMode] = useState<"cursor" | "range">("cursor");
  const [stat, setStat] = useState<RangeStat>("mean");
  const i = Math.min(Math.max(cursor, 0), data.rounds.length - 1);
  return (
    <Panel
      title={mode === "cursor" ? `Values at R${data.rounds[i]}` : `Summary, ${rangeLabel}`}
      subtitle={mode === "cursor" ? data.roundNames[i] : `${RANGE_STATS[stat].subtitle}${zoomed ? " (zoomed range)" : ""}`}
      flush
      actions={
        <div className="flex flex-wrap items-center gap-2">
        {mode === "range" && (
          <select
            aria-label="Range statistic"
            value={stat}
            onChange={(e) => setStat(e.target.value as RangeStat)}
            className="field h-7 py-0 text-xs"
          >
            {(Object.keys(RANGE_STATS) as RangeStat[]).map((k) => (
              <option key={k} value={k}>
                {RANGE_STATS[k].label}
              </option>
            ))}
          </select>
        )}
        <div className="inline-flex rounded-md bg-elevated p-0.5 text-xs font-medium" role="group" aria-label="Readout mode">
          {(["cursor", "range"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={clsx("rounded px-2 py-1 transition-colors", mode === m ? "bg-panel text-fg shadow-sm" : "text-fg-2 hover:text-fg")}
            >
              {m === "cursor" ? "At cursor" : "Range"}
            </button>
          ))}
        </div>
        </div>
      }
    >
      <TableWrap>
        <table className="table-data compact">
          <thead>
            <tr>
              <th>Driver</th>
              {defs.map((d) => (
                <th key={d.id} className="r" title={d.formula}>
                  {d.label}
                </th>
              ))}
              {mode === "cursor" && <th>Events</th>}
            </tr>
          </thead>
          <tbody>
            {drivers.map((d, di) => (
              <tr key={d.id}>
                <td>
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: colors[di]?.color }} />
                    <Link href={`/drivers/${d.id}`} className="font-medium hover:text-accent">
                      {d.lastName}
                    </Link>
                  </span>
                </td>
                {defs.map((def) => {
                  if (mode === "cursor")
                    return (
                      <td key={def.id} className="r num">
                        {fmtParam(def, data.channels[def.id][d.id]?.[i])}
                      </td>
                    );
                  const s = rangeStatistics((data.channels[def.id][d.id] ?? []).slice(range[0], range[1] + 1));
                  const sample = `${s.n} round${s.n === 1 ? "" : "s"} with a value`;
                  if (stat !== "mean") {
                    const v = s[stat];
                    const digits = stat === "change" ? def.decimals : Math.max(def.decimals, 2);
                    const text = v == null ? "—" : `${stat !== "sd" && v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;
                    return (
                      <td key={def.id} className="r num" title={sample}>
                        {text}
                        {v != null && stat === "slope" && <span className="ml-1 text-[11px] text-fg-3">/ round</span>}
                      </td>
                    );
                  }
                  return (
                    <td key={def.id} className="r num" title={sample}>
                      {fmtParam({ ...def, decimals: def.unit === "pos" ? 2 : def.decimals }, s.mean)}
                      {s.n > 1 && (
                        <span className="ml-1 text-[11px] text-fg-3">
                          ({fmtParam(def, s.min, { unit: false })} to {fmtParam(def, s.max, { unit: false })})
                        </span>
                      )}
                    </td>
                  );
                })}
                {mode === "cursor" && (
                  <td className="text-xs text-fg-2">
                    {data.events
                      .filter((e) => e.driverId === d.id && e.round === data.rounds[i])
                      .map((e) => EVENT_LABELS[e.type])
                      .join(", ") || <span className="text-fg-3">—</span>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      {mode === "range" && (
        <p className="border-t border-line px-4 py-2 text-[11px] text-fg-3">
          {RANGE_STATS[stat].note} Only rounds where the value exists are used; a retirement is never counted as a position.
        </p>
      )}
    </Panel>
  );
}

function Distribution({
  data,
  drivers,
  colors,
  range,
}: {
  data: WorkspaceData;
  drivers: WorkspaceDriver[];
  colors: { color: string }[];
  range: [number, number];
}) {
  const rows = drivers.map((d) => {
    const xs = (data.channels.finish[d.id] ?? []).slice(range[0], range[1] + 1).filter((v): v is number => v != null);
    return { d, xs, box: fiveNumber(xs), sd: stdDev(xs) };
  });
  if (!rows.some((r) => r.xs.length)) return <p className="py-10 text-center text-sm text-fg-3">No classified finishes in this range.</p>;
  return (
    <>
      <BoxPlot rows={rows.map((r, i) => ({ name: r.d.code, color: colors[i]?.color ?? teamColor(r.d.color), box: r.box, values: r.xs }))} />
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
        {rows.map((r) => (
          <li key={r.d.id} className="flex items-center justify-between gap-2 border-b border-line py-1">
            <span className="font-mono text-[11px] font-semibold">{r.d.code}</span>
            <span className="num text-fg-2" title="Median finish and standard deviation (spread) of classified finishes">
              {r.box ? `P${+r.box[2].toFixed(1)}` : "—"} <span className="text-fg-3">±{r.sd == null ? "—" : r.sd.toFixed(1)}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
