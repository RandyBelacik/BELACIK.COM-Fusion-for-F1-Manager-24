import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ran } from "@/lib/core/facts";
import { createCore } from "@/lib/core/model";
import { ofKind } from "@/lib/core/model";
import { thoughtsOf } from "@/lib/core/thoughts";
import { sealOf, type SealRace } from "@/lib/seal";
import { tracesOf, traceText } from "@/components/stage/people";
import type { ResultFact } from "@/lib/analytics/types";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")));
const race = (year: number, round: number, won: number | null): SealRace => ({ year, round, won, color: won == null ? null : "#ff0000" });

describe("the seal of a career", () => {
  it("has a ray for every finished race, a ring for every season with one, and marks what is still to come", () => {
    const s = sealOf([race(2025, 1, 7), race(2024, 2, 7), race(2024, 1, 8), race(2024, 3, 7), race(2025, 2, null), race(2026, 1, null)])!;
    expect(s.rays).toHaveLength(4);
    expect(s.rims).toHaveLength(2);
    expect(s.ahead.match(/M/g)).toHaveLength(1);
    // In the order of the races: only the one of driver 8 is short.
    expect(s.rays.map((r) => r.long)).toEqual([false, true, true, true]);
    expect(s.says).toContain("4 races of 2024, 2025");
  });
  it("does not exist before the first race", () => expect(sealOf([race(2024, 1, null)])).toBeNull());
});

describe("the heartbeat", () => {
  it("knows every finished race once, in order", () => {
    const list = ran(core);
    expect(list.length).toBeGreaterThan(10);
    expect(new Set(list.map((r) => r.raceId)).size).toBe(list.length);
    expect(list.every((r, i) => r.finishPosition === 1 && r.session === "race" && (i === 0 || list[i - 1].day <= r.day))).toBe(true);
  });
});

describe("what the Core says when it is left alone", () => {
  const all = thoughtsOf(core, [], [], new Set());
  it("goes through every finding once, each with its records and its rule", () => {
    expect(all.length).toBeGreaterThan(5);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    expect(all.every((t) => t.refs.length && t.rule && t.value)).toBe(true);
  });
  it("begins with those who are followed and says why", () => {
    const i = ran(core)[0].driverId;
    const t = thoughtsOf(core, [i], [], new Set())[0];
    expect(t.nodes).toContain(i);
    expect(t.why).toBe(`Because you follow ${core.nodes[i].n}`);
  });
  it("puts what was shown before at the end", () => {
    const seen = new Set([all[0].id]);
    expect(thoughtsOf(core, [], [], seen).at(-1)!.id).toBe(all[0].id);
  });
  it("does not make a finding for a circuit that was opened", () => {
    expect(thoughtsOf(core, [], [ofKind(core, "circuit")[0]], new Set()).every((t) => !t.why)).toBe(true);
  });
});

describe("every race of a driver as a row of marks", () => {
  const r = (raceId: number, driverId: number, teamId: number, finishPosition: number | null, status: ResultFact["status"] = "finished"): ResultFact => ({ raceId, seasonId: 1, round: raceId, session: "race", driverId, teamId, gridPosition: 1, finishPosition, status, points: 0, fastestLap: false }) as ResultFact;
  it("keeps the place in the calendar, a retirement as such, and the better car of a constructor", () => {
    const rows = [r(1, 1, 5, 1), r(1, 2, 5, 3), r(2, 2, 5, 4), r(3, 1, 5, null, "dnf"), r(3, 2, 5, 2)];
    const d = tracesOf(rows, "driverId").get(1)!;
    expect(d.races).toBe(3);
    expect(d.marks).toEqual([[0, 1], [2, 0]]);
    expect(tracesOf(rows, "teamId").get(5)!.marks).toEqual([[0, 1], [1, 4], [2, 2]]);
    expect(traceText("A", d, "2024")).toBe("A, 2024: 2 of 3 races, 1 finished, 1 won");
  });
});
