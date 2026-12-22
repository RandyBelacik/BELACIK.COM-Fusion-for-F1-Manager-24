import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countChanges, resolveBuildInfo } from "../scripts/build-number.mjs";

describe("build number", () => {
  it("counts what was added, changed, fixed or removed, not lines, releases or research", () => {
    const log = "# Changelog\n\n## B (Build 0.1.4)\n\nAdded\n- One thing\n  over two lines.\n- Another\n\nResearch\n- A study\n\nRemoved\n- A file\n\n## A (Build 0.1.1)\n- First\n";
    expect(countChanges(log)).toBe(4);
    expect(countChanges("")).toBe(0);
  });

  it("agrees with the newest release in the changelog", async () => {
    const newest = /^## .*\(Build (0\.1\.\d+)\)$/m.exec(readFileSync("CHANGELOG.md", "utf8"))?.[1];
    expect((await resolveBuildInfo()).version).toBe(newest);
  });
});
