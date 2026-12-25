/** The ten shapes of `lib/core/ways.ts`, and where records stand that are not results: with the race they name, and with what is said about them. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { circuitOf, results, weekendOf, type CoreResult } from "@/lib/core/facts";
import { signals } from "@/lib/core/signals";
import { layoutCore, type FormationId } from "@/lib/core/layout";
import { createCore, ofKind } from "@/lib/core/model";
import { standsOf } from "@/lib/core/stands";
import type { CoreGraph } from "@/lib/core/types";
import { ropeOf, tailOf, WAYS } from "@/lib/core/ways";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph);
const l = layoutCore(core);
const main = results(core).filter((r) => r.session === "race");
const placed = main.filter((r) => r.finishPosition != null);
const spot = (id: FormationId, i: number) => [...l.positions[id].slice(i * 3, i * 3 + 3)];
const at = (id: FormationId, r: CoreResult) => spot(id, l.first[r.ref[0]] + r.ref[1]);
const races = [...Map.groupBy(placed, (r) => r.raceId).values()].map((x) => [...x].sort((a, b) => a.finishPosition! - b.finishPosition!));

describe("ten shapes that answer a question", () => {
  it("give every record, line and guide a finite place inside the room", () => {
    for (const id of WAYS) {
      expect(l.positions[id].every((x) => Number.isFinite(x) && Math.abs(x) < 4), id).toBe(true);
      expect(l.threads.positions[id].every(Number.isFinite), `${id} lines`).toBe(true);
      expect([...l.ways[id].lines.flat(2), ...l.ways[id].labels.flatMap((x) => x.p)].every(Number.isFinite), `${id} guides`).toBe(true);
    }
  });
  it("abacus: the same start and finish share a pile, and no two beads a place", () => {
    const seen = new Set<string>();
    for (const r of placed) {
      const [x, y, z] = at("abacus", r);
      seen.add([x, y, z].map((v) => v.toFixed(4)).join());
      if (r.gridPosition === r.finishPosition && r.gridPosition! > 0) expect(x).toBeCloseTo(z, 5);
    }
    expect(seen.size).toBe(placed.length);
  });
  it("sheets: the race stands right of qualifying, and everybody keeps their height", () => {
    const si = core.sets.findIndex((s) => s.id === "qualifying");
    const s = core.sets[si];
    const p = s.links.length + s.fields.findIndex((f) => f.k === "position");
    const heights = new Map<number, number>();
    s.rows.forEach((row, i) => { const [x, y] = spot("sheets", l.first[si] + i); expect(x).toBeLessThan(at("sheets", main[0])[0]); heights.set(row[p] as number, y); });
    for (const r of placed) if (heights.has(r.finishPosition!)) expect(Math.abs(at("sheets", r)[1] - heights.get(r.finishPosition!)!)).toBeLessThan(0.03);
  });
  it("comets: the winner is the head, and the order of the tail is that of the finish", () => {
    const far = (r: CoreResult) => { const [x, , z] = at("comets", r); return Math.hypot(x, z); };
    for (const own of races) own.reduce((a, b) => { expect(far(b)).toBeGreaterThanOrEqual(far(a) - 1e-5); return b; });
    expect(tailOf({ finishPosition: 2, totalTimeMs: 5_001_000, lapsCompleted: 50 }, { totalTimeMs: 5_000_000, lapsCompleted: 50 })).toBeCloseTo(0.074);
    expect(tailOf({ finishPosition: 18, totalTimeMs: 5_001_000, lapsCompleted: 49 }, { totalTimeMs: 5_000_000, lapsCompleted: 50 })).toBeCloseTo(0.87);
  });
  it("river: after every race the leading constructor is the highest stream", () => {
    const top = main.filter((r) => r.raceId === main.at(-1)!.raceId).map((r) => ({ r, y: at("river", r)[1] })).sort((a, b) => b.y - a.y)[0].r;
    const table = [...Map.groupBy(results(core).filter((r) => r.seasonId === top.seasonId), (r) => r.teamId)].map(([k, x]) => [k, x.reduce((a, r) => a + r.points, 0)] as const).sort((a, b) => b[1] - a[1]);
    expect(top.teamId).toBe(table[0][0]);
  });
  it("ropes: whoever finished ahead in the same car lies on top", () => {
    expect([...ropeOf(main).values()].every((x) => x.wide >= 0 && x.wide <= 1)).toBe(true);
    for (const own of Map.groupBy(placed, (r) => `${r.raceId} ${r.teamId}`).values()) if (own.length === 2) {
      const [a, b] = [...own].sort((x, y) => x.finishPosition! - y.finishPosition!);
      expect(at("ropes", a)[1]).toBeGreaterThan(at("ropes", b)[1]);
    }
  });
  it("arch: a driver only gets older, from left to right", () => {
    for (const own of Map.groupBy(placed, (r) => r.driverId).values()) {
      const turn = own.map((r) => { const [x, y] = at("arch", r); return Math.atan2(y + 0.72, x / 1.12); });
      turn.reduce((a, b) => { expect(b).toBeLessThanOrEqual(a + 1e-5); return b; });
    }
  });
  it("fan: a line never falls", () => {
    for (const own of Map.groupBy(main, (r) => r.driverId).values()) own.map((r) => at("fan", r)[1]).reduce((a, b) => { expect(b).toBeGreaterThanOrEqual(a - 1e-6); return b; });
  });
  it("tide: income stands above the level, spending below", () => {
    const si = core.sets.findIndex((s) => s.id === "money");
    const s = core.sets[si];
    const k = s.links.length + s.fields.findIndex((f) => f.k === "amount");
    s.rows.forEach((row, i) => { if (row[k]) expect(Math.sign(spot("tide", l.first[si] + i)[1])).toBe(Math.sign(row[k] as number)); });
  });
  it("atom: a win is nearer to the core than any other result", () => {
    const far = (r: CoreResult) => Math.hypot(...at("atom", r));
    expect(Math.max(...placed.filter((r) => r.finishPosition === 1).map(far))).toBeLessThan(Math.min(...placed.filter((r) => r.finishPosition !== 1).map(far)));
  });
});

describe("everything stands where it belongs", () => {
  it("tracks: a record that names a race stands at the circuit of that race", () => {
    const centre = new Map(ofKind(core, "circuit").map((x) => [x, spot("tracks", x)]));
    const wrong: string[] = [];
    core.sets.forEach((s, si) => {
      const m = s.links.indexOf("race");
      if (m < 0 || s.family === "archive" || s.family === "before") return;
      s.rows.forEach((row, i) => {
        if ((row[m] as number) < 0) return;
        const p = spot("tracks", l.first[si] + i);
        const near = [...centre].sort((a, b) => Math.hypot(a[1][0] - p[0], a[1][2] - p[2]) - Math.hypot(b[1][0] - p[0], b[1][2] - p[2]))[0][0];
        if (near !== circuitOf(core, row[m] as number)) wrong.push(`${s.id} ${i}`);
      });
    });
    expect(wrong).toEqual([]);
  });
  it("in every shape filled by formulas, a record of a weekend stands with a result of that weekend", () => {
    const held = weekendOf(core);
    const si = core.sets.findIndex((s) => s.id === "stops");
    const s = core.sets[si];
    const [p, m] = [s.links.indexOf("driver"), s.links.indexOf("race")];
    for (const id of ["shell", "wings", "eight", "medusa", "rosette", "hive", "cascade", "pyramid", "river", "ropes", "arch", "fan", "comets", "atom"] as const) s.rows.forEach((row, i) => {
      const r = held(p >= 0 ? (row[p] as number) : -1, l.team[l.first[si] + i], row[m] as number);
      if (!r) return;
      const [a, b] = [spot(id, l.first[si] + i), at(id, r)];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), id).toBeLessThan(0.05);
    });
  });
  it("a finding writes the name of a driver at the record it is about", () => {
    let said = 0;
    for (const f of signals(core)) {
      for (const [node, point] of standsOf(core, l, f.nodes, f.refs)) {
        if (core.nodes[node].k !== "driver") continue;
        const [si, ri] = [l.set[point], l.row[point]];
        expect(f.refs.some((r) => r[0] === si && r[1] === ri)).toBe(true);
        expect(core.sets[si].rows[ri]).toContain(node);
        said++;
      }
    }
    expect(said).toBeGreaterThan(3);
  });
});
