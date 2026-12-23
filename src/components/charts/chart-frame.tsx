"use client";

import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import clsx from "clsx";
import { ChartSpline, Maximize2, Minimize2, RotateCcw, SlidersHorizontal, Table2, X } from "lucide-react";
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
  const root = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLButtonElement>(null);
  const lookId = useId();
  const chartRef = useRef<EChartInstance | null>(null);

  const theme = useMemo(() => onBackground(appTheme, prefs.background), [appTheme, prefs.background]);
  const natural = typeof baseHeight === "function" ? baseHeight(prefs) : baseHeight;
  const height = large && largeHeight ? largeHeight : (prefs.height ?? natural);
  const envFor = useCallback(
    (t: ChartTheme, p: ChartPrefs, h: number, exporting = false): ChartEnv => ({ theme: t, prefs: p, height: h, exporting, motion: motionAllowed(), color: (hex, key) => resolveColor(chosen, t, hex, key) }),
    [chosen],
  );
  const option = useMemo(() => build(envFor(theme, prefs, height)), [build, envFor, theme, prefs, height]);
  const printOption = useCallback(() => build(envFor(CHART_THEMES.light, { ...prefs, background: null }, height, true)), [build, envFor, prefs, height]);
  const drawn: ChartEntity[] = entities.map((e) => ({ key: e.key, name: e.name, color: resolveColor(chosen, theme, e.color, e.key) }));

  const init = useCallback(
    (chart: EChartInstance) => {
      chartRef.current = chart;
      chart.on("datazoom", () => {
        const z = (chart.getOption() as { dataZoom?: Zoom[] }).dataZoom?.[0];
        setZoomed(!!z && ((z.start ?? 0) > 0.01 || (z.end ?? 100) < 99.99));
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
  }

  const moveTo = (i: number) => {
    const at = Math.max(0, Math.min(steps - 1, i));
    setCursor(at);
    const chart = chartRef.current;
    const x = chart?.convertToPixel({ xAxisIndex: 0 }, at) as unknown as number;
    if (chart && Number.isFinite(x)) chart.dispatchAction({ type: "showTip", x, y: cursorY });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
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
          <button type="button" className={clsx("icon-btn", asTable && "is-on")} aria-pressed={asTable} onClick={() => setAsTable(!asTable)} title={asTable ? "Show the chart" : "Show the values as a table"} aria-label={asTable ? "Show the chart" : "Show the values as a table"}>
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
                <div ref={plot} tabIndex={0} role="group" aria-roledescription="chart" aria-label={`${ariaLabel}. Arrow keys move along it.`} onKeyDown={onKey} onBlur={() => setCursor(null)} className="min-w-0 flex-1 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                  <EChart option={option} printOption={printOption} height={height} zoomKey={zoomKey} highlight={highlight} onInit={init} />
                </div>
                {prefs.legend === "right" && legend}
              </div>
              {prefs.legend === "bottom" && legend}
            </div>
          )}
          <span className="sr-only" role="status">
            {cursor != null && describe?.(cursor)}
          </span>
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
              <h3 className="text-[13px] font-semibold">Look of this chart</h3>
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
