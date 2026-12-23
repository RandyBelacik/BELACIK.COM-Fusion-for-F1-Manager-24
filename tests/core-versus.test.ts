/** Two careers side by side, what is written beside a point, and what a half-typed line points at. */
import { describe, expect, it } from "vitest";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { ask } from "@/lib/core/ask";
import { captionOf, factsOf, recordLines, shortOf } from "@/lib/core/captions";
import { results, sprintQualifyingFacts } from "@/lib/core/facts";
import { graphOfDataset } from "@/lib/core/from-dataset";
import { createCore, findNode, ofKind, type Core } from "@/lib/core/model";
import { changed, readScreen, sayScreen, screenOf, type Screen, type Spec } from "@/lib/core/screens";
import { screenText } from "@/lib/core/screens/text";
import type { Block } from "@/lib/core/screens/types";
import { sense } from "@/lib/core/sense";
import { signals } from "@/lib/core/signals";
import { keepSide, kinship, pairs, sameRace, sideOf, trunk } from "@/lib/core/versus";

const made = (change: (d: CanonicalDatasetInput) => void = () => {}) => {
  const d = structuredClone(buildDevFixture()) as CanonicalDatasetInput;
  change(d);
  return createCore(graphOfDataset(d));
};
const run = (d: CanonicalDatasetInput) => d.seasons.flatMap((s) => s.races.filter((r) => r.results?.length));
const swapFirstTwo = (r: ReturnType<typeof run>[number]) => {
  const main = r.results!.filter((x) => x.session === "race" && x.finishPosition != null).sort((a, b) => a.finishPosition! - b.finishPosition!);
  [main[0].driverRef, main[1].driverRef] = [main[1].driverRef, main[0].driverRef];
  [main[0].teamRef, main[1].teamRef] = [main[1].teamRef, main[0].teamRef];
};
const core = made();
const total = new Set(results(core).map((r) => r.raceId)).size;
/** The comparison with B as the second save. */
const beside = (a: Core, b: Core, key: string, spec: Partial<Spec> = {}): Screen => {
  keepSide({ key, core: b, label: "The other one", career: null });
  return screenOf(a, { id: "versus", ...spec, opt: { with: key, ...spec.opt } })!;
};
const table = (s: Screen, view: string) => s.views.find((v) => v.id === view)!.blocks.find((b): b is Extract<Block, { is: "table" }> => b.is === "table")!;
const column = (t: ReturnType<typeof table>, label: string) => t.cols.findIndex((c) => c.label === label);

describe("two saves side by side", () => {
  it("knows an earlier point of the same career by its races, not by its ids", () => {
    // The people are listed the other way round, so every id differs.
    const early = made((d) => { d.drivers.reverse(); run(d).slice(-3).forEach((r) => { r.results = []; r.qualifying = []; r.stages = []; r.completed = false; }); });
    const t = trunk(core, early);
    expect([t.common.length, t.alike, t.onlyA.length, t.onlyB.length]).toEqual([total - 3, total - 3, 3, 0]);
    expect(kinship(core, early)).toBe(`All ${total - 3} races they share ended the same: one career. A holds 3 races more.`);
    for (const [a, b] of pairs(core, early).to) expect(core.nodes[a].n).toBe(early.nodes[b].n);
    // One career is compared as it is: the later save has more points.
    const s = beside(core, early, "file-early");
    const rows = table(s, "drivers");
    expect(rows.rows.reduce((n, r) => n + ((r.v[column(rows, "Points A")] as number) - (r.v[column(rows, "Points B")] as number)), 0)).toBeGreaterThan(0);
  });

  it("finds the race at which two careers part, and counts only races of both by default", () => {
    const other = made((d) => { const l = run(d); swapFirstTwo(l[4]); l.at(-1)!.results = []; l.at(-1)!.completed = false; });
    const t = trunk(core, other);
    expect(t.alike).toBe(4);
    expect(t.common.filter((r) => !r.same)).toHaveLength(1);
    expect(kinship(core, other)).toMatch(/^The same career for 4 races, then .+ ended differently\.$/);
    const s = beside(core, other, "file-branch");
    expect(s.controls!.find((c) => c.id === "count")!.value).toBe("both");
    // Without the last race both have the same number of points to give; the two who changed places differ by the same amount.
    const rows = table(s, "drivers");
    const apart = rows.rows.map((r) => r.v[column(rows, "B to A")] as number).filter((v) => v !== 0 && v != null);
    expect(apart).toHaveLength(2);
    expect(apart[0] + apart[1]).toBeCloseTo(0);
    const every = beside(core, other, "file-branch", { opt: { count: "all" } });
    expect(table(every, "drivers").rows.filter((r) => r.v[column(rows, "B to A")]).length).toBeGreaterThan(2);
    // The race that parts them is in the light, with its records.
    const race = t.common[4].a;
    expect(s.nodes).toContain(race);
    expect(s.refs!.length).toBe(results(core).filter((r) => r.raceId === race).length);
    expect(sameRace(core, other, race, t.common[4].b)).toBe(false);
  });

  it("keeps what only one of them has on its own side", () => {
    const other = made((d) => { const x = d.drivers[0]; x.firstName = "Nobody"; x.lastName = "Else"; const t = d.teams[0]; t.name = "Renamed Racing"; });
    const p = pairs(core, other);
    const mine = ofKind(core, "driver").filter((i) => !p.to.has(i));
    expect(mine).toHaveLength(1);
    const s = beside(core, other, "file-named");
    const rows = table(s, "drivers");
    const lone = rows.rows.filter((r) => typeof r.v[0] === "string");
    expect(lone.map((r) => r.v[0])).toEqual(["Nobody Else"]);
    expect(lone[0].v[column(rows, "Points A")]).toBeNull();
    // A missing value is never a difference.
    expect(lone[0].v[column(rows, "B to A")]).toBeNull();
    expect(table(s, "teams").rows.some((r) => r.v[0] === "Renamed Racing")).toBe(true);
    expect(screenText(core, s, "drivers", 99)).toContain("Nobody Else");
  });

  it("does not mix two people of one name", () => {
    const twins = made((d) => { const [x, y] = d.drivers; y.firstName = x.firstName; y.lastName = x.lastName; x.dateOfBirth = "1999-01-01"; y.dateOfBirth = "2001-01-01"; });
    const p = pairs(twins, twins);
    const two = ofKind(twins, "driver").filter((i) => twins.nodes[i].n === twins.nodes[ofKind(twins, "driver")[0]].n);
    expect(two).toHaveLength(2);
    for (const i of two) expect(p.to.get(i)).toBe(i);
    const unborn = made((d) => { const [x, y] = d.drivers; y.firstName = x.firstName; y.lastName = x.lastName; x.dateOfBirth = null; y.dateOfBirth = null; });
    for (const i of ofKind(unborn, "driver").slice(0, 2)) expect(pairs(unborn, unborn).to.has(i)).toBe(false);
  });

  it("takes a short and a long first name for one person only with the same surname and birthday", () => {
    const [short, long, other] = [["Alex", "2001-05-05"], ["Alexander", "2001-05-05"], ["Alexander", "2002-05-05"]].map(([first, born]) => made((d) => { Object.assign(d.drivers[0], { firstName: first, lastName: "Vess", dateOfBirth: born }); }));
    const who = (c: typeof short) => ofKind(c, "driver").find((i) => c.nodes[i].n.endsWith("Vess"))!;
    expect(pairs(short, long).to.get(who(short))).toBe(who(long));
    expect(pairs(short, other).to.has(who(short))).toBe(false);
    // Written differently, the races are still the same ones.
    expect(trunk(short, long).common.every((r) => r.same)).toBe(true);
  });

  it("says that two careers of other years have no race in common, and still shows both", () => {
    const later = made((d) => d.seasons.forEach((s) => { s.year += 20; s.races.forEach((r) => { if (r.raceDate) r.raceDate = `${Number(r.raceDate.slice(0, 4)) + 20}${r.raceDate.slice(4)}`; }); }));
    expect(kinship(core, later)).toBe("The two have no race in common.");
    const s = beside(core, later, "file-later");
    expect(s.controls!.some((c) => c.id === "count")).toBe(false);
    for (const v of s.views) expect(screenText(core, s, v.id, 5)).not.toMatch(/NaN|undefined|\[object/);
    expect(table(s, "drivers").rows.length).toBeGreaterThan(5);
  });

  it("opens from a line, stays empty without a second save, and forgets files that were only opened", () => {
    const empty = screenOf(core, { id: "versus" })!;
    expect(empty.views).toHaveLength(0);
    expect(empty.sub).toMatch(/Choose/);
    expect(screenOf(core, { id: "versus", opt: { with: "file-gone" } })!.sub).toMatch(/Choose it again/);
    expect(readScreen(core, "compare saves with=12")).toMatchObject({ id: "versus", opt: { with: "12" } });
    const line = sayScreen(core, { id: "versus", opt: { with: "12", of: "teams" }, view: "table" });
    expect(readScreen(core, line)).toMatchObject({ id: "versus", view: "table", opt: { with: "12", of: "teams" } });
    // A comparison of drivers is still what it was.
    expect(readScreen(core, "compare")!.id).toBe("compare");
    for (let i = 0; i < 6; i++) keepSide({ key: `file-${i}`, core, label: "x", career: null });
    expect(sideOf("file-0")).toBeUndefined();
    expect(sideOf("file-5")).toBeTruthy();
  });

  it("shows one driver, one constructor and one race of both", () => {
    const other = made((d) => swapFirstTwo(run(d)[2]));
    const t = trunk(core, other);
    const race = t.common[2].a;
    const spec: Spec = { id: "versus", opt: { with: "file-one" } };
    const s = beside(core, other, "file-one", changed(spec, "node", `race:${core.nodes[race].id}`));
    const rows = table(s, "race");
    const moved = rows.rows.map((r) => r.v[column(rows, "Places")] as number | null).filter((v) => v);
    expect(moved.sort()).toEqual([-1, 1]);
    for (const k of ["driver", "team"] as const) {
      const who = results(core).find((r) => r.raceId === race && r.finishPosition === 1)![k === "driver" ? "driverId" : "teamId"];
      const one = beside(core, other, "file-one", { keys: [`${k}:${core.nodes[who].id}`] });
      expect(one.views.find((v) => v.id === "one")!.label).toBeTruthy();
      expect(table(one, "one").rows.length).toBeGreaterThan(3);
    }
  });
});

describe("sprint qualifying in the Core", () => {
  it("has an order for every sprint weekend of the newest season, and a window, a question and a finding", () => {
    const facts = sprintQualifyingFacts(core);
    // Like the game, the demo keeps the stages of the newest season only.
    const newest = results(core).at(-1)!.seasonId;
    const sprints = new Set(results(core).filter((r) => r.session === "sprint" && r.seasonId === newest).map((r) => r.raceId));
    expect(sprints.size).toBeGreaterThan(0);
    expect(new Set(facts.map((f) => f.raceId))).toEqual(sprints);
    for (const [, l] of Map.groupBy(facts, (f) => f.raceId)) expect(l.map((f) => f.position)).toEqual(l.map((_, i) => i + 1));
    const w = screenOf(core, readScreen(core, "qualifying sprint")!)!;
    expect(w.title).toMatch(/^Sprint qualifying/);
    const race = [...sprints][0];
    const r = screenOf(core, readScreen(core, `race @race:${core.nodes[race].id}`)!)!;
    expect(r.views.map((v) => v.id)).toContain("sprintquali");
    const poles = ask(core, "most sprint poles");
    expect(poles.kind).toBe("rank");
    const found = signals(core).find((x) => x.id === "sprint");
    if (found) expect(ask(core, found.line!).rows[0].node).toBe(found.nodes[0]);
  });
});

describe("what is written beside a point", () => {
  it("has a short line and facts for everything that stands in the Core", () => {
    core.nodes.forEach((_, i) => {
      expect(captionOf(core, i)).not.toMatch(/NaN|undefined|null/);
      for (const [label, value] of factsOf(core, i)) { expect(label).toBeTruthy(); expect(value).toBeTruthy(); expect(value).not.toMatch(/NaN|undefined|null|—/); }
    });
    for (const s of core.sets) for (const row of s.rows.slice(0, 20)) {
      expect(shortOf(s, row)).not.toMatch(/NaN|undefined|null/);
      expect(recordLines(s, row).length).toBeLessThanOrEqual(6);
    }
  });
});

describe("what a half-typed line points at", () => {
  const someone = results(core)[0].driverId;
  it("finds names from their first letters, first or last", () => {
    const [first, last] = [core.nodes[someone].n.split(" ")[0], core.nodes[someone].n.split(" ").at(-1)!];
    expect(sense(core, last)!.nodes).toContain(someone);
    expect(sense(core, last.slice(0, 4).toLowerCase())!.nodes).toContain(someone);
    expect(sense(core, first)!.nodes).toContain(someone);
    expect(findNode(core, `driver:${core.nodes[someone].id}`)).toBe(someone);
  });
  it("shows the records of a question, and nothing for what it cannot read", () => {
    const s = sense(core, "most wins")!;
    expect(s.refs.length).toBeGreaterThan(0);
    expect(s.best).toBeGreaterThanOrEqual(0);
    expect(sense(core, "x")).toBeNull();
    expect(sense(core, "qqzzxx")).toBeNull();
    // The same meaning is the same light, so that it does not flicker while typing.
    expect(sense(core, "most wins")!.key).toBe(s.key);
  });
});
