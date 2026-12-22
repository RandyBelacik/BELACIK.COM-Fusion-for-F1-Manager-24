import { describe, expect, it } from "vitest";
import { SERIES_COLORS, SERIES_COLORS_PRINT } from "@/components/charts/palette";
import { colorsClash, deltaE, lighter, onDark, resolveSeriesColors } from "@/lib/color";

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

  it("uses the palette for teammates when it has a colour for every series", () => {
    const r = resolveSeriesColors(
      [
        { color: "#3685ff", team: 1 },
        { color: "#3685ff", team: 1 },
      ],
      SERIES_COLORS,
    );
    expect(r).toMatchObject({ fallback: true, reason: "teammates" });
    expect(r.colors).toEqual([SERIES_COLORS[0], SERIES_COLORS[1]]);
  });

  it("keeps the hue for teammates in crowded charts, the second lighter", () => {
    const palette = ["#338ced", "#e76624"];
    const r = resolveSeriesColors(
      [
        { color: "#3685ff", team: 1 },
        { color: "#3685ff", team: 1 },
        { color: "#e8b45c", team: 2 },
      ],
      palette,
    );
    expect(r.fallback).toBe(false);
    expect(r.colors).toEqual(["#3685ff", lighter("#3685ff"), "#e8b45c"]);
  });

  it("switches the whole chart to the palette when two teams clash", () => {
    const r = resolveSeriesColors(
      [
        { color: "#3685ff", team: 1 },
        { color: "#9b7bff", team: 2 },
      ],
      SERIES_COLORS,
    );
    expect(r.fallback).toBe(true);
    expect(r.colors).toEqual([SERIES_COLORS[0], SERIES_COLORS[1]]);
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
