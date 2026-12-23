"use client";

import { buttonClass } from "@/components/ui/misc";
import { ROW_DEFAULTS, ROW_LIMITS, type RowPrefs } from "@/lib/chart-prefs";
import { ColorField, Range } from "./look-panel";
import { SERIES_COLORS, seriesOnLight } from "./palette";
import type { ChartTheme } from "./theme";

/** Settings of a chart made of rows. */
export function RowLook({ prefs, set, marks, theme }: { prefs: RowPrefs; set: (p: RowPrefs) => void; marks: boolean; theme: ChartTheme }) {
  const patch = (p: Partial<RowPrefs>) => set({ ...prefs, ...p });
  const changed = JSON.stringify(prefs) !== JSON.stringify(ROW_DEFAULTS);
  return (
    <div className="space-y-1.5">
      {marks && <ColorField label="Marks" value={prefs.color ?? theme.muted} onChange={(color) => patch({ color })} onReset={prefs.color ? () => patch({ color: null }) : undefined} presets={SERIES_COLORS.map((c) => (theme.name === "light" ? seriesOnLight(c) : c))} />}
      <Range label="Mark size" unit="×" limit={ROW_LIMITS.mark} value={prefs.mark} onChange={(mark) => patch({ mark })} />
      <Range label="Row height" unit="×" limit={ROW_LIMITS.row} value={prefs.row} onChange={(row) => patch({ row })} />
      <Range label="Text size" unit="×" limit={ROW_LIMITS.text} value={prefs.text} onChange={(text) => patch({ text })} />
      <button type="button" className={buttonClass("secondary", "sm")} disabled={!changed} onClick={() => set(ROW_DEFAULTS)}>
        Reset this chart
      </button>
    </div>
  );
}
