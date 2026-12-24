import { describe, expect, it } from "vitest";
import { drawingsOf, flowOf, ranksOf, streamOf, treemap, type Bars, type Lines, type Matrix } from "@/lib/core/drawn";

const lines = (v: (number | null)[][], y: Lines["y"] = { label: "Points", f: "points" }): Lines => ({ is: "lines", x: v[0].map((_, i) => ({ label: `Round ${i + 1}`, short: String(i + 1) })), y, series: v.map((s, i) => ({ name: `D${i}`, node: i, v: s })) });
const bars = (v: number[], more: Partial<Bars> = {}): Bars => ({ is: "bars", f: "int", items: v.map((x, i) => ({ label: `D${i}`, v: [x] })), ...more });

describe("other drawings of the same numbers", () => {
  it("adds up only what can be added", () => {
    expect(drawingsOf(lines([[1, 2], [2, 3], [0, 1]]))).toEqual(["lines", "heat", "small", "ranks", "stream"]);
    expect(drawingsOf(lines([[1, 2], [2, 3], [3, 1]], { label: "Place", f: "int", places: true }))).toEqual(["lines", "heat", "small"]);
    expect(drawingsOf(lines([[-1, 2], [2, 3], [3, 1]]))).not.toContain("stream");
    expect(drawingsOf(bars([3, 2, 1]))).toEqual(["bars", "area", "fan"]);
    expect(drawingsOf(bars([3, 2, 1], { f: "sec" }))).toEqual(["bars", "fan"]);
    expect(drawingsOf(bars([3, -2, 1], { signed: true }))).toEqual(["bars"]);
    expect(drawingsOf(bars([0, 0, 0]))).toEqual(["bars"]);
  });
  it("gives every value its area, inside the frame and without one covering another", () => {
    const v = [50, 20, 0, 12, 9, 5, 3, 1];
    const boxes = treemap(v, 300, 200);
    expect(boxes).toHaveLength(7);
    for (const b of boxes) {
      expect(b.w * b.h).toBeCloseTo((v[b.i] / 100) * 60000, 6);
      expect(b.x).toBeGreaterThanOrEqual(-1e-6); expect(b.y).toBeGreaterThanOrEqual(-1e-6);
      expect(b.x + b.w).toBeLessThanOrEqual(300 + 1e-6); expect(b.y + b.h).toBeLessThanOrEqual(200 + 1e-6);
      for (const o of boxes) if (o !== b) expect(Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x) > 1e-6 && Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y) > 1e-6).toBe(false);
    }
  });
  it("leaves a gap where a value is missing", () => {
    const { bands, most } = streamOf(lines([[1, 4], [null, 2], [3, 0]]));
    expect(most).toBe(6);
    expect(bands[1][0]).toBeNull();
    expect(bands.map((b) => b[1])).toEqual([[-3, 1], [1, 3], [3, 3]]);
  });
  it("shares a rank between those who are level", () => {
    expect(ranksOf(lines([[5, 5], [5, null], [1, 9]]))).toEqual([[1, 2], [1, null], [3, 1]]);
  });
  it("sends out of a row as much as arrives in the columns", () => {
    const n = (x: number) => ({ t: String(x), n: x, tip: "" });
    const m: Matrix = { is: "matrix", corner: "Grid", rows: [{ label: "P1" }, { label: "P2" }], cols: [{ label: "P1", short: "1" }, { label: "P2", short: "2" }], cells: [[n(3), n(1)], [n(2), null]] };
    expect(drawingsOf(m)).toEqual(["matrix", "flow"]);
    const f = flowOf(m);
    expect([f.out, f.into, f.total]).toEqual([[4, 2], [5, 1], 6]);
    expect(f.ways).toEqual([{ from: 0, to: 0, n: 3, a: 0, b: 0 }, { from: 0, to: 1, n: 1, a: 3, b: 0 }, { from: 1, to: 0, n: 2, a: 0, b: 3 }]);
  });
});
