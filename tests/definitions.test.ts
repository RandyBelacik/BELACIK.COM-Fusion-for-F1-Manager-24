import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as analytics from "@/lib/analytics";

describe("metric definitions", () => {
  it("are the ones in docs/ANALYTICS_METHODOLOGY.md (npm run docs:metrics)", () => {
    expect(readFileSync("docs/ANALYTICS_METHODOLOGY.md", "utf8")).toContain(analytics.definitionsMarkdown());
  });
  it("name functions that exist, and are complete", () => {
    for (const m of analytics.METRIC_GROUPS.flatMap((g) => g.metrics)) {
      for (const fn of m.code.split(", ")) expect(typeof (analytics as Record<string, unknown>)[fn], `${m.name}: ${fn}`).toBe("function");
      for (const text of [m.name, m.formula, m.unit, m.reading, m.missing]) expect(text.length, m.name).toBeGreaterThan(0);
    }
  });
});
