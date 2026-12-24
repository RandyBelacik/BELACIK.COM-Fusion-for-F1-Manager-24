"use client";

import clsx from "clsx";
import { useMemo } from "react";
import { RealSwitch } from "@/components/before/real-switch";
import { capsOf, RoundChart, type RoundSeries } from "@/components/charts/round-chart";
import { LookControls } from "@/components/charts/look-panel";
import { useAllChartPrefs, useChartTheme, useEntityColors } from "@/components/charts/use-chart";
import { buttonClass } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/popover";
import { ACCENTS, APPEARANCE_KEY, BEFORE_KEY, DEFAULT_APPEARANCE, DENSITY_KEY, parseAppearance, parseBefore, parseDensity } from "@/lib/appearance";
import { useStored } from "@/lib/use-stored";

/** Invented lines that only show how a chart will look; the page says so. */
const ROUNDS = [1, 2, 3, 4, 5, 6, 7, 8];
const SAMPLE: RoundSeries[] = [
  { id: "sample-a", name: "Line A", color: "#338ced", values: [25, 43, 68, 86, 98, 123, 141, 166] },
  { id: "sample-b", name: "Line B", color: "#e76624", values: [18, 43, 55, 80, 105, 115, 140, 158] },
  { id: "sample-c", name: "Line C", color: "#00a888", values: [15, 27, 42, 50, 68, 86, 96, 111] },
  { id: "sample-d", name: "Line D", values: [12, 20, 28, 40, 46, 54, 66, 74] },
];

export function Settings() {
  const [look, setLook] = useStored(APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance);
  const [density, setDensity] = useStored(DENSITY_KEY, "default" as const, parseDensity);
  const [before, setBefore] = useStored(BEFORE_KEY, true, parseBefore);
  const theme = useChartTheme();
  const { prefs, changed, update, replace, reset } = useAllChartPrefs();
  const { chosen, clear } = useEntityColors();
  const colors = Object.keys(chosen).length;
  const swatch = useMemo(() => ACCENTS.map((a) => ({ ...a, hex: theme.name === "light" ? a.light : a.dark })), [theme.name]);
  return (
    <div className="space-y-8">
      <Panel title="Application">
        <div className="grid gap-x-10 gap-y-5 pt-1 sm:grid-cols-2 xl:grid-cols-4">
          <Choice label="Look" hint="System follows the setting of your device.">
            <Segmented label="Look" value={look.look} onChange={(v) => setLook({ ...look, look: v })} options={[{ id: "dark", label: "Dark" }, { id: "light", label: "Light" }, { id: "system", label: "System" }]} />
          </Choice>
          <Choice label="Accent" hint="For links, focus and controls. Team colours and medals keep their meaning.">
            <div role="radiogroup" aria-label="Accent" className="flex gap-2">
              {swatch.map((a) => (
                <button key={a.id} type="button" role="radio" aria-checked={look.accent === a.id} aria-label={a.label} title={a.label} onClick={() => setLook({ ...look, accent: a.id })} className={clsx("size-7 rounded-sm outline-offset-2", look.accent === a.id && "outline-2 outline-plate")} style={{ background: a.hex }} />
              ))}
            </div>
          </Choice>
          <Choice label="Rows in tables" hint="Also in the toolbar of every large table.">
            <Segmented label="Rows in tables" value={density} onChange={setDensity} options={[{ id: "compact", label: "Compact" }, { id: "default", label: "Standard" }, { id: "comfortable", label: "Roomy" }]} />
          </Choice>
          <Choice label="Motion" hint="System respects reduced motion. Off removes every transition.">
            <Segmented label="Motion" value={look.motion} onChange={(v) => setLook({ ...look, motion: v })} options={[{ id: "system", label: "System" }, { id: "off", label: "Off" }]} />
          </Choice>
          <Choice label="Core behind the pages" hint="The live picture under every page. It rests when nobody is at the page and is never drawn on a phone.">
            <Segmented label="Core behind the pages" value={look.behind} onChange={(v) => setLook({ ...look, behind: v })} options={[{ id: "on", label: "Show" }, { id: "off", label: "Hide" }]} />
          </Choice>
          <Choice label="Menu" hint="Icons that open under the pointer, or the words always beside them. In the Core it is always slim.">
            <Segmented label="Menu" value={look.rail} onChange={(v) => setLook({ ...look, rail: v })} options={[{ id: "slim", label: "Slim" }, { id: "wide", label: "Wide" }]} />
          </Choice>
          <Choice label="History of drivers and constructors" hint="Real history: firsts, ages and lifetime totals know the real races before the career (F1DB). Save data only: nothing but what the file holds, for mods and invented worlds.">
            <RealSwitch />
          </Choice>
          <Choice label="Before the career" hint="Seasons and totals from before the first race, beside those of the career. The figures of the career itself never hold them.">
            <Segmented label="Before the career" value={before ? "show" : "hide"} onChange={(v) => setBefore(v === "show")} options={[{ id: "show", label: "Show" }, { id: "hide", label: "Hide" }]} />
          </Choice>
        </div>
      </Panel>
      <Panel
        title="All charts"
        subtitle="The starting point of every chart. A chart you change on its page keeps its own settings on top"
        actions={
          <button type="button" className={buttonClass("secondary", "sm")} disabled={!changed} onClick={reset}>
            Reset to standard
          </button>
        }
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 pt-1 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 lg:sticky lg:top-16 lg:self-start">
            <RoundChart id="preview" title="Preview" subtitle="Invented values" mode="points" height={360} rounds={ROUNDS} series={SAMPLE} ariaLabel="Preview with invented values" toolbar={<span className="text-xs text-fg-3">Preview with invented values</span>} />
          </div>
          <div className="min-w-0">
            <LookControls prefs={prefs} update={update} replace={replace} caps={capsOf("points", 3)} theme={theme} baseHeight={360} />
          </div>
        </div>
      </Panel>
      <Panel title="Colours of drivers and constructors">
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-fg-2">
          {colors ? `${colors} ${colors === 1 ? "colour is" : "colours are"} your own.` : "Every line has its original colour. Change one in the settings of a chart that shows it."}
          {colors > 0 && (
            <button type="button" className={buttonClass("secondary", "sm")} onClick={clear}>
              Back to the original colours
            </button>
          )}
        </div>
      </Panel>
    </div>
  );
}

function Choice({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold">{label}</p>
      {children}
      <p className="mt-1.5 text-xs leading-4 text-fg-3">{hint}</p>
    </div>
  );
}
