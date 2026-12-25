"use client";

import { useId, useState, type ReactNode } from "react";
import clsx from "clsx";
import { RotateCcw, X } from "lucide-react";
import { buttonClass } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/popover";
import { BUILT_IN_LOOKS, CHART_DEFAULTS, LIMITS, MAX_SAVED, parseHex, parseSaved, SAVED_KEY, type ChartPrefs } from "@/lib/chart-prefs";
import { colorsClash, contrast, readableOn } from "@/lib/color";
import { useStored } from "@/lib/use-stored";
import type { ChartCaps } from "./style";
import type { ChartTheme } from "./theme";
import { useEntityColors } from "./use-chart";
import { SERIES_COLORS } from "./palette";

export type ChartEntity = {
  /** `driver-12` or `team-3`: a chosen colour is kept under it and used in every chart. */
  key: string;
  name: string;
  /** Colour as drawn now. */
  color: string;
};

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-2.5 border-t border-line py-3 first:border-0 first:pt-0">
      <legend className="float-left mb-2 w-full text-xs font-semibold text-fg">{title}</legend>
      <div className="clear-both space-y-2.5">{children}</div>
    </fieldset>
  );
}
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-3">
      <span className="text-xs text-fg-2">{label}</span>
      {children}
    </div>
  );
}
function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-7 cursor-pointer items-center justify-between gap-3 text-xs text-fg-2">
      {label}
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="switch" />
    </label>
  );
}
export function Range({ label, value, unit = "", limit, onChange }: { label: string; value: number; unit?: string; limit: { min: number; max: number; step: number }; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="grid min-h-7 grid-cols-[5.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs">
      <label htmlFor={id} className="text-fg-2">
        {label}
      </label>
      <input id={id} type="range" {...limit} value={value} aria-valuetext={`${value}${unit}`} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-accent" />
      <span className="num text-right text-fg">
        {value}
        {unit}
      </span>
    </div>
  );
}

/** Colour as swatch, picker and HEX text. The text applies once it is a valid colour. */
export function ColorField({ label, value, onChange, onReset, presets }: { label: string; value: string; onChange: (hex: string) => void; onReset?: () => void; presets?: readonly string[] }) {
  const [text, setText] = useState<string | null>(null);
  const bad = text != null && !parseHex(text);
  return (
    <div>
      <div className="flex min-h-7 items-center gap-2 text-xs">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: pick a colour`} className="color-well" />
        <span className="min-w-0 flex-1 truncate text-fg-2">{label}</span>
        <input
          value={text ?? value}
          onChange={(e) => {
            setText(e.target.value);
            const hex = parseHex(e.target.value);
            if (hex && e.target.value.replace("#", "").length === 6) onChange(hex);
          }}
          onBlur={() => {
            const hex = text != null && parseHex(text);
            if (hex) onChange(hex);
            setText(null);
          }}
          spellCheck={false}
          maxLength={7}
          aria-label={`${label}: HEX`}
          aria-invalid={bad}
          className={clsx("field field-sm num w-[4.75rem] font-mono! text-[0.6875rem]!", bad && "border-neg!")}
        />
        <button type="button" className="icon-btn size-6!" onClick={onReset} disabled={!onReset} aria-label={`${label}: back to the original colour`} title="Original colour">
          <RotateCcw className="size-3.5" />
        </button>
      </div>
      {presets && (
        <div className="mt-1 flex gap-1 pl-8" role="group" aria-label={`${label}: presets`}>
          {presets.map((c) => (
            <button key={c} type="button" onClick={() => onChange(c)} aria-label={c} title={c} aria-pressed={c === value} className="size-4 rounded-sm border border-line-strong aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-accent" style={{ background: c }} />
          ))}
        </div>
      )}
    </div>
  );
}

function EntityColors({ entities, surface }: { entities: ChartEntity[]; surface: string }) {
  const { chosen, set, clear } = useEntityColors();
  const [open, setOpen] = useState<string | null>(null);
  if (!entities.length) return null;
  return (
    <Group title="Colours">
      {entities.map((e) => {
        const weak = contrast(e.color, surface) < 3;
        const twin = entities.find((o) => o.key !== e.key && colorsClash(o.color, e.color));
        const mine = chosen[e.key] != null;
        return (
          <div key={e.key} onFocus={() => setOpen(e.key)}>
            <ColorField label={e.name} value={e.color} onChange={(hex) => set(e.key, hex)} onReset={mine ? () => set(e.key, null) : undefined} presets={open === e.key ? SERIES_COLORS : undefined} />
            {weak && (
              <p className="pl-8 text-[0.6875rem] leading-4 text-warn">
                Hard to see on this background ({contrast(e.color, surface).toFixed(1)}:1, 3:1 is needed).{" "}
                <button type="button" className="link" onClick={() => set(e.key, readableOn(e.color, surface))}>
                  Use the nearest readable shade
                </button>
              </p>
            )}
            {mine && twin && <p className="pl-8 text-[0.6875rem] leading-4 text-warn">Looks close to {twin.name}, above all for people with a colour vision deficiency.</p>}
          </div>
        );
      })}
      <p className="text-[0.6875rem] leading-4 text-fg-3">
        A colour belongs to the driver or constructor and applies in every chart.{" "}
        {Object.keys(chosen).length > 0 && (
          <button type="button" className="link" onClick={clear}>
            Reset all colours
          </button>
        )}
      </p>
    </Group>
  );
}

function SavedLooks({ prefs, onApply }: { prefs: ChartPrefs; onApply: (p: Partial<ChartPrefs>) => void }) {
  const [saved, setSaved] = useStored(SAVED_KEY, [], parseSaved);
  const [name, setName] = useState("");
  const add = () => {
    const n = name.trim();
    if (!n) return;
    const look = Object.fromEntries(Object.entries(prefs).filter(([k, v]) => v !== CHART_DEFAULTS[k as keyof ChartPrefs]));
    setSaved([...saved.filter((s) => s.name !== n), { name: n, prefs: look }].slice(-MAX_SAVED));
    setName("");
  };
  return (
    <Group title="Saved looks">
      <div className="flex flex-wrap gap-1.5">
        {BUILT_IN_LOOKS.map((l) => (
          <button key={l.name} type="button" className={buttonClass("secondary", "sm")} onClick={() => onApply(l.prefs)}>
            {l.name}
          </button>
        ))}
        {saved.map((l) => (
          <span key={l.name} className="inline-flex">
            <button type="button" className={clsx(buttonClass("secondary", "sm"), "rounded-r-none border-r-0!")} onClick={() => onApply(l.prefs)}>
              {l.name}
            </button>
            <button type="button" aria-label={`Delete the look ${l.name}`} className={clsx(buttonClass("secondary", "sm"), "rounded-l-none px-1.5!")} onClick={() => setSaved(saved.filter((s) => s.name !== l.name))}>
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Name of this look" aria-label="Name of this look" maxLength={40} className="field field-sm min-w-0 flex-1" />
        <button type="button" className={buttonClass("secondary", "sm")} disabled={!name.trim()} onClick={add}>
          Save
        </button>
      </div>
    </Group>
  );
}

/** Every setting of a chart. Settings that would mislead or do nothing for a chart are left out through `caps`. */
export function LookControls({ prefs, update, replace, caps, theme, entities = [], baseHeight }: { prefs: ChartPrefs; update: (p: Partial<ChartPrefs>) => void; replace: (p: Partial<ChartPrefs>) => void; caps: ChartCaps; theme: ChartTheme; entities?: ChartEntity[]; baseHeight: number }) {
  const surface = prefs.background ?? theme.surface;
  const styles = (["solid", "dashed", "dotted"] as const).map((id) => ({ id, label: cap(id) }));
  const shapes = [{ id: "line" as const, label: "Line" }, ...(caps.step ? [{ id: "step" as const, label: "Step" }] : []), ...(caps.bar ? [{ id: "bar" as const, label: "Bars" }] : [])];
  return (
    <div>
      <SavedLooks prefs={prefs} onApply={replace} />
      <EntityColors entities={entities} surface={surface} />
      <Group title="Lines and points">
        {shapes.length > 1 && (
          <Row label="Drawn as">
            <Segmented label="Drawn as" value={prefs.shape} options={shapes} onChange={(shape) => update({ shape })} />
          </Row>
        )}
        <Row label="Line">
          <Segmented label="Line style" value={prefs.lineStyle} options={styles} onChange={(lineStyle) => update({ lineStyle })} />
        </Row>
        <Range label="Thickness" unit=" px" value={prefs.lineWidth} limit={LIMITS.lineWidth} onChange={(lineWidth) => update({ lineWidth })} />
        <Toggle label="Mark every round" on={prefs.points} onChange={(points) => update({ points })} />
        {prefs.points && <Range label="Point size" unit=" px" value={prefs.pointSize} limit={LIMITS.pointSize} onChange={(pointSize) => update({ pointSize })} />}
        {caps.area && <Toggle label="Fill under the line" on={prefs.area} onChange={(area) => update({ area })} />}
        {((caps.area && prefs.area) || prefs.shape === "bar") && <Range label="Fill opacity" unit=" %" value={prefs.opacity} limit={LIMITS.opacity} onChange={(opacity) => update({ opacity })} />}
      </Group>
      <Group title="Axes and grid">
        <Toggle label="Horizontal axis" on={prefs.xAxis} onChange={(xAxis) => update({ xAxis })} />
        <Toggle label="Vertical axis" on={prefs.yAxis} onChange={(yAxis) => update({ yAxis })} />
        <Toggle label="Axis labels" on={prefs.axisLabels} onChange={(axisLabels) => update({ axisLabels })} />
        <Toggle label="Grid lines" on={prefs.grid} onChange={(grid) => update({ grid })} />
        {prefs.grid && (
          <>
            <Row label="Grid style">
              <Segmented label="Grid style" value={prefs.gridStyle} options={styles} onChange={(gridStyle) => update({ gridStyle })} />
            </Row>
            <ColorField label="Grid colour" value={prefs.gridColor ?? theme.line} onChange={(gridColor) => update({ gridColor })} onReset={prefs.gridColor ? () => update({ gridColor: null }) : undefined} />
          </>
        )}
      </Group>
      <Group title="Text and tooltip">
        <Row label="Values">
          <Segmented
            label="Values"
            value={prefs.labels}
            options={[{ id: "end" as const, label: "At the end" }, ...(caps.labels ? [{ id: "all" as const, label: "Every point" }] : []), { id: "none" as const, label: "None" }]}
            onChange={(labels) => update({ labels, ...(labels === "all" ? { points: true } : {}) })}
          />
        </Row>
        <Row label="Legend">
          <Segmented label="Legend" value={prefs.legend} options={(["none", "top", "bottom", "right"] as const).map((id) => ({ id, label: cap(id) }))} onChange={(legend) => update({ legend })} />
        </Row>
        <Row label="Tooltip">
          <Segmented label="Tooltip" value={prefs.tooltip} options={[{ id: "axis", label: "All lines" }, { id: "item", label: "One point" }, { id: "off", label: "Off" }]} onChange={(tooltip) => update({ tooltip })} />
        </Row>
        <Range label="Text size" unit=" px" value={prefs.fontSize} limit={LIMITS.fontSize} onChange={(fontSize) => update({ fontSize })} />
      </Group>
      <Group title="Canvas">
        <ColorField label="Background" value={prefs.background ?? theme.surface} onChange={(background) => update({ background })} onReset={prefs.background ? () => update({ background: null }) : undefined} />
        <Range label="Height" unit=" px" value={prefs.height ?? baseHeight} limit={LIMITS.height} onChange={(height) => update({ height })} />
        {prefs.height != null && (
          <button type="button" className="link text-xs" onClick={() => update({ height: null })}>
            Automatic height
          </button>
        )}
      </Group>
    </div>
  );
}
