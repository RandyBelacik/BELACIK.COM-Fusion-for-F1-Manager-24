import { describe, expect, it } from "vitest";
import { APP_NAV } from "@/components/layout/nav";
import { contextHref, parseSeasonId, usesSeason, withoutContext, withSeason } from "@/lib/context";

const href = (path: string, query: string, careerChanged = false) => contextHref(path, new URLSearchParams(query), 7, careerChanged);

describe("shared season context", () => {
  it("accepts only positive integer season ids", () => {
    expect(parseSeasonId("12")).toBe(12);
    expect(parseSeasonId(["3", "4"])).toBe(3);
    for (const bad of ["", "0", "-1", "1.5", "abc", "1e999", null, undefined]) expect(parseSeasonId(bad)).toBeNull();
  });
  it("keeps the page and its other parameters when the season changes", () => {
    expect(href("/analysis", "season=1&drivers=4,5")).toBe("/analysis?season=7&drivers=4%2C5");
    expect(href("/drivers/9", "")).toBe("/drivers/9?season=7");
  });
  it("leaves pages that belong to one season for their list", () => {
    expect(href("/races/55", "season=1")).toBe("/races?season=7");
    expect(href("/seasons/1", "")).toBe("/seasons/7");
  });
  it("drops selections of the old career when the career changes", () => {
    expect(href("/drivers/9", "", true)).toBe("/drivers?season=7");
    expect(href("/compare/drivers", "ids=1,2&scope=all", true)).toBe("/compare/drivers?season=7");
  });
});

describe("pages without a career in view", () => {
  it("hides the picker on file and workspace pages only", () => {
    expect(["/data/sources", "/data/explorer", "/open/abc/switch"].every(withoutContext)).toBe(true);
    expect(["/dashboard", "/data/coverage", "/career"].some(withoutContext)).toBe(false);
  });
});

describe("links that carry the season", () => {
  it("adds the season to season pages only, once, before the hash", () => {
    expect(withSeason("/races", 7)).toBe("/races?season=7");
    expect(withSeason("/compare/drivers?ids=1", 7)).toBe("/compare/drivers?ids=1&season=7");
    expect(withSeason("/drivers/3#results", 7)).toBe("/drivers/3?season=7#results");
    expect(withSeason("/races?season=2", 7)).toBe("/races?season=2");
    expect(withSeason("/data/import", 7)).toBe("/data/import");
    expect(withSeason("/docs", 7)).toBe("/docs");
    expect(withSeason("/races", null)).toBe("/races");
  });
  it("covers every analytical page of the navigation", () => {
    for (const link of APP_NAV.flatMap((g) => g.children)) {
      if (link.href !== "/seasons") expect(usesSeason(link.href), link.href).toBe(true);
    }
  });
});
