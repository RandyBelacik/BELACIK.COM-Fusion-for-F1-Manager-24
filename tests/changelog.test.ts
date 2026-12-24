import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { piecesOf, releasesOf } from "@/lib/changelog";
import { countChanges } from "../scripts/build-number.mjs";

describe("the changelog as releases", () => {
  it("reads the oldest release first and leaves out what did not change the product", () => {
    const text = "# Changelog\n\n- not an entry of a release\n\n## Two (Build 0.1.3)\n\nFixed\n- a **new** thing\n  on two lines\n\nResearch\n- b\n\n## One (Build 0.1.2)\n\nAdded\n- c\nRemoved\n- d\n";
    expect(releasesOf(text)).toEqual([
      { title: "One", build: "0.1.2", changes: [{ kind: "added", text: "c" }, { kind: "removed", text: "d" }] },
      { title: "Two", build: "0.1.3", changes: [{ kind: "fixed", text: "a **new** thing on two lines" }] },
    ]);
  });
  it("counts as many changes as the number of the build", () => {
    const text = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");
    expect(releasesOf(text).reduce((n, r) => n + r.changes.length, 0)).toBe(countChanges(text));
    expect(releasesOf(text).every((r) => r.build && r.changes.every((c) => c.text))).toBe(true);
    // The newest version carries the number that the entries add up to.
    expect(releasesOf(text).at(-1)!.build).toBe(`0.1.${countChanges(text)}`);
  });
  it("reads the marks of an entry and loses no word", () => {
    expect(piecesOf("**A race** in `core` as *Compare*.")).toEqual([{ as: "b", text: "A race" }, { as: null, text: " in " }, { as: "code", text: "core" }, { as: null, text: " as " }, { as: "em", text: "Compare" }, { as: null, text: "." }]);
    expect(piecesOf("5 * 3 is 15")).toEqual([{ as: null, text: "5 * 3 is 15" }]);
  });
});
