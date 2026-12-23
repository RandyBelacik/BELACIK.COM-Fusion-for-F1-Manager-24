/** The colours of globals.css: every text token has to be readable on every surface it can stand on, in both looks and with every accent. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FAMILY_COLOR, SECOND_COLOR } from "@/components/core/marks";
import { CHART_THEMES } from "@/components/charts/theme";
import { ACCENTS } from "@/lib/appearance";
import { contrast } from "@/lib/color";

const css = readFileSync("src/app/globals.css", "utf8");
const core = readFileSync("src/components/core/core.css", "utf8");
const block = (from: string, text = css) => text.slice(text.indexOf(from), text.indexOf("\n  }", text.indexOf(from)));
const tokens = (s: string) => new Map([...s.matchAll(/--(?:color|fam)-([a-z0-9-]+): (?:var\(--user-accent, )?(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const light = tokens(css.slice(css.indexOf("@theme static"), css.indexOf("/* Interaction accent alias")));
const dark = new Map([...light, ...tokens(block('  html:not([data-look="light"]) [data-shell="app"] {'))]);
const SURFACES = ["bg", "bg-2", "panel", "elevated"];

describe.each([["dark", dark], ["light", light]] as const)("%s look", (look, t) => {
  it("has readable text on every surface", () => {
    for (const s of SURFACES) for (const f of ["fg", "fg-2", "fg-3", "accent", "second", "best", "pos", "warn", "neg", "brand"]) expect(contrast(t.get(f)!, t.get(s)!), `${f} on ${s}`).toBeGreaterThanOrEqual(4.5);
    for (const s of SURFACES) expect(contrast(t.get("control")!, t.get(s)!), `control on ${s}`).toBeGreaterThanOrEqual(3);
  });
  it("has readable accents to choose from, as text and under the ink of a plate", () => {
    for (const a of ACCENTS) {
      for (const s of SURFACES) expect(contrast(a[look], t.get(s)!), `${a.id} on ${s}`).toBeGreaterThanOrEqual(4.5);
      if (look === "dark") expect(contrast(a.dark, dark.get("plate-ink")!), a.id).toBeGreaterThanOrEqual(4.5);
      if (a.id !== "plasma") expect(css).toContain(`html[data-accent="${a.id}"] { --user-accent: light-dark(${a.light}, ${a.dark}); }`);
    }
    expect(ACCENTS[0][look]).toBe(t.get("accent"));
  });
  it("draws charts and the Core in the same colours as the page", () => {
    const c = CHART_THEMES[look];
    expect([c.text, c.muted, c.ink, c.axis, c.neg, c.best]).toEqual(["fg-2", "fg-3", "fg", "line-strong", "neg", "best"].map((k) => t.get(k)));
    const fam = look === "light" ? tokens(block("  :root {", core)) : tokens(block('    html:not([data-look="light"]) [data-shell="app"] {', core));
    expect(Object.fromEntries(fam)).toEqual(FAMILY_COLOR[look]);
    expect(SECOND_COLOR[look]).toBe(t.get("second"));
  });
});
