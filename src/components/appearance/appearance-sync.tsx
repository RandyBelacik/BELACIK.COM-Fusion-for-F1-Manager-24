"use client";

import { useEffect } from "react";
import { APPEARANCE_KEY, applyAppearance, BEFORE_KEY, DENSITY_KEY } from "@/lib/appearance";
import { COLORS_KEY, parseColors } from "@/lib/chart-prefs";

/** Applies appearance choices again when they change here, in another tab or in the system. */
export function AppearanceSync() {
  useEffect(() => {
    let written: string[] = [];
    const run = () => {
      applyAppearance(APPEARANCE_KEY, DENSITY_KEY, BEFORE_KEY);
      const style = document.documentElement.style;
      for (const k of written) style.removeProperty(k);
      let raw: unknown = null;
      try {
        raw = JSON.parse(localStorage.getItem(COLORS_KEY) ?? "null");
      } catch {
        // storage disabled or edited by hand: team colours stay
      }
      written = Object.entries(parseColors(raw)).map(([k, hex]) => {
        style.setProperty(`--c-${k}`, hex);
        return `--c-${k}`;
      });
    };
    run();
    const media = matchMedia("(prefers-color-scheme: light)");
    window.addEventListener("fusion:prefs", run);
    window.addEventListener("storage", run);
    media.addEventListener("change", run);
    return () => {
      window.removeEventListener("fusion:prefs", run);
      window.removeEventListener("storage", run);
      media.removeEventListener("change", run);
    };
  }, []);
  return null;
}
