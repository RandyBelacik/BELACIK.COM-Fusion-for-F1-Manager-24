import { describe, expect, it } from "vitest";
import { gradientsOf, visibleColor } from "@/components/charts/export";
import { roundOption } from "@/components/charts/round-chart";
import { CHART_THEMES } from "@/components/charts/theme";
import { DEFAULT_APPEARANCE, parseAppearance, parseDensity } from "@/lib/appearance";
import { BUILT_IN_LOOKS, CHART_DEFAULTS, diffPrefs, mergePrefs, parseColors, parseHex, parseOverrides, parseRowPrefs, parseSaved, ROW_DEFAULTS } from "@/lib/chart-prefs";

describe("stored settings", () => {
  it("tolerates anything in storage", () => {
    for (const raw of [null, 5, "x", [], { look: "neon", accent: 3, lineWidth: "9", grid: "yes", shape: "pie" }]) {
      expect(parseAppearance(raw, DEFAULT_APPEARANCE)).toEqual(DEFAULT_APPEARANCE);
      expect(parseOverrides(raw)).toEqual({});
      expect(parseRowPrefs(raw, ROW_DEFAULTS)).toEqual(ROW_DEFAULTS);
      expect(parseSaved(raw)).toEqual([]);
      expect(parseDensity(raw, "default")).toBe("default");
    }
  });

  it("keeps the menu and the Core behind the pages only as offered", () => {
    expect(parseAppearance({ rail: "wide", behind: "off" }, DEFAULT_APPEARANCE)).toMatchObject({ rail: "wide", behind: "off" });
    expect(parseAppearance({ rail: "huge", behind: 1 }, DEFAULT_APPEARANCE)).toMatchObject({ rail: "slim", behind: "on" });
  });

  it("shines calmly unless the full strength is chosen", () => {
    expect(DEFAULT_APPEARANCE.shine).toBe("calm");
    expect(parseAppearance({ shine: "full" }, DEFAULT_APPEARANCE).shine).toBe("full");
    expect(parseAppearance({ shine: "blinding" }, DEFAULT_APPEARANCE).shine).toBe("calm");
  });

  it("accepts colours only as HEX, so nothing else reaches a style", () => {
    expect(parseHex("#ABC")).toBe("#aabbcc");
    expect(parseHex("338ced")).toBe("#338ced");
    for (const bad of ["red", "url(x)", "#12345", "#12;}"]) expect(parseHex(bad)).toBeNull();
    expect(parseColors({ "driver-4": "#ff0000", "driver-x": "#ff0000", "team-3": "blue" })).toEqual({ "driver-4": "#ff0000" });
  });

  it("keeps sizes inside their limits and stores only what differs", () => {
    const p = parseOverrides({ lineWidth: 900, height: 1 });
    expect(mergePrefs(p).lineWidth).toBeLessThan(20);
    expect(mergePrefs(p).height).toBeGreaterThan(100);
    expect(diffPrefs(mergePrefs(), CHART_DEFAULTS)).toEqual({});
    expect(diffPrefs(mergePrefs({ lineWidth: 3 }), CHART_DEFAULTS)).toEqual({ lineWidth: 3 });
    for (const look of BUILT_IN_LOOKS) expect(parseOverrides(look.prefs)).toEqual(look.prefs);
  });
});

describe("chart options follow the settings", () => {
  const data = { rounds: [1, 2, 3], mode: "points" as const, series: [{ id: "a", name: "A", color: "#338ced", values: [1, null, 3] }] };
  const make = (p: Parameters<typeof mergePrefs>[0] = {}) => roundOption({ theme: CHART_THEMES.dark, prefs: mergePrefs(p), height: 300, exporting: true, color: (hex) => hex }, data) as { series: { type: string; data: unknown[]; lineStyle?: { width: number; type: string } }[]; animation: boolean };
  it("changes line, style and type, and leaves a gap where a value is missing", () => {
    expect(make({ lineWidth: 4, lineStyle: "dashed" }).series[0].lineStyle).toMatchObject({ width: 4, type: "dashed" });
    expect(make({ shape: "bar" }).series[0].type).toBe("bar");
    expect(JSON.stringify(make().series[0].data)).not.toContain("0,");
    expect(make().animation).toBe(false);
  });
});

describe("exported pictures", () => {
  it("keeps colours without blue and drops only what is transparent", () => {
    for (const c of ["rgb(255, 128, 0)", "rgb(0, 0, 0)", "rgba(1, 2, 3, 0.5)", "oklab(0.5 0 0)", "color(srgb 1 0.5 0 / 0.4)", "rgb(255 128 0 / 50%)"]) expect(visibleColor(c), c).toBe(true);
    for (const c of ["", "transparent", "rgba(0, 0, 0, 0)", "rgb(255 128 0 / 0)", "color(srgb 1 0.5 0 / 0)", "rgb(255 128 0 / 0%)"]) expect(visibleColor(c), c).toBe(false);
  });
});

describe("gradients of the page in a picture", () => {
  const box = { width: 100, height: 200 };
  it("reads angle, colours with commas inside and places left open", () => {
    const [g] = gradientsOf("linear-gradient(0deg, rgba(1, 2, 3, 0.08), oklab(0.6 0.1 0.2 / 0.5) 78%, rgb(255, 255, 255))", box);
    expect(g.stops).toEqual([["rgba(1, 2, 3, 0.08)", 0], ["oklab(0.6 0.1 0.2 / 0.5)", 0.78], ["rgb(255, 255, 255)", 1]]);
    expect(g.line.map(Math.round)).toEqual([50, 200, 50, 0]);
  });
  it("spreads open places, takes pixels, sides and two places of one colour", () => {
    expect(gradientsOf("linear-gradient(red, lime, blue)", box)[0].stops.map((s) => s[1])).toEqual([0, 0.5, 1]);
    const [g] = gradientsOf("linear-gradient(to right, red 25px, lime 50% 75%, blue)", box);
    expect(g.stops.map(([c, v]) => [c, +v.toFixed(6)])).toEqual([["red", 0.25], ["lime", 0.5], ["lime", 0.75], ["blue", 1]]);
    expect(g.line.map((v) => Math.round(v) + 0)).toEqual([0, 100, 100, 100]);
  });
  it("draws the lowest layer first and leaves out what it cannot read", () => {
    expect(gradientsOf("linear-gradient(red, blue), linear-gradient(lime, lime)", box).map((g) => g.stops[0][0])).toEqual(["lime", "red"]);
    for (const css of ["none", "radial-gradient(red, blue)", "url(\"a.png\")", "linear-gradient(in oklab, red, blue)"]) expect(gradientsOf(css, box)).toEqual([]);
  });
});
