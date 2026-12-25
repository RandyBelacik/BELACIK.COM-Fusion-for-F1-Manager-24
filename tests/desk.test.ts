import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { weave } from "@/components/core/gl";
import { scaleFor } from "@/lib/text-scale";

describe("a large window", () => {
  /** The rule of the style sheet, worked out by hand for a window. */
  const inCss = (w: number, h: number) => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const m = css.match(/font-size: max\(100%, min\((\d+)px, 16px \+ \(min\(100vw, ([\d.]+)vh\) - (\d+)px\) \* ([\d.]+)\)\);/)!;
    const [most, tall, from, step] = m.slice(1).map(Number);
    return Math.max(16, Math.min(most, 16 + (Math.min(w, (h * tall) / 100) - from) * step)) / 16;
  };
  it("draws canvases as much larger as the style sheet sets words", () => {
    for (const [w, h] of [[1366, 768], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160], [2560, 900]]) expect(scaleFor(w, h)).toBeCloseTo(inCss(w, h), 3);
  });
  it("changes nothing up to full HD and stops at half as large again", () => {
    expect(scaleFor(1920, 1080)).toBe(1);
    expect(scaleFor(390, 844)).toBe(1);
    expect(scaleFor(2560, 1440)).toBeCloseTo(1.166, 3);
    expect(scaleFor(7680, 4320)).toBe(1.5);
  });
});

describe("the cloth between field lines", () => {
  /** Lines of eight pieces each: constructor, driver (or -1) and the time they begin at. */
  const lines = (list: [number, number, number][]) => {
    const [team, driver, time] = [[] as number[], [] as number[], [] as number[]];
    for (const [t, d, from] of list) for (let p = 0; p < 8; p++) for (const e of [0, 1]) { team.push(t); driver.push(d); time.push(from + (p + e) / 20); }
    return { count: team.length, team: Int16Array.from(team), driver: Int16Array.from(driver), time: Float32Array.from(time) } as unknown as Parameters<typeof weave>[0];
  };
  it("joins neighbours of the same constructor and nothing else", () => {
    // Three lines make two strips of two pieces each, six corners for a piece.
    expect(weave(lines([[1, -1, 0], [1, -1, 0], [1, -1, 0]]))).toHaveLength(24);
    expect(weave(lines([[1, -1, 0], [2, -1, 0]]))).toHaveLength(0);
    expect(weave(lines([[1, 7, 0], [1, 7, 0]]))).toHaveLength(0);
    expect(weave(lines([[1, -1, 0], [1, -1, 0.5]]))).toHaveLength(0);
  });
  it("only uses corners that exist", () => {
    const l = lines([[1, -1, 0], [1, -1, 0], [2, -1, 0], [2, -1, 0]]);
    expect(Math.max(...weave(l))).toBeLessThan(l.count);
  });
});

describe("movement from page to page", () => {
  it("knows every folder that holds pages of its own", () => {
    const app = "src/app/(app)";
    // A folder with two pages or more below it, except those that only pass on to another page.
    const pages = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? pages(join(d, e.name)) : e.name === "page.tsx" ? 1 : 0), 0);
    const missing: string[] = [];
    const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) { const x = join(d, e.name); if (pages(x) > 1 && !existsSync(join(x, "template.tsx"))) missing.push(x); walk(x); } };
    walk(app);
    expect(missing).toEqual([]);
  });
});
