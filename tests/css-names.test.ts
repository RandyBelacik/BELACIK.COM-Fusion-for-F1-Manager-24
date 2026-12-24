/** Two parts of the application that use one class name break each other as soon as a page loads both style sheets. */
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";

const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".css")).map((f) => join("src", f));
/** Names that belong to one part and are adjusted by another on purpose. */
const SHARED = /^(?:app-bar|behind-says|core-.+|search-box|stage(?:-.+)?|is-.+)$/;

describe("class names of style sheets", () => {
  it("begin a rule in one file only", () => {
    const of = new Map<string, Set<string>>();
    for (const f of files) for (const [, sel] of readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]+)\{/g)) for (const part of sel.split(/,(?![^(]*\))/)) {
      const m = /^\s*(?:(?:html|:root)\S*\s+)?\.([a-zA-Z][\w-]*)/.exec(part);
      if (m) of.set(m[1], (of.get(m[1]) ?? new Set()).add(f));
    }
    const twice = [...of].filter(([k, v]) => v.size > 1 && !SHARED.test(k)).map(([k, v]) => `${k}: ${[...v].map((f) => basename(f)).join(", ")}`);
    expect(twice).toEqual([]);
  });
});
