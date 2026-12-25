"use client";

import { onScale, textScale } from "@/lib/text-scale";
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import clsx from "clsx";
import { ChartSpline, Maximize2, Minimize2, Pause, Play, RotateCcw, SlidersHorizontal, Table2, X } from "lucide-react";
import { buttonClass } from "@/components/ui/misc";
import { mergePrefs, type ChartPrefs } from "@/lib/chart-prefs";
import { luminance } from "@/lib/color";
import { EChart, motionAllowed, type EChartInstance } from "./echart";
import type { Ground, LegendItem } from "./export";
import { ExportMenu, type ChartTable } from "./export-menu";
import type { ChartEntity } from "./look-panel";
import type { ChartCaps, ChartEnv } from "./style";
import { CHART_THEMES, type ChartTheme } from "./theme";
import { resolveColor, useChartPrefs, useChartTheme, useEntityColors } from "./use-chart";

/** Loaded when someone opens the settings of a chart. */
const LookControls = lazy(() => import("./look-panel").then((m) => ({ default: m.LookControls })));

export type FrameEntity = { key: string; name: string; /** Original colour, for the dark surface. */ color: string };
/** The first press marks a place, the second one another; the third begins anew, and the same place twice lets go. */
const withMark = (l: number[], i: number) => (l.length !== 1 ? [i] : l[0] === i ? [] : [l[0], i].sort((a, b) => a - b));
const said = (v: number) => (Number.isInteger(v) ? v.toLocaleString("en-GB") : v.toLocaleString("en-GB", { maximumFractionDigits: 3 })).replace("-", "−");
type Zoom = { startValue?: number; endValue?: number; start?: number; end?: number };

const showOnTop = (el: HTMLElement | null) => {
  if (!el || el.matches(":popover-open")) return;
  el.showPopover();
  el.focus();
};

/** A chosen background decides whether text on it is light or dark. */
function onBackground(theme: ChartTheme, background: string | null): ChartTheme {
  if (!background) return theme;
  return { ...CHART_THEMES[(luminance(background) ?? 0) > 0.18 ? "light" : "dark"], surface: background };
}

/**
 * A chart with its tools: look, export, table view, full screen and, once zoomed, back to the whole range. The chart is
 * described by `build`, which gets the look and returns an ECharts option, so the same description draws the screen,
 * the printout and the exported picture.
 */
export function ChartFrame({
  id,
  title,
  subtitle,
  note,
  build,
  height: baseHeight,
  caps,
  entities = [],
  marks,
  table,
  ariaLabel,
  steps,
  stops,
  describe,
  toolbar,
  highlight,
  zoomKey,
  onInit,
  cursorY = 40,
  className,
  under,
}: {
  /** Settings are kept under this id. */
  id: string;
  /** Title of exported pictures and files. */
  title: string;
  subtitle?: string;
  /** Source line of an exported picture. */
  note?: string;
  build: (env: ChartEnv) => Record<string, unknown>;
  height: number | ((prefs: ChartPrefs) => number);
  caps: ChartCaps;
  entities?: FrameEntity[];
  /** Signs that an exported legend explains beside the lines. */
  marks?: (theme: ChartTheme) => LegendItem[];
  table: () => ChartTable;
  ariaLabel: string;
  /** Points along the horizontal axis; arrow keys move between them. */
  steps: number;
  /** Points worth stopping at when there are too many to visit each. */
  stops?: number[];
  /** What a screen reader hears at one step. */
  describe?: (i: number) => string;
  /** The chart's own controls, on the left of the tools. */
  toolbar?: ReactNode;
  highlight?: string | null;
  zoomKey?: string;
  onInit?: (chart: EChartInstance) => void;
  cursorY?: number;
  className?: string;
  under?: ReactNode;
}) {
  const appTheme = useChartTheme();
  const { prefs, changed, update, replace, reset } = useChartPrefs(id);
  const { chosen } = useEntityColors();
  const [open, setOpen] = useState(false);
  const [asTable, setAsTable] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [large, setLarge] = useState(false);
  const [largeHeight, setLargeHeight] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  /** Two places that were pressed: how every line changed between them. */
  const [marksAt, setMarksAt] = useState<number[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLButtonElement>(null);
  const lookId = useId();
  const chartRef = useRef<EChartInstance | null>(null);

  const theme = useMemo(() => onBackground(appTheme, prefs.background), [appTheme, prefs.background]);
  const natural = typeof baseHeight === "function" ? baseHeight(prefs) : baseHeight;
  // Words and height of a chart follow the size of the window, as the words around it do. A file keeps the chosen sizes.
  const ui = useSyncExternalStore(onScale, textScale, () => 1);
  const shown = useMemo(() => (ui === 1 ? prefs : { ...prefs, fontSize: Math.round(prefs.fontSize * ui * 2) / 2 }), [prefs, ui]);
  const height = large && largeHeight ? largeHeight : Math.round((prefs.height ?? natural) * ui);
  const envFor = useCallback(
    (t: ChartTheme, p: ChartPrefs, h: number, exporting = false): ChartEnv => ({ theme: t, prefs: p, height: h, exporting, motion: motionAllowed(), color: (hex, key) => resolveColor(chosen, t, hex, key) }),
    [chosen],
  );
  const option = useMemo(() => build(envFor(theme, shown, height)), [build, envFor, theme, shown, height]);
  const printOption = useCallback(() => build(envFor(CHART_THEMES.light, { ...prefs, background: null }, height, true)), [build, envFor, prefs, height]);
  const drawn: ChartEntity[] = entities.map((e) => ({ key: e.key, name: e.name, color: resolveColor(chosen, theme, e.color, e.key) }));

  /** Counts the times the range was changed, so that marks move with it. */
  const [zooms, setZooms] = useState(0);
  const init = useCallback(
    (chart: EChartInstance) => {
      chartRef.current = chart;
      chart.on("datazoom", () => {
        const z = (chart.getOption() as { dataZoom?: Zoom[] }).dataZoom?.[0];
        setZooms((n) => n + 1);
        setZoomed(!!z && ((z.start ?? 0) > 0.01 || (z.end ?? 100) < 99.99));
      });
      chart.getZr().on("click", (e) => {
        if (!chart.containPixel("grid", [e.offsetX, e.offsetY])) return;
        const i = Math.round(chart.convertFromPixel({ xAxisIndex: 0 }, e.offsetX) as unknown as number);
        if (i >= 0) setMarksAt((l) => withMark(l, i));
      });
      onInit?.(chart);
    },
    [onInit],
  );
  // Another set of rounds draws the whole range again.
  const [seenKey, setSeenKey] = useState(zoomKey);
  if (seenKey !== zoomKey) {
    setSeenKey(zoomKey);
    setZoomed(false);
    setMarksAt([]);
  }

  // Runs the chart from its first point to its last: what comes later is still covered, and the values of the moment stand beside it.
  const [runs, setRuns] = useState(false);
  const goes = useRef(0);
  const uncover = useCallback((i: number | null) => {
    const el = plot.current;
    if (!el) return;
    const chart = chartRef.current;
    const x = i == null ? NaN : (chart?.convertToPixel({ xAxisIndex: 0 }, Math.floor(i)) as unknown as number);
    const next = i == null ? NaN : (chart?.convertToPixel({ xAxisIndex: 0 }, Math.min(steps - 1, Math.floor(i) + 1)) as unknown as number);
    if (i == null || !Number.isFinite(x)) return el.style.removeProperty("--shown");
    el.style.setProperty("--shown", `${x + (next - x) * (i % 1) + 3}px`);
  }, [steps]);
  const stop = useCallback(() => { cancelAnimationFrame(goes.current); goes.current = 0; setRuns(false); uncover(null); }, [uncover]);
  useEffect(() => () => cancelAnimationFrame(goes.current), []);
  const play = () => {
    if (goes.current) return stop();
    const chart = chartRef.current;
    if (!chart || steps < 2) return;
    const zoom = (chart.getOption() as { dataZoom?: Zoom[] }).dataZoom?.[0];
    const [a, b] = [Math.max(0, zoom?.startValue ?? 0), Math.min(steps - 1, zoom?.endValue ?? steps - 1)];
    const long = Math.min(16, Math.max(4, (b - a) * 0.4)) * 1000;
    let [began, was] = [0, -1];
    setRuns(true);
    const step = (t: number) => {
      began ||= t;
      const at = Math.min(b, a + ((t - began) / long) * (b - a));
      uncover(at);
      if (Math.floor(at) !== was) { was = Math.floor(at); const x = chart.convertToPixel({ xAxisIndex: 0 }, was) as unknown as number; if (Number.isFinite(x)) chart.dispatchAction({ type: "showTip", x, y: cursorY }); }
      if (at >= b) { goes.current = 0; setRuns(false); uncover(null); return; }
      goes.current = requestAnimationFrame(step);
    };
    goes.current = requestAnimationFrame(step);
  };
  const [lines, setLines] = useState<number[]>([]);
  const pin = (i: number) => setMarksAt((l) => withMark(l, i));
  const values = useMemo(() => table(), [table]);
  const measured = values.rows.length === steps;
  const placeName = (i: number) => { const v = values.rows[i]?.[0]; return typeof v === "number" ? `${values.head[0]} ${v}` : v; };
  const between = !measured || marksAt.length < 2 ? [] : values.head.flatMap((name, k) => {
    const [a, b] = marksAt.map((i) => values.rows[i]?.[k]);
    return k && typeof a === "number" && typeof b === "number" && (!entities.length || entities.some((e) => e.name === name)) ? [{ name, a, b, color: drawn.find((e) => e.name === name)?.color }] : [];
  }).sort((p, q) => q.b - q.a - (p.b - p.a)).slice(0, 8);
  // Where the marks stand on the screen is known once the chart has been drawn.
  useEffect(() => {
    if (!marksAt.length) return;
    const t = setTimeout(() => { const chart = chartRef.current; setLines(chart ? marksAt.map((i) => chart.convertToPixel({ xAxisIndex: 0 }, i) as unknown as number) : []); }, lines.length ? 0 : 20);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `lines` only decides how soon
  }, [marksAt, option, height, zooms]);

  const moveTo = (i: number) => {
    const at = Math.max(0, Math.min(steps - 1, i));
    setCursor(at);
    const chart = chartRef.current;
    const x = chart?.convertToPixel({ xAxisIndex: 0 }, at) as unknown as number;
    if (chart && Number.isFinite(x)) chart.dispatchAction({ type: "showTip", x, y: cursorY });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if ((e.key === "Enter" || e.key === " ") && cursor != null && measured) { e.preventDefault(); return pin(cursor); }
    if (e.key === "Escape" && marksAt.length) { e.stopPropagation(); return setMarksAt([]); }
    const last = steps - 1;
    const next = (dir: 1 | -1) => {
      if (cursor == null) return stops?.at(-1) ?? last;
      if (!stops) return cursor + dir;
      return (dir > 0 ? stops.find((i) => i > cursor) : stops.findLast((i) => i < cursor)) ?? cursor;
    };
    const moves: Record<string, () => number> = { ArrowLeft: () => next(-1), ArrowRight: () => next(1), Home: () => stops?.[0] ?? 0, End: () => stops?.at(-1) ?? last };
    const to = moves[e.key]?.();
    if (to == null) return;
    e.preventDefault();
    moveTo(to);
  };

  // Full screen where the browser has it, else a layer over the page (iPhone).
  useEffect(() => {
    if (!large) return;
    const measure = () => setLargeHeight(Math.max(240, window.innerHeight - (plot.current?.getBoundingClientRect().top ?? 60) - (prefs.legend === "bottom" ? 56 : 24)));
    const left = () => {
      if (!document.fullscreenElement) setLarge(false);
      else measure();
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.fullscreenElement) void document.exitFullscreen();
      setLarge(false);
    };
    const t = setTimeout(measure, 60);
    window.addEventListener("resize", measure);
    document.addEventListener("fullscreenchange", left);
    document.addEventListener("keydown", key);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", measure);
      document.removeEventListener("fullscreenchange", left);
      document.removeEventListener("keydown", key);
    };
  }, [large, prefs.legend]);
  const toggleLarge = () => {
    if (large) {
      if (document.fullscreenElement) void document.exitFullscreen();
      setLarge(false);
    } else {
      setLarge(true);
      root.current?.requestFullscreen?.().catch(() => {});
    }
  };

  const toggleLook = () => {
    // On a small screen the panel covers the lower half of the screen: bring the chart into the upper one.
    if (!open && !large && matchMedia("(width < 70rem)").matches) root.current?.scrollIntoView({ block: "start" });
    setOpen(!open);
  };

  const draw = async (ground: Ground, opts: { title: boolean; legend: boolean }) => {
    const [{ init: start }, { composeSheet, isClear, pageSubject, themeOf }] = await Promise.all([import("./engine"), import("./export")]);
    // The chosen background is part of the look; it is used for the ground that matches the screen.
    const own = prefs.background && !isClear(ground) && themeOf(ground).name === theme.name ? theme : themeOf(ground);
    const width = Math.max(720, Math.round(plot.current?.clientWidth ?? 960));
    const h = prefs.height ?? natural;
    const box = document.createElement("div");
    const chart = start(box, { width, height: h });
    try {
      const opt = build(envFor(own, prefs, h, true)) as { dataZoom?: Zoom[] };
      const now = (chartRef.current?.getOption() as { dataZoom?: Zoom[] } | undefined)?.dataZoom?.[0];
      if (now && opt.dataZoom) opt.dataZoom = opt.dataZoom.map((z) => ({ ...z, startValue: now.startValue, endValue: now.endValue }));
      chart.setOption(opt);
      return composeSheet({
        body: { svg: chart.renderToSVGString(), width, height: h },
        title: opts.title ? title : undefined,
        subtitle: opts.title ? [pageSubject(title, subtitle), subtitle].filter(Boolean).join(", ") : undefined,
        legend: opts.legend ? [...entities.map((e) => ({ name: e.name, color: resolveColor(chosen, own, e.color, e.key) })), ...(marks?.(own) ?? [])] : undefined,
        note: opts.title ? note : undefined,
        theme: own,
        background: isClear(ground) ? null : own.surface,
      });
    } finally {
      chart.dispose();
    }
  };

  const legend = prefs.legend !== "none" && drawn.length > 0 && (
    <ul className={clsx("flex flex-wrap gap-x-4 gap-y-1 px-2 text-xs", prefs.legend === "right" ? "w-36 shrink-0 flex-col self-center" : "justify-center py-1")} style={{ color: theme.text }} aria-label="Legend">
      {drawn.map((e) => (
        <li key={e.key} className="flex items-center gap-2">
          <span aria-hidden className="h-[3px] w-3.5" style={{ background: e.color }} />
          <span className="truncate">{e.name}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div ref={root} className={clsx("chart-frame", large && "is-large", className)}>
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
        {toolbar}
        <div className="no-print ml-auto flex items-center gap-0.5" role="group" aria-label="Chart tools">
          {zoomed && !asTable && (
            <button
              type="button"
              className={clsx(buttonClass("ghost", "sm"), "px-2!")}
              onClick={() => {
                chartRef.current?.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
                setZoomed(false);
              }}
            >
              <RotateCcw className="size-3.5" /> Whole season
            </button>
          )}
          {steps > 2 && !asTable && (
            <button type="button" className={clsx("icon-btn", runs && "is-on")} aria-pressed={runs} onClick={play} title={runs ? "Stop" : "Run it from the first point to the last"} aria-label={runs ? "Stop" : "Run it from the first point to the last"}>
              {runs ? <Pause className="size-4" strokeWidth={1.75} /> : <Play className="size-4" strokeWidth={1.75} />}
            </button>
          )}
          <button type="button" className={clsx("icon-btn", asTable && "is-on")} aria-pressed={asTable} onClick={() => { stop(); setMarksAt([]); setAsTable(!asTable); }} title={asTable ? "Show the chart" : "Show the values as a table"} aria-label={asTable ? "Show the chart" : "Show the values as a table"}>
            {asTable ? <ChartSpline className="size-4" strokeWidth={1.75} /> : <Table2 className="size-4" strokeWidth={1.75} />}
          </button>
          <button ref={tools} type="button" className={clsx("icon-btn", open && "is-on")} aria-expanded={open} aria-controls={open ? lookId : undefined} onClick={toggleLook} title="Change the look of this chart" aria-label="Change the look of this chart">
            <SlidersHorizontal className="size-4" strokeWidth={1.75} />
          </button>
          <ExportMenu title={title} draw={draw} table={table} defaultGround={theme.name} />
          <button type="button" className="icon-btn" onClick={toggleLarge} title={large ? "Leave full screen" : "Full screen"} aria-label={large ? "Leave full screen" : "Full screen"}>
            {large ? <Minimize2 className="size-4" strokeWidth={1.75} /> : <Maximize2 className="size-4" strokeWidth={1.75} />}
          </button>
        </div>
      </div>
      <div className="chart-body">
        <div className="min-w-0">
          {asTable ? (
            <TableView table={table()} height={height} label={title} />
          ) : (
            <div style={prefs.background ? { background: prefs.background } : undefined}>
              {prefs.legend === "top" && legend}
              <div className="flex">
                <div ref={plot} tabIndex={0} role="group" aria-roledescription="chart" aria-label={`${ariaLabel}. Arrow keys move along it.`} onKeyDown={onKey} onBlur={() => setCursor(null)} data-runs={runs || undefined} className="chart-plot min-w-0 flex-1 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                  <EChart option={option} printOption={printOption} height={height} zoomKey={zoomKey} highlight={highlight} onInit={init} />
                  {measured && marksAt.length > 0 && lines.map((x, k) => Number.isFinite(x) && <i key={k} aria-hidden className="chart-pin" style={{ left: x }} />)}
                  {lines.length === 2 && marksAt.length === 2 && <i aria-hidden className="chart-span" style={{ left: lines[0], width: Math.max(0, lines[1] - lines[0]) }} />}
                </div>
                {prefs.legend === "right" && legend}
              </div>
              {prefs.legend === "bottom" && legend}
            </div>
          )}
          <span className="sr-only" role="status">
            {cursor != null && describe?.(cursor)}
          </span>
          {!asTable && measured && marksAt.length > 0 && (
            <div className="chart-between" role="status">
              {marksAt.length < 2 ? <p><b>{placeName(marksAt[0])}</b> Press another place to see what changed until then.</p> : <p><b>{placeName(marksAt[0])}</b> to <b>{values.rows[marksAt[1]]?.[0]}</b></p>}
              {between.length > 0 && <ul>{between.map((x) => <li key={x.name}><i aria-hidden style={{ background: x.color }} />{x.name}<span className="num">{said(x.a)} to {said(x.b)}</span><b className="num">{x.b - x.a > 0 ? "+" : ""}{said(Math.round((x.b - x.a) * 1000) / 1000)}</b></li>)}</ul>}
              {marksAt.length === 2 && !between.length && <p>No line has a value at both places.</p>}
              <button type="button" className="icon-btn" aria-label="Let go of the two places" title="Let go (Esc)" onClick={() => setMarksAt([])}><X className="size-4" /></button>
            </div>
          )}
          {under}
        </div>
        {open && (
          // In the top layer: beside the page instead of in it, so neither the chart nor the table under it moves.
          <aside
            id={lookId}
            ref={showOnTop}
            popover="manual"
            tabIndex={-1}
            className="look-panel no-print"
            aria-label="Look of this chart"
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              setOpen(false);
              tools.current?.focus();
            }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[0.8125rem] font-semibold">Look of this chart</h3>
              <span className="flex items-center gap-1">
                <button type="button" className="link text-xs disabled:text-fg-disabled disabled:no-underline" disabled={!changed} onClick={reset}>
                  Reset
                </button>
                <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}>
                  <X className="size-4" />
                </button>
              </span>
            </div>
            <Suspense fallback={<p className="text-xs text-fg-3">Opening…</p>}>
              <LookControls prefs={prefs} update={update} replace={(p) => replace(mergePrefs(p))} caps={caps} theme={theme} entities={drawn} baseHeight={natural} />
            </Suspense>
          </aside>
        )}
      </div>
    </div>
  );
}

function TableView({ table, height, label }: { table: ChartTable; height: number; label: string }) {
  return (
    <div data-scroll tabIndex={0} role="region" aria-label={`${label}, values`} className="relative overflow-auto" style={{ maxHeight: Math.max(240, height) }}>
      <table className="table-data compact pin-first">
        <thead>
          <tr>
            {table.head.map((h, i) => (
              <th key={i} scope="col" className={i ? "r" : undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, k) => (
                <td key={k} className={k ? "r num" : "num"}>
                  {c == null ? <span className="text-fg-3">—</span> : c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
