"use client";

import { useEffect, useRef, useState } from "react";
import type { EChartInstance } from "./engine";

export type { EChartInstance };
type Zoom = { startValue?: number; endValue?: number; start?: number; end?: number };
type Option = Record<string, unknown>;

/** Whether animations may run: the system preference and the appearance setting both count. */
export const motionAllowed = () => typeof window !== "undefined" && !matchMedia("(prefers-reduced-motion: reduce)").matches && document.documentElement.dataset.motion !== "off";

/**
 * One ECharts instance. A new option replaces the old one but keeps the zoomed range as long as `zoomKey` (the rounds)
 * stays the same. `printOption` is drawn while the page prints.
 */
export function EChart({
  option,
  printOption,
  height,
  zoomKey = "",
  highlight,
  onInit,
}: {
  option: Option;
  printOption?: () => Option;
  height: number;
  zoomKey?: string;
  /** Id of the series to bring forward, set from outside the chart (a hovered table row). */
  highlight?: string | null;
  onInit?: (chart: EChartInstance) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [chart, setChart] = useState<EChartInstance | null>(null);
  const [failed, setFailed] = useState(false);
  const initRef = useRef(onInit);
  const lastKey = useRef(zoomKey);

  useEffect(() => {
    let instance: EChartInstance | null = null;
    let gone = false;
    let ro: ResizeObserver | null = null;
    import("./engine").then(
      ({ init }) => {
        if (gone || !ref.current) return;
        instance = init(ref.current);
        ro = new ResizeObserver(() => instance?.resize());
        ro.observe(ref.current);
        initRef.current?.(instance);
        setChart(instance);
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      ro?.disconnect();
      instance?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!chart || chart.isDisposed()) return;
    const zoom = lastKey.current === zoomKey ? (chart.getOption() as { dataZoom?: Zoom[] } | undefined)?.dataZoom?.[0] : undefined;
    lastKey.current = zoomKey;
    const list = option.dataZoom as Zoom[] | undefined;
    const kept = zoom && list && (zoom.start! > 0 || zoom.end! < 100) ? { ...option, dataZoom: list.map((z) => ({ ...z, startValue: zoom.startValue, endValue: zoom.endValue })) } : option;
    chart.setOption(kept, { notMerge: true });
    if (!printOption) return;
    const before = () => chart.setOption(printOption(), { notMerge: true });
    const after = () => chart.setOption(kept, { notMerge: true });
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, [chart, option, printOption, zoomKey]);

  useEffect(() => {
    if (!chart || chart.isDisposed() || !highlight) return;
    chart.dispatchAction({ type: "highlight", seriesId: highlight });
    return () => {
      if (!chart.isDisposed()) chart.dispatchAction({ type: "downplay", seriesId: highlight });
    };
  }, [chart, highlight, option]);

  if (failed)
    return (
      <p role="alert" className="px-3 py-8 text-[0.8125rem] text-fg-2" style={{ minHeight: height }}>
        The chart could not be loaded. Check the connection and reload the page; the values are in the table view.
      </p>
    );
  return <div ref={ref} aria-hidden style={{ height, width: "100%" }} />;
}
