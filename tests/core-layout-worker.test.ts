import { describe, expect, it } from "vitest";
import { layOut } from "@/lib/core/lay-out";
import { FORMATIONS, layoutCore, type Laid } from "@/lib/core/layout";
import { createCore } from "@/lib/core/model";
import { readFileSync } from "node:fs";

const text = readFileSync("public/demo/core.json", "utf8");

describe("shapes placed beside the page", () => {
  it("are the same as those placed on it, with the same things to read them against", () => {
    const here = layoutCore(createCore(JSON.parse(text)));
    let there: typeof here | null = null;
    let done = false;
    for (const { message: m } of layOut(text, null)) {
      if ("base" in m) there = layoutCore(createCore(JSON.parse(text)), structuredClone(m.base) as Laid);
      else if ("group" in m) there!.take(m.group, m.places);
      else done = true;
    }
    expect(done).toBe(true);
    for (const { id } of FORMATIONS) {
      expect(Buffer.compare(Buffer.from(there!.positions[id].buffer), Buffer.from(here.positions[id].buffer)), id).toBe(0);
      expect(Buffer.compare(Buffer.from(there!.threads.positions[id].buffer), Buffer.from(here.threads.positions[id].buffer)), id).toBe(0);
    }
    const flat = (x: unknown) => JSON.stringify(x, (_, v) => (v instanceof Map ? [...v] : v));
    for (const k of ["shapes", "forms", "figures", "logic", "space", "wall", "first", "heat", "time"] as const) expect(flat(there![k]), k).toBe(flat(here[k]));
  });
});
