import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { releasesOf } from "@/lib/changelog";
import { countChanges } from "../scripts/build-number.mjs";

describe("the changelog as releases", () => {
  it("reads the oldest release first and leaves out what did not change the product", () => {
    const text = "# Changelog\n\n- not an entry of a release\n\n## Two (Build 0.1.3)\n\nFixed\n- a\n\nResearch\n- b\n\n## One (Build 0.1.2)\n\nAdded\n- c\nRemoved\n- d\n";
    expect(releasesOf(text)).toEqual([{ title: "One (Build 0.1.2)", kinds: ["added", "removed"] }, { title: "Two (Build 0.1.3)", kinds: ["fixed"] }]);
  });
  it("counts as many changes as the number of the build", () => {
    const text = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");
    expect(releasesOf(text).reduce((n, r) => n + r.kinds.length, 0)).toBe(countChanges(text));
  });
});
