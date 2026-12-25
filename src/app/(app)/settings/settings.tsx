"use client";

import clsx from "clsx";
import { useMemo } from "react";
import { RealSwitch } from "@/components/before/real-switch";
import { capsOf, RoundChart, type RoundSeries } from "@/components/charts/round-chart";
import { LookControls } from "@/components/charts/look-panel";
import { useAllChartPrefs, useChartTheme, useEntityColors } from "@/components/charts/use-chart";
import { buttonClass } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/popover";
import { ACCENTS, APPEARANCE_KEY, BEFORE_KEY, DEFAULT_APPEARANCE, DENSITY_KEY, parseAppearance, parseBefore, parseDensity } from "@/lib/appearance";
import { useHeard } from "@/lib/heard";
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
  const [heard, setHeard] = useHeard();
  const theme = useChartTheme();
  const { prefs, changed, update, replace, reset } = useAllChartPrefs();
  const { chosen, clear } = useEntityColors();
  const colors = Object.keys(chosen).length;
  const swatch = useMemo(() => ACCENTS.map((a) => ({ ...a, hex: theme.name === "light" ? a.light : a.dark })), [theme.name]);
  return (
    <div>
      <section>
        <h2 className="leaf-title">Application</h2>
        <div className="settings">
          <Choice label="Look" hint="System follows the setting of your device.">
            <div role="group" aria-label="Look" className="looks">
              {([["dark", "Dark"], ["light", "Light"], ["system", "System"]] as const).map(([id, label]) => (
                <button key={id} type="button" data-tile={id} aria-pressed={look.look === id} onClick={() => setLook({ ...look, look: id })}><span>{label}</span></button>
              ))}
            </div>
          </Choice>
          <Choice label="Accent" hint="For links, focus and controls. Team colours and medals keep their meaning.">
            <div role="radiogroup" aria-label="Accent" className="flex flex-wrap gap-3">
              {swatch.map((a) => (
                <button key={a.id} type="button" role="radio" aria-checked={look.accent === a.id} aria-label={a.label} title={a.label} onClick={() => setLook({ ...look, accent: a.id })} className={clsx("size-10 outline-offset-3", look.accent === a.id && "outline-2 outline-plate")} style={{ background: a.hex }} />
              ))}
            </div>
          </Choice>
          <Choice label="Rows in tables" hint="Also in the toolbar of every large table.">
            <Segmented label="Rows in tables" value={density} onChange={setDensity} options={[{ id: "compact", label: "Compact" }, { id: "default", label: "Standard" }, { id: "comfortable", label: "Roomy" }]} />
          </Choice>
          <Choice label="Motion" hint="System respects reduced motion. Off removes every transition.">
            <Segmented label="Motion" value={look.motion} onChange={(v) => setLook({ ...look, motion: v })} options={[{ id: "system", label: "System" }, { id: "off", label: "Off" }]} />
          </Choice>
          <Choice label="Shine" hint="How bright the pictures and the Core glow in the dark look. Calm keeps bright places in their colour, Full lets them burn white.">
            <Segmented label="Shine" value={look.shine} onChange={(v) => setLook({ ...look, shine: v })} options={[{ id: "calm", label: "Calm" }, { id: "full", label: "Full" }]} />
          </Choice>
          <Choice label="Sound" hint="Title fights, the guided show and the replay can be heard. One switch for the whole site, also in the top bar and with the key M.">
            <Segmented label="Sound" value={heard ? "on" : "off"} onChange={(v) => setHeard(v === "on")} options={[{ id: "off", label: "Muted" }, { id: "on", label: "On" }]} />
          </Choice>
          <Choice label="Core behind the pages" hint="The live picture under every page, and the findings it names in the console line when a page is left alone. It rests when nobody is at the page and is never drawn on a phone.">
            <Segmented label="Core behind the pages" value={look.behind} onChange={(v) => setLook({ ...look, behind: v })} options={[{ id: "on", label: "Show" }, { id: "off", label: "Hide" }]} />
          </Choice>
          <Choice label="Menu" hint="Signs that say their name when pointed at, or the names always beside them. In the Core it is always slim.">
            <Segmented label="Menu" value={look.rail} onChange={(v) => setLook({ ...look, rail: v })} options={[{ id: "slim", label: "Slim" }, { id: "wide", label: "Wide" }]} />
          </Choice>
          <Choice label="History of drivers and constructors" hint="Real history: firsts, ages and lifetime totals know the real races before the career (F1DB). Save data only: nothing but what the file holds, for mods and invented worlds.">
            <RealSwitch />
          </Choice>
          <Choice label="Before the career" hint="Seasons and totals from before the first race, beside those of the career. The figures of the career itself never hold them.">
            <Segmented label="Before the career" value={before ? "show" : "hide"} onChange={(v) => setBefore(v === "show")} options={[{ id: "show", label: "Show" }, { id: "hide", label: "Hide" }]} />
          </Choice>
        </div>
      </section>
      <section className="leaf">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h2 className="leaf-title">All charts<small>The starting point of every chart. A chart you change on its page keeps its own settings on top.</small></h2>
          <button type="button" className={buttonClass("secondary", "sm")} disabled={!changed} onClick={reset}>
            Reset to standard
          </button>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-1 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 lg:sticky lg:top-16 lg:self-start">
            <RoundChart id="preview" title="Preview" subtitle="Invented values" mode="points" height={360} rounds={ROUNDS} series={SAMPLE} ariaLabel="Preview with invented values" toolbar={<span className="text-xs text-fg-3">Preview with invented values</span>} />
          </div>
          <div className="min-w-0">
            <LookControls prefs={prefs} update={update} replace={replace} caps={capsOf("points", 3)} theme={theme} baseHeight={360} />
          </div>
        </div>
      </section>
      <section className="leaf">
        <h2 className="leaf-title">Colours of drivers and constructors</h2>
        <div className="flex flex-wrap items-center gap-4 text-[0.9375rem] leading-6 text-fg-2">
          {colors ? `${colors} ${colors === 1 ? "colour is" : "colours are"} your own.` : "Every line has its original colour. Change one in the settings of a chart that shows it."}
          {colors > 0 && (
            <button type="button" className={buttonClass("secondary", "sm")} onClick={clear}>
              Back to the original colours
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function Choice({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <div className="min-w-0">
        <p>{label}</p>
        <small>{hint}</small>
      </div>
      {children}
    </div>
  );
}
