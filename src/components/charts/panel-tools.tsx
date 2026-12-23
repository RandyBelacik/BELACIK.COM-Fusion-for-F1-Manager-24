"use client";

import { SlidersHorizontal } from "lucide-react";
import { lazy, Suspense, useLayoutEffect, useRef } from "react";
import { Popover } from "@/components/ui/popover";
import { parseRowPrefs, ROW_DEFAULTS, rowKey } from "@/lib/chart-prefs";
import { useStored } from "@/lib/use-stored";
import { ExportMenu, type ChartTable } from "./export-menu";
import { useChartTheme } from "./use-chart";

const RowLook = lazy(() => import("./row-look").then((m) => ({ default: m.RowLook })));

/** The cells of a chart made of rows, as printed: marks are drawings and carry no text of their own. */
function readRows(body: HTMLElement, title: string): ChartTable {
  const rows = [...body.querySelectorAll("li")]
    .filter((li) => !li.closest("[aria-hidden=true], [aria-label=Legend]"))
    .map((li) => {
      const hidden = li.querySelector(".sr-only");
      const whole = li.querySelector("a > .sr-only");
      if (whole) return [whole.textContent!.trim()];
      const cells = [...li.children].map((c) => (c as HTMLElement).innerText?.replace(/\s+/g, " ").trim()).filter(Boolean);
      return cells.length ? cells : [hidden?.textContent?.trim() ?? ""];
    })
    .filter((r) => r.some(Boolean));
  const width = Math.max(1, ...rows.map((r) => r.length));
  return { head: Array.from({ length: width }, (_, i) => (i ? (width > 2 ? `Value ${i}` : "Value") : title)), rows: rows.map((r) => [...r, ...Array<string>(width - r.length).fill("")]) };
}

/**
 * Look and export for charts that the server renders as rows. They need no chart library, so the settings are CSS
 * variables on the body of the panel, and the picture is drawn from the positions of the page itself.
 */
export function PanelTools({ id, title, subtitle, marks = true }: { id: string; title: string; subtitle?: string; /** Whether one colour is used for all marks and can be chosen. */ marks?: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const theme = useChartTheme();
  const [prefs, set] = useStored(rowKey(id), ROW_DEFAULTS, parseRowPrefs);
  const body = () => root.current?.closest("section")?.querySelector<HTMLElement>("[data-panel-body]") ?? null;
  useLayoutEffect(() => {
    const el = body();
    if (!el) return;
    const vars = { "--color-data": prefs.color, "--mark": prefs.mark === 1 ? null : String(prefs.mark), "--row": prefs.row === 1 ? null : String(prefs.row), zoom: prefs.text === 1 ? null : String(prefs.text) };
    for (const [k, v] of Object.entries(vars)) if (v) el.style.setProperty(k, v); else el.style.removeProperty(k);
  }, [prefs]);
  return (
    <span ref={root} className="no-print inline-flex">
      <Popover label="Look of this chart" icon={<SlidersHorizontal className="size-4" strokeWidth={1.75} />}>
        <Suspense fallback={<p className="text-xs text-fg-3">Opening…</p>}>
          <RowLook prefs={prefs} set={set} marks={marks} theme={theme} />
        </Suspense>
      </Popover>
      <ExportMenu
        title={title}
        defaultGround={theme.name}
        table={() => readRows(body()!, title)}
        draw={async (ground, opts) => {
          const { composeSheet, drawHtml, isClear, pageSubject, themeOf } = await import("./export");
          const el = body();
          if (!el) throw new Error("The chart is not on the page.");
          const t = themeOf(ground);
          return composeSheet({ body: drawHtml(el, ground, Math.max(560, Math.round(el.getBoundingClientRect().width))), title: opts.title ? title : undefined, subtitle: opts.title ? [pageSubject(title, subtitle), subtitle].filter(Boolean).join(", ") : undefined, theme: t, background: isClear(ground) ? null : t.surface });
        }}
      />
    </span>
  );
}
