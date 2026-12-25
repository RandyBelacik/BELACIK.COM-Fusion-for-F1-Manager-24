/** The eight shapes of `lib/core/halls.ts`, and the share of the points over time that stands on the pages of drivers and constructors. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pointStream, type ResultFact } from "@/lib/analytics";
import { results, standings } from "@/lib/core/facts";
import { comb, HALLS } from "@/lib/core/halls";
import { layoutCore } from "@/lib/core/layout";
import { createCore, ofKind } from "@/lib/core/model";
import type { CoreGraph } from "@/lib/core/types";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph);
const placed = results(core).filter((r) => r.session === "race" && r.finishPosition != null);
const l = layoutCore(core);
const at = (id: (typeof HALLS)[number], r: (typeof placed)[number]) => { const i = l.first[r.ref[0]] + r.ref[1]; return [...l.positions[id].slice(i * 3, i * 3 + 3)]; };
const races = [...Map.groupBy(placed, (r) => r.raceId).values()].map((x) => [...x].sort((a, b) => a.finishPosition! - b.finishPosition!));

describe("shell, wings, colosseum, eight, medusa, rosette, hive and cascade", () => {
  it("give every record, line and guide a finite place inside the room, the same one each time", () => {
    const again = layoutCore(core);
    for (const id of HALLS) {
      expect(l.positions[id].every((x) => Number.isFinite(x) && Math.abs(x) < 4), id).toBe(true);
      expect(l.threads.positions[id].every(Number.isFinite), `${id} lines`).toBe(true);
      expect(again.positions[id], id).toEqual(l.positions[id]);
      expect([...l.halls[id].lines.flat(2), ...l.halls[id].labels.flatMap((x) => x.p)].every(Number.isFinite), `${id} guides`).toBe(true);
    }
  });
  it("wings: the driver who scored more for a constructor stands on the right, the other on the left", () => {
    for (const s of ofKind(core, "season")) {
      const own = placed.filter((r) => r.seasonId === s);
      const table = new Map(standings(core, s).map((r) => [r.key, r.points]));
      for (const list of Map.groupBy(own, (r) => r.teamId).values()) {
        const who = [...new Set(list.map((r) => r.driverId))].sort((a, b) => table.get(b)! - table.get(a)!);
        if (who.length !== 2 || table.get(who[0]) === table.get(who[1])) continue;
        for (const r of list) expect(Math.sign(at("wings", r)[0])).toBe(r.driverId === who[0] ? 1 : -1);
      }
    }
  });
  it("colosseum: winners sit lowest", () => {
    for (const [first, ...rest] of races) for (const r of rest) expect(at("colosseum", first)[1]).toBeLessThan(at("colosseum", r)[1]);
  });
  it("medusa: the worse the place, the further out a thread swings", () => {
    const far = (r: (typeof placed)[number]) => Math.hypot(at("medusa", r)[0], at("medusa", r)[2]);
    for (const [first, ...rest] of races) for (const r of rest) if (r.finishPosition! > first.finishPosition! + 3) expect(far(r)).toBeGreaterThan(far(first));
  });
  it("rosette: winners stand inside", () => {
    const far = (r: (typeof placed)[number]) => Math.hypot(at("rosette", r)[0], at("rosette", r)[2]);
    for (const [first, ...rest] of races) for (const r of rest) expect(far(r)).toBeGreaterThan(far(first));
  });
  it("cascade: after every race the leader of the championship stands highest", () => {
    for (const s of ofKind(core, "season")) {
      const own = races.filter((x) => x[0].seasonId === s).sort((a, b) => a[0].day - b[0].day).at(-1);
      const top = own && own.find((r) => r.driverId === standings(core, s)[0].key);
      if (top) for (const r of own) if (r !== top) expect(at("cascade", top)[1]).toBeGreaterThanOrEqual(at("cascade", r)[1] - 1e-6);
    }
  });
  it("hive: no two cells share a place, the first is in the middle", () => {
    const cells = comb(40);
    expect(cells[0]).toEqual([0, 0]);
    for (const [i, a] of cells.entries()) for (const b of cells.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(1.7);
  });
});

describe("share of the points over time", () => {
  const r = (raceId: number, seasonId: number, teamId: number, points: number) => ({ raceId, seasonId, round: raceId, session: "race", driverId: teamId, teamId, gridPosition: 1, finishPosition: 1, status: "finished", points, fastestLap: false }) satisfies ResultFact;
  it("counts the last race weekends of the same season only, and leaves out a race before any points", () => {
    const list = [r(1, 1, 7, 0), r(1, 1, 8, 0), r(2, 1, 7, 25), r(2, 1, 8, 0), r(3, 1, 7, 0), r(3, 1, 8, 25), r(4, 1, 8, 25), r(5, 2, 7, 5), r(5, 2, 8, 15)];
    const s = pointStream(list, "teamId", 2);
    expect(s.races.map((x) => x.raceId)).toEqual([2, 3, 4, 5]);
    expect(s.lines.map((x) => [x.id, x.points])).toEqual([[8, 65], [7, 30]]);
    expect(s.lines[1].share).toEqual([1, 0.5, 0, 0.25]);
    expect(s.races.every((_, i) => Math.abs(s.lines.reduce((a, x) => a + x.share[i], 0) - 1) < 1e-9)).toBe(true);
  });
});
