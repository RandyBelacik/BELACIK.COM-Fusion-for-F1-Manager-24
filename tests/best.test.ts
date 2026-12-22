import { describe, expect, it } from "vitest";
import { bestFlags, bestValue } from "@/lib/analytics/best";

describe("best in column", () => {
  it("picks the maximum or minimum by direction", () => {
    expect(bestValue([3, 7, 5], "high")).toBe(7);
    expect(bestValue([3, 7, 5], "low")).toBe(3);
  });
  it("never treats a missing value as best or as zero", () => {
    expect(bestValue([null, 4, undefined, 6], "low")).toBe(4);
    expect(bestFlags([null, 4, 6], "low")).toEqual([false, true, false]);
  });
  it("marks every tied value", () => {
    expect(bestFlags([2, 1, 1], "low")).toEqual([false, true, true]);
  });
  it("has no best with fewer than two values or when all are equal", () => {
    expect(bestValue([5], "high")).toBeNull();
    expect(bestValue([null, 5], "high")).toBeNull();
    expect(bestValue([2, 2, 2], "high")).toBeNull();
  });
  it("marks nobody when the best value is common", () => {
    expect(bestValue([0, 0, 0, 0, 1, 2], "low")).toBeNull();
    expect(bestValue([0, 0, 0, 1, 2, 3], "low")).toBe(0);
    expect(bestValue([...Array(4).fill(0), ...Array(20).fill(1)], "low")).toBe(0);
  });
});
