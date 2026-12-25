"use client";

import "@/components/stage/stage-analysis.css";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import clsx from "clsx";
import Link from "next/link";
import { Check, Download, Info, Link2, ListPlus, Plus, Search, X } from "lucide-react";
import { ChartFrame, type FrameEntity } from "@/components/charts/chart-frame";
import type { EChartInstance } from "@/components/charts/echart";
import { axisStyle, baseOption, lineSeries, type ChartCaps, type ChartEnv } from "@/components/charts/style";
import { FONT, MONO, type ChartTheme } from "@/components/charts/theme";
import { SERIES_COLORS, seriesCss } from "@/components/charts/palette";
import { Panel } from "@/components/ui/panel";
import { FactGrid, StripRows } from "@/components/charts/rows";
import { LinesLight, raceAt, type LinesData } from "@/components/stage/lines-light";
import { buttonClass, TableWrap } from "@/components/ui/misc";
import {
  EVENT_LABELS,
  PARAMETERS,
  PARAMETER_BY_ID,
  rangeStatistics,
  median,
  type ChannelSet,
  type EventType,
  type ParameterDef,
  type ParameterId,
  type RoundEvent,
} from "@/lib/analytics";
import { CHART_DEFAULTS, type ChartPrefs } from "@/lib/chart-prefs";
import { resolveSeriesColors } from "@/lib/color";
import type { SeasonCoverage } from "@/services/extended";
import { downloadCsv } from "@/lib/csv";
import { fmtNumber, fmtSigned } from "@/lib/format";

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
  /** What is shown, as the value of `?season=`. */
  view: string;
  /** "2028", or the years of a career. */
  span: string;
  rounds: number[];
  roundNames: string[];
  /** "R5", or "26 R5" where the rounds of several seasons follow one another. */
  ticks: string[];
  drivers: WorkspaceDriver[];
  channels: ChannelSet["channels"];
  events: RoundEvent[];
  /** Null over several seasons. */
  coverage: SeasonCoverage | null;
};

export const MAX_DRIVERS = 5;
export const MAX_PARAMS = 4;
const DEFAULT_PARAMS: ParameterId[] = ["gap_leader", "finish", "pole_gap_pct"];

/* Shape carries the meaning; colour only separates results (ink) from non-finishes (red) and absences (grey). */
// Shapes carry the meaning (colour is a second cue: a win is gold like P1 in the tables).
const CROSS = "M2,0 L5,3 L8,0 L10,2 L7,5 L10,8 L8,10 L5,7 L2,10 L0,8 L3,5 L0,2 Z";
const EVENT_STYLE: Record<EventType, { color: keyof ChartTheme; symbol: string; size: number }> = {
  win: { color: "gold", symbol: "circle", size: 9 },
  podium: { color: "ink", symbol: "emptyCircle", size: 8 },
  pole: { color: "ink", symbol: "diamond", size: 9 },
  fastest_lap: { color: "best", symbol: "triangle", size: 8 },
  sprint_win: { color: "gold", symbol: "emptyDiamond", size: 9 },
  dnf: { color: "neg", symbol: `path://${CROSS}`, size: 9 },
  dsq: { color: "neg", symbol: "rect", size: 8 },
  dns: { color: "muted", symbol: "emptyRect", size: 8 },
};
/** The same shapes as SVG around 0,0, for the legend of an exported picture. */
function eventMark(type: EventType, theme: ChartTheme): string {
  const s = EVENT_STYLE[type];
  const color = theme[s.color] as string;
  const paint = s.symbol.startsWith("empty") ? `fill="none" stroke="${color}" stroke-width="1.5"` : `fill="${color}"`;
  const kind = s.symbol.replace("empty", "").toLowerCase();
  if (kind.startsWith("path:")) return `<path d="${CROSS}" transform="translate(-4.5 -4.5) scale(.9)" ${paint}/>`;
  if (kind === "circle") return `<circle r="4.2" ${paint}/>`;
  if (kind === "rect") return `<rect x="-4" y="-4" width="8" height="8" ${paint}/>`;
  return `<path d="${kind === "triangle" ? "M0 -4.500L4.500 4H-4.500Z" : "M0 -5L5 0L0 5L-5 0Z"}" ${paint}/>`;
}
/** The same colours for the legend in the page. */
const EVENT_CSS: Partial<Record<keyof ChartTheme, string>> = { gold: "var(--color-gold)", ink: "var(--color-fg)", best: "var(--color-best)", neg: "var(--color-neg)", muted: "var(--color-fg-3)" };
/** Height of one event in the lane; a round holds four at most (win, pole, fastest lap, sprint win). */
const EVENT_STEP = 9;
const EVENT_ORDER: EventType[] = ["win", "podium", "pole", "fastest_lap", "sprint_win", "dnf", "dsq", "dns"];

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
      return def.decimals ? fmtNumber(v, def.decimals) : `P${v}`;
    case "stage":
      return `Q${v}`;
    case "%":
      return `${fmtSigned(v, def.decimals)}${unit ? " %" : ""}`;
    case "places":
      return fmtSigned(v, Number.isInteger(v) ? 0 : 1);
    case "pts":
      return `${fmtNumber(v, Number.isInteger(v) ? 0 : 1)}${unit ? " pts" : ""}`;
  }
}

function parseList(raw: string | null): number[] {
  return (raw ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
}

export function AnalysisWorkspace({ data }: { data: WorkspaceData }) {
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

  // Selection lives in the URL so a view can be bookmarked and shared (?d=ids&p=parameters, or ?team=id).
  const selected = useMemo(() => {
    const ids = [...new Set(parseList(params.get("d")))].filter((id) => driverById.has(id));
    const [team] = parseList(params.get("team"));
    const mates = team ? data.drivers.filter((d) => d.teamId === team).map((d) => d.id) : [];
    return (ids.length ? ids : mates.length ? mates : data.drivers.slice(0, 3).map((d) => d.id)).slice(0, MAX_DRIVERS);
  }, [params, driverById, data.drivers]);
  const paramIds = useMemo(() => {
    const ids = (params.get("p") ?? "")
      .split(",")
      .filter((p): p is ParameterId => PARAMETER_BY_ID.has(p as ParameterId) && hasData.get(p as ParameterId) === true);
    const fallback = DEFAULT_PARAMS.filter((p) => hasData.get(p));
    return [...new Set(ids.length ? ids : fallback)].slice(0, MAX_PARAMS);
  }, [params, hasData]);

  const [chosen, setLead] = useState<ParameterId | null>(null);
  /** The measure the picture shows: the one chosen for it, or the first. */
  const lead = chosen && paramIds.includes(chosen) ? chosen : (paramIds[0] ?? null);
  const update = useCallback(
    (next: { d?: number[]; p?: ParameterId[] }) => {
      const sp = new URLSearchParams(params);
      if (next.d) sp.set("d", next.d.join(","));
      if (next.p) {
        sp.set("p", next.p.join(","));
        // A measure that has just been added is the one to look at.
        const added = next.p.find((id) => !paramIds.includes(id));
        if (added) setLead(added);
      }
      // All data is already here, so the address changes without asking the server again.
      window.history.replaceState(null, "", `${pathname}?${sp.toString()}`);
    },
    [params, pathname, paramIds],
  );

  const n = data.rounds.length;
  const [cursor, setCursor] = useState(n - 1);
  const [range, setRange] = useState<[number, number]>([0, n - 1]);

  const drivers = useMemo(() => selected.map((id) => driverById.get(id)!), [selected, driverById]);
  const defs = useMemo(() => paramIds.map((id) => PARAMETER_BY_ID.get(id)!), [paramIds]);
  // One colour per driver for every chart, table key and the box plot (resolveSeriesColors: team colours, or the palette).
  const colors = useMemo(() => {
    const ds = selected.map((id) => driverById.get(id)!);
    const { colors: cs } = resolveSeriesColors(
      ds.map((d) => ({ color: d.color, team: d.team ?? d.id })),
      SERIES_COLORS,
    );
    return cs.map((color, i) => ({ hex: color, color: seriesCss(color, `driver-${ds[i].id}`) }));
  }, [selected, driverById]);

  const build = useCallback((env: ChartEnv) => buildOption(env, data, drivers, defs, colors), [data, drivers, defs, colors]);
  const entities = useMemo<FrameEntity[]>(() => drivers.map((d, i) => ({ key: `driver-${d.id}`, name: d.lastName, color: colors[i].hex })), [drivers, colors]);
  const chartRef = useRef<EChartInstance | null>(null);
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
  const plotted = () => ({
    head: ["Round", "Grand Prix", ...drivers.flatMap((d) => defs.map((def) => `${d.lastName}, ${def.label}`))],
    rows: data.rounds.slice(range[0], range[1] + 1).map((r, k) => [data.ticks[range[0] + k], data.roundNames[range[0] + k], ...drivers.flatMap((d) => defs.map((def) => {
      const v = data.channels[def.id][d.id]?.[range[0] + k];
      return v == null ? null : +v.toFixed(3);
    }))]),
  });

  const exportCsv = () => {
    const head = ["round", "grand_prix", "driver", "team", "parameter", "unit", "provenance", "value"];
    const rows: (string | number | null)[][] = [];
    for (let i = range[0]; i <= range[1]; i++)
      for (const d of drivers)
        for (const def of defs) {
          const v = data.channels[def.id][d.id]?.[i];
          rows.push([data.ticks[i].replace("R", ""), data.roundNames[i], d.name, d.team ?? "", def.label, def.unit, def.provenance, v == null ? null : +v.toFixed(6)]);
        }
    downloadCsv(`fusion-analysis-${data.span}-${data.ticks[range[0]]}-${data.ticks[range[1]]}`, head, rows);
  };

  const marks = useCallback(
    (theme: ChartTheme) => EVENT_ORDER.filter((t) => data.events.some((e) => e.type === t && selected.includes(e.driverId))).map((t) => ({ name: EVENT_LABELS[t], color: "", mark: eventMark(t, theme) })),
    [data.events, selected],
  );
  const sheet = useRef<HTMLDialogElement>(null);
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
  const rangeLabel = `${data.ticks[range[0]]}–${data.ticks[range[1]]}`;

  /** The picture and the chart share one cursor. */
  const point = (i: number) => {
    setCursor(i);
    const chart = chartRef.current;
    if (!chart || chart.isDisposed()) return;
    const x = chart.convertToPixel({ xAxisIndex: 0 }, i) as unknown as number;
    if (Number.isFinite(x)) chart.dispatchAction({ type: "showTip", x, y: 90 });
  };

  return (
    <>
    <Opening data={data} drivers={drivers} colors={colors} defs={defs} lead={lead} choose={setLead} cursor={cursor} range={range} point={point} leave={() => { const chart = chartRef.current; if (chart && !chart.isDisposed()) chart.dispatchAction({ type: "hideTip" }); }} />
    <div className="space-y-10">
      <dialog ref={sheet} aria-label="Parameters" className="sheet scope-sheet" onClick={(e) => e.target === sheet.current && sheet.current?.close()}>
        <form method="dialog" className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-panel px-4 py-2">
          <span className="text-[0.8125rem] text-fg-2">The chart follows every tick.</span>
          <button className={buttonClass("primary", "sm")}>Done</button>
        </form>
        <div className="px-4 pb-6"><ParameterBrowser selected={paramIds} hasData={hasData} onChange={(p) => update({ p })} /></div>
      </dialog>

        <section className="scope" aria-label="Analysis console">
            {defs.length && drivers.length ? (
              <ChartFrame
                id="analysis"
                title={`${defs.map((d) => d.label).join(", ")}, ${data.span}`}
                subtitle={`${drivers.map((d) => d.name).join(", ")}, by round`}
                build={build}
                height={(p) => layout(defs.length, drivers.length, p).total}
                caps={CONSOLE_CAPS}
                entities={entities}
                marks={marks}
                steps={n}
                zoomKey={data.view}
                cursorY={90}
                onInit={onInit}
                ariaLabel={`${defs.map((d) => d.label).join(", ")} by round for ${drivers.map((d) => d.lastName).join(", ")}`}
                describe={(i) => `${data.roundNames[i]}: ${drivers.map((d) => `${d.lastName} ${defs.map((def) => `${def.short} ${fmtParam(def, data.channels[def.id][d.id]?.[i])}`).join(", ")}`).join("; ")}`}
                table={plotted}
                toolbar={
                  <div className="scope-line">
                    <DriverBar data={data} selected={selected} colors={colors} onChange={(d) => update({ d })} />
                    <span className="-ml-3 flex items-center">
                      <ConsoleButton label="Download the plotted values as CSV, one row per value" onClick={exportCsv}>
                        <Download className="size-4" strokeWidth={1.75} />
                      </ConsoleButton>
                      <ConsoleButton label={copied ? "Link copied" : "Copy a link to this view"} onClick={copyLink}>
                        {copied ? <Check className="size-4" strokeWidth={1.75} /> : <Link2 className="size-4" strokeWidth={1.75} />}
                      </ConsoleButton>
                    </span>
                    <MeasureBar defs={defs} hasData={hasData} onChange={(p) => update({ p })} browse={() => sheet.current?.showModal()} />
                  </div>
                }
              />
            ) : (
              <>
                <div className="scope-line">
                  <DriverBar data={data} selected={selected} colors={colors} onChange={(d) => update({ d })} />
                  <MeasureBar defs={defs} hasData={hasData} onChange={(p) => update({ p })} browse={() => sheet.current?.showModal()} />
                </div>
                <div className="flex h-64 items-center justify-center text-sm text-fg-3">Choose at least one driver and one measure.</div>
              </>
            )}
          <div id="console-help" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.6875rem] text-fg-3">
            <EventLegend />
            <span className="ml-auto hidden md:inline">
              Shift and scroll or the slider zoom, dragging pans, <kbd className="kbd-dark">←</kbd> <kbd className="kbd-dark">→</kbd> move the cursor.
            </span>
          </div>
        </section>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Readout data={data} drivers={drivers} colors={colors} defs={defs} cursor={cursor} range={range} rangeLabel={rangeLabel} zoomed={zoomed} />
          <Panel title="Finishing positions" subtitle={rangeLabel} source="One dot per classified finish, the line is the median.">
            <Distribution data={data} drivers={drivers} colors={colors} range={range} />
          </Panel>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Parameter definitions" subtitle="Stored values come from the save; calculated ones use these formulas">
            <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {defs.map((d) => (
                <div key={d.id} className="min-w-0">
                  <dt className="flex items-center gap-2 text-[0.8125rem] font-semibold">
                    {d.label} <ProvenanceBadge p={d.provenance} />
                  </dt>
                  <dd className="mt-0.5 text-xs leading-5 text-fg-2">{d.formula}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-fg-3">
              An F1 Manager 24 save holds no lap-by-lap times, tyre wear, car telemetry or positions on track of past races, so none are shown.{" "}
              <Link href="/docs/methodology#parameters" className="link">
                Methodology
              </Link>
            </p>
          </Panel>
          {data.coverage && <Panel title="Rounds with data" source="Completed rounds of this season. The game deletes qualifying and practice results when a season ends.">
            <FactGrid
              cols={1}
              items={[
                { label: "Race results", value: n },
                { label: "Grid positions", value: data.coverage.grid },
                { label: "Qualifying lap times", value: data.coverage.qualiLaps },
                { label: "Practice sessions", value: data.coverage.practice },
                { label: "Pit stops", value: data.coverage.pitStops },
              ].map((x) => ({ ...x, value: `${x.value} of ${Math.max(data.coverage!.completed, n)}` }))}
            />
          </Panel>}
        </div>
    </div>
    </>
  );
}

/** The chosen lines themselves, as large as the window, with the figures of the race pointed at. */
function Opening({ data, drivers, colors, defs, lead, choose, cursor, range, point, leave }: {
  data: WorkspaceData; drivers: WorkspaceDriver[]; colors: { hex: string; color: string }[]; defs: ParameterDef[]; lead: ParameterId | null; choose: (id: ParameterId) => void;
  cursor: number; range: [number, number]; point: (i: number) => void; leave: () => void;
}) {
  const n = data.rounds.length;
  const i = Math.min(Math.max(cursor, 0), n - 1);
  const def = lead ? PARAMETER_BY_ID.get(lead)! : null;
  const picture = useMemo<LinesData | null>(() => {
    if (!def || !drivers.length) return null;
    const of = (id: number) => data.channels[def.id][id] ?? [];
    const all = drivers.flatMap((d) => of(d.id).filter((v): v is number => v != null));
    if (!all.length) return null;
    const pos = def.unit === "pos";
    const from = pos ? 1 : def.unit === "stage" ? 1 : Math.min(0, ...all);
    const to = def.unit === "stage" ? 3 : Math.max(...all, from + 1);
    const rounds = (id: number, ...types: EventType[]) => [...new Set(data.events.filter((e) => e.driverId === id && types.includes(e.type)).map((e) => data.rounds.indexOf(e.round)))];
    const chosen = new Set(drivers.map((d) => d.id));
    return {
      measure: def.id,
      lines: drivers.map((d, k) => ({ id: d.id, code: d.code, color: colors[k].hex, values: of(d.id), wins: rounds(d.id, "win"), outs: rounds(d.id, "dnf", "dsq") })),
      rest: data.drivers.filter((d) => !chosen.has(d.id)).map((d) => of(d.id)),
      races: n, at: i, range, down: pos, lo: from, hi: to,
      says: { top: fmtParam(def, pos ? from : to), foot: fmtParam(def, pos ? to : from), at: data.ticks[i] },
    };
  }, [data, def, drivers, colors, n, i, range]);
  const reads = def && `A line is a driver, race by race, the newest nearest. ${def.unit === "pos" ? "The better the place, the higher." : "The more, the higher."} Gold is a win, orange not classified, thin lines are the others.`;
  const says = def ? `${data.roundNames[i]}: ${drivers.map((d) => `${d.lastName} ${fmtParam(def, data.channels[def.id][d.id]?.[i])}`).join(", ")}` : "";
  return (
    <header
      className="stage lines"
      style={{ "--slab": "var(--color-accent)" } as CSSProperties}
      onPointerMove={(e) => {
        if (!(e.target instanceof HTMLCanvasElement) || n < 2) return;
        const b = e.target.getBoundingClientRect();
        const k = raceAt(e.clientX - b.left, b.width, n);
        if (k !== i) point(k);
      }}
      onPointerLeave={leave}
    >
      {picture && <LinesLight data={picture} label={`${def!.label} of ${drivers.map((d) => d.name).join(", ")}, ${data.span}, as lines from race to race. ${says}`} />}
      <div className="lines-top">
        <p className="stage-kicker">{data.span}<span>{n} {n === 1 ? "race" : "races"}</span></p>
        <h1 className="stage-title"><span>Analysis</span></h1>
        {defs.length > 0 && <div className="lines-pick" role="group" aria-label="Measure in the picture">
          {defs.map((d) => <button key={d.id} type="button" aria-pressed={d.id === lead} onClick={() => choose(d.id)}>{d.label}</button>)}
        </div>}
      </div>
      {def && <div className="lines-now">
        <p><b>{data.roundNames[i]}</b> {def.label.toLowerCase()}</p>
        <dl style={{ "--many": drivers.length, "--long": Math.max(2, ...drivers.map((d) => fmtParam(def, data.channels[def.id][d.id]?.[i], { unit: false }).length)) } as CSSProperties}>
          {drivers.map((d, k) => (
            <div key={d.id} style={{ "--line": colors[k].color } as CSSProperties}>
              <dt>{d.lastName}</dt>
              <dd>{fmtParam(def, data.channels[def.id][d.id]?.[i], { unit: false })}</dd>
            </div>
          ))}
        </dl>
        <p className="stage-reads">{reads}</p>
        {n > 1 && <input className="lines-scrub no-print" type="range" min={0} max={n - 1} value={i} aria-label="Race" aria-valuetext={says} style={{ "--at": `${(i / (n - 1)) * 100}%` } as CSSProperties} onChange={(e) => point(Number(e.target.value))} onBlur={leave} />}
      </div>}
    </header>
  );
}

// ------------------------------------------------------------------------------------------------
// Chart option: one ECharts instance with a grid per parameter plus an event lane, so all panels
// share one x axis cursor and one zoom range (linked axis pointers and data zoom).
// ------------------------------------------------------------------------------------------------

/** Text grows with the chosen size, so the plots move apart with it. A chosen height is shared out among the plots. */
function layout(params: number, drivers: number, prefs: ChartPrefs) {
  const extra = prefs.fontSize - CHART_DEFAULTS.fontSize;
  const top = 56 + extra * 2;
  const gap = 60 + extra * 3;
  const lane = Math.max(56, drivers * (EVENT_STEP * 4 + extra) + 4);
  const natural = params <= 1 ? 380 : params === 2 ? 230 : 180;
  const h = prefs.height ? Math.max(70, (prefs.height - top - lane - 62) / Math.max(1, params) - gap) : natural;
  const tops = Array.from({ length: params }, (_, i) => top + i * (h + gap));
  const laneTop = top + params * (h + gap);
  return { h, lane, tops, laneTop, total: laneTop + lane + 62 };
}

const CONSOLE_CAPS: ChartCaps = { step: true, labels: true, zoom: true };

function buildOption(env: ChartEnv, data: WorkspaceData, drivers: WorkspaceDriver[], defs: ParameterDef[], colors: { hex: string }[]): Record<string, unknown> {
  const { theme, prefs } = env;
  const C = { text: theme.text, muted: theme.muted, ink: theme.ink, font: FONT };
  const size = prefs.fontSize;
  const L = layout(defs.length, drivers.length, { ...prefs, height: env.height });
  const paint = drivers.map((d, i) => env.color(colors[i].hex, `driver-${d.id}`));
  const base = baseOption(env);
  const xStyle = axisStyle(env, "x");
  const yStyle = axisStyle(env, "y");
  const rule = { show: prefs.grid, lineStyle: yStyle.splitLine.lineStyle };
  const left = Math.round(58 + (size - 11) * 4);
  const labels = data.ticks;
  const grids = [...L.tops.map((top) => ({ top, height: L.h })), { top: L.laneTop, height: L.lane }].map((g) => ({
    ...g,
    left,
    right: 22,
    containLabel: false,
  }));
  const all = grids.map((_, i) => i);
  const xAxis = grids.map((_, i) => ({
    type: "category",
    gridIndex: i,
    data: labels,
    boundaryGap: true,
    ...xStyle,
    axisLabel: { ...xStyle.axisLabel, show: xStyle.axisLabel.show && i === grids.length - 1 },
    splitLine: rule,
    axisPointer: { show: true, type: "line", lineStyle: { color: theme.pointer, width: 1 }, label: { show: false } },
  }));
  // Position axes get the ticks a results sheet uses (P1, then every 5th; every place on short ranges) instead of
  // ECharts' multiples of 3, which put P1 next to P3.
  const posTicks = (def: ParameterDef) => {
    const vals = drivers.flatMap((dr) => (data.channels[def.id][dr.id] ?? []).filter((v): v is number => v != null));
    const max = Math.max(1, ...vals);
    if (max <= 8) return Array.from({ length: Math.ceil(max) }, (_, k) => k + 1);
    const ticks = [1, ...Array.from({ length: Math.floor(max / 5) }, (_, k) => (k + 1) * 5)];
    // The lowest place reached is named as well, unless it would touch the tick above it.
    return max - ticks.at(-1)! >= 2 ? [...ticks, Math.ceil(max)] : ticks;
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
        ...yStyle.axisLabel,
        ...(d.unit === "pos" && !d.decimals ? { customValues: posTicks(d) } : {}),
        formatter: (v: number) => (d.unit === "pos" && !d.decimals ? `P${v}` : d.unit === "stage" ? `Q${v}` : `${String(+v.toFixed(2)).replace("-", "−")}${d.unit === "%" ? " %" : ""}`),
      },
      splitLine: rule,
    })),
    {
      type: "category",
      gridIndex: defs.length,
      data: drivers.map((d) => d.code),
      inverse: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: C.text, fontSize: size, fontFamily: MONO },
      splitLine: rule,
    },
  ];
  const title = [
    ...defs.map((d, i) => ({
      text: d.label,
      subtext: `${d.provenance === "measured" ? "Stored" : "Calculated"}, ${d.unit === "pos" ? "position" : d.unit === "stage" ? "last stage reached" : d.unit === "pts" ? "points" : d.unit}`,
      left,
      top: L.tops[i] - 48 - (size - 11) * 2,
      itemGap: 5,
      textStyle: { color: C.ink, fontSize: size + 5, lineHeight: size + 7, fontWeight: 800, fontFamily: C.font },
      subtextStyle: { color: C.muted, fontSize: size, fontFamily: C.font },
    })),
    {
      text: "Events",
      left,
      top: L.laneTop - 30 - (size - 11),
      textStyle: { color: C.ink, fontSize: size + 5, fontWeight: 800, fontFamily: C.font },
    },
  ];

  const series: object[] = [];
  defs.forEach((def, gi) => {
    drivers.forEach((d, di) => {
      const look = lineSeries(env, CONSOLE_CAPS, { color: paint[di], points: data.rounds.length, onlyPoint: (i) => isolated(data.channels[def.id][d.id] ?? [], i) });
      series.push({
        ...look,
        // The tube of a scope: the line burns, its glow reaches far.
        lineStyle: { ...look.lineStyle, ...(theme.name === "dark" ? { shadowBlur: 22, shadowColor: paint[di] } : {}) },
        id: `${def.id}-${d.id}`,
        name: d.code,
        xAxisIndex: gi,
        yAxisIndex: gi,
        data: data.channels[def.id][d.id] ?? [],
        label: look.label && { ...look.label, formatter: (p: { value: number }) => fmtParam(def, p.value, { unit: false }) },
        animation: false,
        ...(def.unit === "places" || def.id === "teammate_gap_pct"
          ? { markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: theme.zero, type: "solid" }, data: [{ yAxis: 0 }] } }
          : {}),
      });
    });
  });
  // The white core of every line, over all of them, so that they burn where they cross.
  if (theme.name === "dark" && prefs.shape !== "bar" && prefs.lineStyle === "solid")
    for (const s of [...series] as { id: string; symbolSize?: unknown }[]) series.push({ ...s, id: `${s.id}-core`, silent: true, symbol: "none", label: undefined, markLine: undefined, areaStyle: undefined, lineStyle: { width: Math.max(0.6, prefs.lineWidth * 0.4), color: "#ffffff", opacity: 0.8 }, emphasis: { disabled: true }, z: 4 });
  const roundIdx = new Map(data.rounds.map((r, i) => [r, i]));
  const driverIdx = new Map(drivers.map((d, i) => [d.id, i]));
  const shownEvents = data.events.filter((e) => driverIdx.has(e.driverId) && roundIdx.has(e.round));
  for (const type of EVENT_ORDER) {
    const pts = shownEvents
      .filter((e) => e.type === type)
      .map((e) => {
        // Events of one round stand above each other, so they stay apart however narrow a round is.
        const same = EVENT_ORDER.filter((t) => shownEvents.some((o) => o.type === t && o.driverId === e.driverId && o.round === e.round));
        return { value: [roundIdx.get(e.round)!, driverIdx.get(e.driverId)!], symbolOffset: [0, (same.indexOf(type) - (same.length - 1) / 2) * EVENT_STEP] };
      });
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
      itemStyle: s.symbol.startsWith("empty") ? { color: theme.surface, borderColor: theme[s.color], borderWidth: 1.5 } : { color: theme[s.color], borderColor: theme[s.color] },
      animation: false,
      z: 5,
    });
  }

  return {
    ...base,
    animation: false,
    title,
    grid: grids,
    xAxis,
    yAxis,
    series,
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    dataZoom: [
      { type: "inside", xAxisIndex: all, zoomOnMouseWheel: "shift", moveOnMouseWheel: false, moveOnMouseMove: true },
      {
        type: "slider",
        show: !env.exporting,
        xAxisIndex: all,
        bottom: 10,
        height: 18,
        left,
        right: 22,
        borderColor: theme.axis,
        backgroundColor: "transparent",
        fillerColor: "rgba(140,152,168,0.16)",
        dataBackground: { lineStyle: { color: theme.dimmed }, areaStyle: { color: "transparent" } },
        selectedDataBackground: { lineStyle: { color: theme.muted }, areaStyle: { color: "transparent" } },
        handleStyle: { color: theme.line, borderColor: theme.muted },
        moveHandleStyle: { color: theme.dimmed },
        textStyle: { color: C.muted, fontSize: 11 },
        labelFormatter: (i: number) => labels[i] ?? "",
        brushSelect: true,
      },
    ],
    tooltip: {
      ...base.tooltip,
      formatter: (p: { dataIndex: number; value?: unknown } | { dataIndex: number; axisValue?: string }[]) => {
        const i = Array.isArray(p) ? labels.indexOf(p[0]?.axisValue ?? "") : Array.isArray(p.value) ? (p.value[0] as number) : p.dataIndex;
        return tooltipHtml(theme, data, drivers, defs, paint, i);
      },
    },
  };
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Cursor readout: every plotted parameter for every selected driver at one round. */
function tooltipHtml(theme: ChartTheme, data: WorkspaceData, drivers: WorkspaceDriver[], defs: ParameterDef[], paint: string[], i: number) {
  if (i < 0 || data.rounds[i] == null) return "";
  const head = `<div style="font-weight:600;margin-bottom:4px">${data.ticks[i]} ${esc(data.roundNames[i])}</div>`;
  const th = defs.map((d) => `<th style="text-align:right;padding:0 0 3px 10px;color:${theme.muted};font-weight:500">${esc(d.short)}</th>`).join("");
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
      return `<tr><td style="padding:1px 0"><span style="display:inline-block;width:8px;height:2px;margin-right:6px;vertical-align:middle;background:${paint[di]}"></span>${esc(d.code)}</td>${tds}<td style="padding-left:10px;color:${theme.muted}">${esc(ev)}</td></tr>`;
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
        "inline-flex h-4 items-center rounded-sm border px-1 text-[0.6875rem] font-medium leading-none",
        p === "measured" ? "border-line-strong bg-line-strong text-fg" : "border-line-strong text-fg-3",
      )}
      title={p === "measured" ? "Recorded by the game in the save" : "Calculated by Fusion from recorded values"}
    >
      {p === "measured" ? "Stored" : "Calculated"}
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
  const uid = useId();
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
        <div key={g} role="group" aria-label={g} className="border-b border-line px-1 py-2 last:border-0">
          <p className="px-2 pb-1 text-[0.6875rem] font-semibold text-fg-3">{g}</p>
          {shown
            .filter((p) => p.group === g)
            .map((p) => {
              const on = selected.includes(p.id);
              const available = hasData.get(p.id) === true;
              const disabled = !available || (!on && full);
              return (
                <div key={p.id} className="rounded-md">
                  <div className={clsx("flex items-center gap-2 rounded-md px-2 py-1", !disabled && "hover:bg-elevated", on && "bg-accent-dim/60")}>
                    <input
                      id={`${uid}${p.id}`}
                      type="checkbox"
                      checked={on}
                      disabled={disabled}
                      onChange={() => toggle(p.id)}
                      className="tick -mx-1.5 -my-1 shrink-0"
                    />
                    <label htmlFor={`${uid}${p.id}`} className={clsx("min-w-0 flex-1 truncate text-[0.8125rem]", disabled ? "text-fg-3" : "cursor-pointer")}>
                      {p.label}
                    </label>
                    {(!available || p.provenance === "measured") && <span className="shrink-0 text-[0.6875rem] text-fg-3">{available ? "stored" : "no data"}</span>}
                    <button
                      type="button"
                      aria-expanded={open === p.id}
                      aria-label={`Definition of ${p.label}`}
                      onClick={() => setOpen(open === p.id ? null : p.id)}
                      className="rounded -m-[3px] p-[5px] text-fg-3 hover:bg-line hover:text-fg"
                    >
                      <Info className="size-3.5" />
                    </button>
                  </div>
                  {open === p.id && <p className="mx-2 mb-1.5 rounded-md bg-elevated px-2.5 py-2 text-xs leading-5 text-fg-2">{p.formula}</p>}
                </div>
              );
            })}
        </div>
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
      className="icon-btn disabled:cursor-not-allowed disabled:opacity-35"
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
  colors: { color: string }[];
  onChange: (ids: number[]) => void;
}) {
  const byId = new Map(data.drivers.map((d) => [d.id, d]));
  const rest = data.drivers.filter((d) => !selected.includes(d.id));
  const teams = [...new Map(data.drivers.filter((d) => d.teamId != null).map((d) => [d.teamId!, d.team!])).entries()];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
      {selected.map((id, i) => {
        const d = byId.get(id)!;
        return (
          <span key={id} className="scope-driver" style={{ "--line": colors[i]?.color } as CSSProperties} title={`${d.name}, ${d.team ?? "no team"}, P${d.position}`}>
            <b>{d.lastName}</b>
            <button type="button" aria-label={`Remove ${d.name}`} onClick={() => onChange(selected.filter((x) => x !== id))}>
              <X className="size-3.5" />
            </button>
          </span>
        );
      })}
      {selected.length < MAX_DRIVERS && rest.length > 0 && (
        <label className="relative inline-flex">
          <span className="sr-only">Add a driver</span>
          <Plus className="pointer-events-none absolute left-0 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
          <select
            className="scope-pick w-[7.25rem] pl-5"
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
          className="scope-pick w-[5.5rem]"
          value=""
          onChange={(e) => {
            const v = e.target.value;
            if (v === "top3") onChange(data.drivers.slice(0, 3).map((d) => d.id));
            else if (v === "top5") onChange(data.drivers.slice(0, 5).map((d) => d.id));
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
          <option value="top5">Top 5 in standings</option>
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

/** The plotted measures as words, and a list to add another. All of them with their definitions stand in the sheet. */
function MeasureBar({ defs, hasData, onChange, browse }: { defs: ParameterDef[]; hasData: Map<ParameterId, boolean>; onChange: (p: ParameterId[]) => void; browse: () => void }) {
  const ids = defs.map((d) => d.id);
  const rest = PARAMETERS.filter((p) => !ids.includes(p.id) && hasData.get(p.id));
  return (
    <div className="scope-measures">
      {defs.map((d) => (
        <span key={d.id} className="scope-measure">
          {d.label}
          <button type="button" aria-label={`Remove ${d.label}`} onClick={() => onChange(ids.filter((x) => x !== d.id))}>
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      {ids.length < MAX_PARAMS && rest.length > 0 && (
        <label className="relative inline-flex">
          <span className="sr-only">Add a measure</span>
          <Plus className="pointer-events-none absolute left-0 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
          <select className="scope-pick w-[8.25rem] pl-5" value="" onChange={(e) => e.target.value && onChange([...ids, e.target.value as ParameterId])}>
            <option value="">Add measure</option>
            {[...new Set(rest.map((p) => p.group))].map((g) => (
              <optgroup key={g} label={g}>
                {rest.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      <button type="button" onClick={browse} className="scope-pick inline-flex items-center gap-1.5 hover:text-fg">
        <ListPlus className="size-3.5" aria-hidden /> All measures
      </button>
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
        const s = { ...EVENT_STYLE[t], color: EVENT_CSS[EVENT_STYLE[t].color]! };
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
      title={mode === "cursor" ? `Values at ${data.ticks[i]}` : `Summary, ${rangeLabel}`}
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
              className={clsx("rounded px-2 py-1 transition-colors", mode === m ? "bg-panel text-fg" : "text-fg-2 hover:text-fg")}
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
                    <Link href={`/drivers/${d.id}?season=${data.view}`} className="font-medium hover:text-accent">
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
                    const text = v == null ? "—" : stat === "sd" ? fmtNumber(v, digits) : fmtSigned(v, digits);
                    return (
                      <td key={def.id} className="r num" title={sample}>
                        {text}
                        {v != null && stat === "slope" && <span className="ml-1 text-[0.6875rem] text-fg-3">/ round</span>}
                      </td>
                    );
                  }
                  return (
                    <td key={def.id} className="r num" title={sample}>
                      {fmtParam({ ...def, decimals: def.unit === "pos" ? 2 : def.decimals }, s.mean)}
                      {s.n > 1 && (
                        <span className="ml-1 text-[0.6875rem] text-fg-3">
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
        <p className="border-t border-line px-4 py-2 text-[0.6875rem] text-fg-3">
          {RANGE_STATS[stat].note} Only rounds where the value exists are used; a retirement is never counted as a position.
        </p>
      )}
    </Panel>
  );
}

function Distribution({ data, drivers, colors, range }: { data: WorkspaceData; drivers: WorkspaceDriver[]; colors: { color: string }[]; range: [number, number] }) {
  const rows = drivers.map((d, i) => {
    const xs = (data.channels.finish[d.id] ?? []).slice(range[0], range[1] + 1);
    const values = xs.filter((v): v is number => v != null);
    const mid = median(values);
    return { key: d.id, label: d.lastName, color: colors[i].color, dot: colors[i].color, values, median: mid, text: mid == null ? "—" : `P${fmtNumber(mid, Number.isInteger(mid) ? 0 : 1)}`, sub: `${values.length} of ${xs.length}` };
  });
  if (!rows.some((r) => r.values.length)) return <p className="py-6 text-[0.8125rem] text-fg-3">No classified finishes in this range.</p>;
  return <StripRows invert min={1} max={Math.max(20, ...rows.flatMap((r) => r.values))} labelWidth="8rem" valueWidth="7rem" rows={rows} ticks={[1, 5, 10, 15, 20].map((p) => ({ at: p, label: `P${p}` }))} />;
}
