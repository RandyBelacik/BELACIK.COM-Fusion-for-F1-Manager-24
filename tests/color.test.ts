import { describe, expect, it } from "vitest";
import { SERIES_COLORS, SERIES_COLORS_PRINT } from "@/components/charts/palette";
import { colorsClash, contrast, deltaE, inkOn, onDark, onLight, resolveSeriesColors, teamColor } from "@/lib/color";

describe("team colour handling on the dark workspace", () => {
  it("lightens dark liveries and leaves bright ones unchanged", () => {
    expect(onDark("#3685ff")).toBe("#3685ff");
    expect(onDark("#0a0a0a")).not.toBe("#0a0a0a");
    expect(onDark(null)).toBe("#b4bcc7");
  });

  it("flags colours that protanopes cannot tell apart", () => {
    // Fixture teams Halcyon and Aurex: distinct to normal vision, nearly identical under protanopia.
    expect(deltaE("#3685ff", "#9b7bff", "protan")).toBeLessThan(8);
    expect(colorsClash("#3685ff", "#9b7bff")).toBe(true);
    expect(colorsClash("#3685ff", "#e8b45c")).toBe(false);
  });

  it("keeps team colours when distinguishable", () => {
    const r = resolveSeriesColors(
      [
        { color: "#3685ff", team: 1 },
        { color: "#e8b45c", team: 2 },
      ],
      SERIES_COLORS,
    );
    expect(r.fallback).toBe(false);
    expect(r.colors).toEqual(["#3685ff", "#e8b45c"]);
  });

  it("gives a teammate a palette colour far from every other line and keeps the rest", () => {
    const three = [
      { color: "#3685ff", team: 1 },
      { color: "#3685ff", team: 1 },
      { color: "#e8b45c", team: 2 },
    ];
    const r = resolveSeriesColors(three, SERIES_COLORS);
    expect(r).toMatchObject({ fallback: true, reason: "teammates" });
    expect([r.colors[0], r.colors[2]]).toEqual(["#3685ff", "#e8b45c"]);
    expect(SERIES_COLORS).toContain(r.colors[1]);
    expect(colorsClash(r.colors[0], r.colors[1])).toBe(false);
    expect(colorsClash(r.colors[2], r.colors[1])).toBe(false);
  });

  it("replaces only the later of two teams that clash", () => {
    const r = resolveSeriesColors(
      [
        { color: "#3685ff", team: 1 },
        { color: "#9b7bff", team: 2 },
      ],
      SERIES_COLORS,
    );
    expect(r).toMatchObject({ fallback: true, reason: "clash" });
    expect(r.colors[0]).toBe("#3685ff");
    expect(colorsClash(r.colors[0], r.colors[1])).toBe(false);
  });

  it("keeps every livery at 3:1 on white and gives CSS both shades", () => {
    for (const c of ["#ffffff", "#e8d36a", "#1ff3d0", "#0a0a0a"]) expect(contrast(onLight(c), "#ffffff")).toBeGreaterThanOrEqual(3);
    expect(teamColor("#ffffff")).toBe(`light-dark(${onLight("#ffffff")}, #ffffff)`);
    expect(teamColor("var(--c-team-3, red)")).toBe("var(--c-team-3, red)");
    expect(contrast(inkOn("#ffe000"), "#ffe000")).toBeGreaterThan(4.5);
  });
});

describe("chart palette", () => {
  it("keeps every pair apart, also with colour vision deficiencies, and off the brand magenta", () => {
    const pairs = SERIES_COLORS.flatMap((a, i) => SERIES_COLORS.slice(i + 1).map((b) => [a, b] as const));
    for (const [a, b] of pairs) {
      expect(deltaE(a, b), `${a} ${b}`).toBeGreaterThan(15);
      for (const kind of ["protan", "deutan"] as const) expect(deltaE(a, b, kind), `${a} ${b} ${kind}`).toBeGreaterThan(7.5);
    }
    for (const c of SERIES_COLORS) expect(deltaE(c, "#f04cc0"), c).toBeGreaterThan(15);
    expect(new Set(SERIES_COLORS_PRINT).size).toBe(SERIES_COLORS.length);
  });
});
