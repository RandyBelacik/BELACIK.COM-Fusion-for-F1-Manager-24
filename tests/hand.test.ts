import { describe, expect, it } from "vitest";
import { SIGNS } from "@/components/core/shape-signs";
import { FAMILY_ORDER, FORMATIONS } from "@/lib/core/layout";
import { EDGE, stepAt } from "@/lib/core/near";
import { down, follow } from "@/lib/tilt";

describe("a device that is tilted", () => {
  it("knows which way is down without a jump when it is held upright", () => {
    expect(down({ beta: 0, gamma: 0 })).toEqual([0, 0]);
    expect(down({ beta: null, gamma: 3 })).toBeNull();
    const [a, b] = [down({ beta: 89, gamma: 40 })!, down({ beta: 91, gamma: -40 })!];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.05);
  });

  it("takes the way it is held as level, leans against it and comes back", () => {
    const read = follow();
    expect(read({ beta: 45, gamma: 0 }, 0)).toEqual([0, 0]);
    const lean = read({ beta: 45, gamma: 15 }, 16);
    expect(lean[0]).toBeGreaterThan(0.3);
    let later = lean;
    for (let t = 32; t < 30_000; t += 100) later = read({ beta: 45, gamma: 15 }, t);
    expect(Math.abs(later[0])).toBeLessThan(0.02);
  });

  it("never leans further than its limit and ignores a sensor that says nothing", () => {
    const read = follow();
    read({ beta: 0, gamma: 0 }, 0);
    expect(read({ beta: 0, gamma: 80 }, 1)[0]).toBe(1);
    expect(read({ beta: null, gamma: null }, 2)).toEqual([0, 0]);
  });
});

describe("the bar of shapes", () => {
  it("has a sign of its own for every shape, drawn inside its square", () => {
    const paths = FORMATIONS.map((f) => SIGNS[f.id]);
    expect(new Set(paths).size).toBe(FORMATIONS.length);
    for (const d of paths) {
      expect(d).toMatch(/^M/);
      expect(d).not.toMatch(/NaN|undefined/);
      // Every place that is named outright, not as a step.
      for (const [, x, y] of d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) for (const v of [x, y]) { expect(Number(v)).toBeGreaterThanOrEqual(0); expect(Number(v)).toBeLessThanOrEqual(24); }
    }
  });
});

it("keeps the archive where the drawing expects it", () => expect(FAMILY_ORDER.indexOf("archive")).toBe(4));

describe("the steps of coming closer", () => {
  it("begin where the gauge says so", () => {
    expect(stepAt(1, 0)).toBe(0);
    EDGE.forEach((e, i) => expect(stepAt(e, 0)).toBe(i + 1));
  });
});
