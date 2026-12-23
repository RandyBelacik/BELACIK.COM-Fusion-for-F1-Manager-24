"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { chartKey, CHART_DEFAULTS, COLORS_KEY, DEFAULTS_KEY, diffPrefs, mergePrefs, parseColors, parseOverrides, type ChartPrefs, type EntityColors } from "@/lib/chart-prefs";
import { useStored } from "@/lib/use-stored";
import { seriesOnLight } from "./palette";
import { CHART_THEMES, type ChartTheme } from "./theme";

const watch = (cb: () => void) => {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look"] });
  return () => o.disconnect();
};
/** Colours for the look the person chose. */
export function useChartTheme(): ChartTheme {
  const name = useSyncExternalStore(
    watch,
    () => (document.documentElement.dataset.look === "light" ? "light" : "dark"),
    () => "dark" as const,
  );
  return CHART_THEMES[name];
}

const overrides = (raw: unknown) => parseOverrides(raw);
const colors = (raw: unknown) => parseColors(raw);

/** The look of one chart: built-in, then "all charts", then this chart. */
export function useChartPrefs(id: string) {
  const [all] = useStored(DEFAULTS_KEY, {}, overrides);
  const [own, setOwn] = useStored(chartKey(id), {}, overrides);
  const base = useMemo(() => mergePrefs(all), [all]);
  const prefs = useMemo(() => mergePrefs(all, own), [all, own]);
  const update = (patch: Partial<ChartPrefs>) => setOwn(diffPrefs({ ...prefs, ...patch }, base));
  return { prefs, changed: Object.keys(own).length > 0, update, replace: (next: Partial<ChartPrefs>) => setOwn(diffPrefs(mergePrefs(next), base)), reset: () => setOwn({}) };
}
export function useAllChartPrefs() {
  const [all, setAll] = useStored(DEFAULTS_KEY, {}, overrides);
  const prefs = useMemo(() => mergePrefs(all), [all]);
  return { prefs, changed: Object.keys(all).length > 0, update: (patch: Partial<ChartPrefs>) => setAll(diffPrefs({ ...prefs, ...patch }, CHART_DEFAULTS)), replace: (next: Partial<ChartPrefs>) => setAll(diffPrefs(mergePrefs(next), CHART_DEFAULTS)), reset: () => setAll({}) };
}

export type ColorOf = (hex: string, key?: string) => string;
/** Colours a person gave to drivers and constructors. They apply in every chart. */
export function useEntityColors() {
  const [chosen, setChosen] = useStored<EntityColors>(COLORS_KEY, {}, colors);
  const set = (key: string, hex: string | null) => {
    const next = { ...chosen };
    if (hex) next[key] = hex;
    else delete next[key];
    setChosen(next);
  };
  return { chosen, set, clear: () => setChosen({}) };
}
export function useColorOf(theme: ChartTheme): ColorOf {
  const { chosen } = useEntityColors();
  return useCallback((hex, key) => resolveColor(chosen, theme, hex, key), [chosen, theme]);
}
export const resolveColor = (chosen: EntityColors, theme: ChartTheme, hex: string, key?: string): string => (key && chosen[key]) || (theme.name === "light" ? seriesOnLight(hex) : hex);
