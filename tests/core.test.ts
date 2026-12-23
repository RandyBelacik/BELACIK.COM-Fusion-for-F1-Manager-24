/** The Core: the graph of one career, its shapes, the console and the findings, checked against the analytics of the pages. */
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { dataSources, financeTransactions, pitStops, raceResults } from "@/db/schema";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { importDataset } from "@/ingestion/import-service";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";
import { driverStandings } from "@/lib/analytics";
import { ask, complete, EXAMPLES, MEASURES } from "@/lib/core/ask";
import { command } from "@/lib/core/commands";
import { careerLoops, loopSize, raceLoops, seasonLoops, SMALLEST } from "@/lib/core/field";
import { FORMATIONS, layoutCore } from "@/lib/core/layout";
import { col, connection, createCore, day, findNode, neighbours, nodeKey, withArchive, type Core } from "@/lib/core/model";
import { readScreen } from "@/lib/core/screens";
import { signals } from "@/lib/core/signals";
import type { Archive, CoreGraph } from "@/lib/core/types";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));
const { careerArchive, careerGraph } = await import("@/services/core");

let a: Workspace;
let b: Workspace;
let source: number;
let graph: CoreGraph;
let archive: Archive;
let core: Core;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  const db = await getDb();
  await runMigrations(db);
  a = await createWorkspace(db);
  b = await createWorkspace(db);
  expect((await importDataset(db, a.id, buildDevFixture(), "fixture")).status).toBe("succeeded");
  [{ id: source }] = await db.select().from(dataSources).where(eq(dataSources.workspaceId, a.id));
  current = a;
  graph = (await careerGraph(source))!;
  archive = (await careerArchive(source))!;
  core = createCore(withArchive(graph, archive));
});
afterAll(() => closeDb());

describe("graph of a career", () => {
  it("is given only to the workspace that owns the career", async () => {
    for (const w of [b, undefined]) {
      current = w;
      expect(await careerGraph(source)).toBeNull();
      expect(await careerArchive(source)).toBeNull();
    }
    current = a;
  });

  it("holds every stored row once", async () => {
    const db = await getDb();
    const rows = (id: string) => core.set(id)!.rows.length;
    expect(rows("results")).toBe((await db.select().from(raceResults)).length);
    expect(rows("stops")).toBe((await db.select().from(pitStops)).length);
    expect(rows("money")).toBe((await db.select().from(financeTransactions)).length);
    expect(core.total).toBe(core.sets.reduce((n, s) => n + s.rows.length, 0));
  });

  it("links only to things that exist, with the kind each column names", () => {
    for (const s of core.sets)
      for (const r of s.rows) {
        expect(r).toHaveLength(s.links.length + s.fields.length);
        s.links.forEach((k, i) => { if ((r[i] as number) >= 0) expect(core.nodes[r[i] as number].k).toBe(k); });
      }
    const keys = core.nodes.map(nodeKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("finds the ties of a thing, the way between two things, and nothing for a wrong key", () => {
    const d = core.nodes.findIndex((n) => n.n === "Elias Marrow");
    expect(findNode(core, nodeKey(core.nodes[d]))).toBe(d);
    for (const bad of [null, "", "driver:0", "x", "team:abc"]) expect(findNode(core, bad)).toBe(-1);
    const near = neighbours(core, d);
    expect(near.some((x) => core.nodes[x.node].k === "team")).toBe(true);
    const far = core.nodes.findIndex((n) => n.k === "staff");
    const way = connection(core, d, far)!;
    expect(way[0].node).toBe(d);
    expect(way.at(-1)!.node).toBe(far);
  });
});

describe("shapes", () => {
  it("place every record and thread at a finite point, always the same one", () => {
    const x = layoutCore(core);
    const y = layoutCore(core);
    expect(x.count).toBe(core.nodes.length + core.total);
    for (const f of FORMATIONS) {
      expect(x.positions[f.id].every(Number.isFinite)).toBe(true);
      expect(x.threads.positions[f.id].every(Number.isFinite)).toBe(true);
      expect(x.positions[f.id]).toEqual(y.positions[f.id]);
      expect(x.threads.positions[f.id]).toHaveLength(x.threads.count * 3);
    }
    expect(Math.min(...x.threads.heat)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...x.threads.heat)).toBeLessThanOrEqual(1);
  });

  it("means what it says: in the vortex a better place stands lower", () => {
    const l = layoutCore(core);
    const si = core.sets.findIndex((s) => s.id === "results");
    const s = core.sets[si];
    const height = (place: number) => l.positions.vortex[(l.first[si] + s.rows.findIndex((r) => r[col(s, "position")] === place)) * 3 + 1];
    expect(height(1)).toBeLessThan(height(5));
    expect(height(5)).toBeLessThan(height(15));
  });

  it("survives a career that holds almost nothing", () => {
    const empty = createCore({ career: graph.career, nodes: [], sets: [] });
    expect(layoutCore(empty).count).toBe(0);
    expect(signals(empty)).toEqual([]);
    expect(ask(empty, "most wins").kind).toBe("miss");
  });
});

describe("console", () => {
  const rows = (line: string) => ask(core, line).rows;

  it("counts like the standings of the pages", async () => {
    const db = await getDb();
    const results = await db.select().from(raceResults);
    const standings = driverStandings(results.map((r) => ({ ...r, seasonId: 1, round: r.raceId })));
    const byId = new Map<string | number, (typeof standings)[number]>(standings.map((s) => [s.key, s]));
    const wins = rows("most wins");
    const points = rows("points by driver");
    expect(wins.length).toBeGreaterThan(2);
    for (const r of wins) expect(Number(r.value)).toBe(byId.get(core.nodes[r.node!].id)!.wins);
    for (const r of points) expect(Number(r.value.replace(/,/g, ""))).toBe(byId.get(core.nodes[r.node!].id)!.points);
  });

  it("sums what was spent, not what came in", async () => {
    const db = await getDb();
    const spent = new Map<number, number>();
    for (const t of await db.select().from(financeTransactions)) if (t.amount < 0) spent.set(t.teamId!, (spent.get(t.teamId!) ?? 0) - t.amount);
    const top = [...spent].sort((x, y) => y[1] - x[1])[0][0];
    expect(core.nodes[rows("spending by team")[0].node!].id).toBe(top);
  });

  it("reads names, pairs, chains and exact queries", () => {
    expect(ask(core, "marrow")).toMatchObject({ kind: "node" });
    expect(ask(core, "Elias Marrow vs Teo Valcourt").sides).toEqual(["Elias Marrow", "Teo Valcourt"]);
    expect(ask(core, "marrow > vantor gp").kind).toBe("path");
    const q = ask(core, "results session=race grid>10 position<=3");
    const s = core.set("results")!;
    const expected = s.rows.filter((r) => r[col(s, "session")] === "race" && (r[col(s, "grid")] as number) > 10 && r[col(s, "position")] != null && (r[col(s, "position")] as number) <= 3).length;
    expect(q.refs).toHaveLength(expected);
    expect(q.read).toContain("10");
  });

  it("never takes a missing value for zero", () => {
    const q = ask(core, "results position<100");
    const s = core.set("results")!;
    expect(q.refs).toHaveLength(s.rows.filter((r) => r[col(s, "position")] != null).length);
  });

  it("says so when it cannot read a line, and throws at nothing", () => {
    expect(ask(core, "zzz qqq").kind).toBe("miss");
    for (const line of ["", " ", ">", "a >", "vs", "results", "results grid>", "results foo=1", "(((", "%%%", "' or 1=1 --", "<script>", "points by", "x".repeat(5000), "constructor", "__proto__", "toString"]) expect(() => ask(core, line)).not.toThrow();
  });

  it("answers its own examples, and completes only to lines it can read", () => {
    for (const line of [...EXAMPLES, ...MEASURES.map((m) => m.words[0])]) expect({ line, kind: ask(core, line).kind }).not.toEqual({ line, kind: "miss" });
    for (const line of complete(core, "elias")) expect(ask(core, line).kind).not.toBe("miss");
  });
});

describe("rules of the console", () => {
  const refused = (line: string) => ask(core, line).kind === "miss";
  const rows = (line: string) => ask(core, line).rows;
  const byName = (line: string) => Object.fromEntries(rows(line).map((r) => [r.label, r.value]));

  it("answers a line whole or refuses it, and says which part stands in the way", () => {
    for (const [line, part] of [["marrow blue", "blue"], ["marrow wins in 1950", "1950"], ["most wins with a hat", "hat"]]) {
      expect(ask(core, line)).toMatchObject({ kind: "miss", rows: expect.anything() });
      expect(ask(core, line).title).toContain(part);
    }
    // A measure that does not know the thing it is asked by.
    for (const line of ["contracts by race", "transactions marrow", "spending at monza", "oldest driver 2024 at monza"]) expect({ line, refused: refused(line) }).toEqual({ line, refused: true });
    // Every line offered beside a refusal can be read.
    for (const q of ask(core, "marrow wins xyzzy").hints) expect({ q, refused: refused(q) }).toEqual({ q, refused: false });
  });

  it("narrows by season, circuit and constructor instead of ignoring them", () => {
    const s = core.set("results")!;
    const won = (test: (race: number, team: number) => boolean) => s.rows.filter((r) => r[col(s, "session")] === "race" && r[col(s, "position")] === 1 && test(r[2] as number, r[1] as number)).length;
    const season = findNode(core, core.nodes.map((n) => (n.k === "season" && n.a?.[0] === "2024" ? nodeKey(n) : "")).find(Boolean)!);
    const total = (line: string) => ask(core, line).refs.length;
    expect(total("wins 2024")).toBe(won((race) => core.nodes[race].up!.includes(season)));
    const spa = core.nodes.findIndex((n) => n.k === "circuit" && n.n.includes("Spa"));
    expect(total("spa wins")).toBe(won((race) => core.nodes[race].up!.includes(spa)));
    const halcyon = core.nodes.findIndex((n) => n.n === "Halcyon Racing");
    expect(total("wins halcyon")).toBe(won((_, team) => team === halcyon));
  });

  it("tells zero from missing: a count of nothing needs records it could have counted", () => {
    const none = byName("fewest wins");
    expect(Object.values(none)[0]).toBe("0");
    const s = core.set("results")!;
    const started = new Set(s.rows.filter((r) => r[col(s, "session")] === "race").map((r) => core.nodes[r[0] as number].n));
    for (const r of rows("fewest wins")) expect(started).toContain(r.label);
    const never = core.nodes.find((n, i) => n.k === "driver" && !s.rows.some((r) => r[0] === i));
    if (never) expect(ask(core, `${never.n} wins`).title).not.toMatch(/: 0/);
  });

  it("names whose the figure is, and says when several are level", () => {
    const q = ask(core, "most wins 2024");
    const top = q.rows.filter((r) => r.value === q.rows[0].value).length;
    expect(q.lead).toBe(top > 1 ? `${top} level` : q.rows[0].label);
    expect(ask(core, "marrow points").lead).toBeUndefined();
    // Everything that was ranked is lit, also what the list leaves out.
    const all = ask(core, "points by driver");
    expect(all.nodes.length).toBe(all.rows.length + all.more);
  });

  it("gives an average when an average is asked for", () => {
    const ages = ask(core, "average age");
    const oldest = ask(core, "oldest driver");
    expect(ages.title).toContain("Average");
    expect(Number(ages.value)).toBeLessThan(Number(oldest.value));
  });

  it("reads exact queries as written: not equal, order, names of several words", () => {
    const s = core.set("money")!;
    const halcyon = core.nodes.findIndex((n) => n.n === "Halcyon Racing");
    const without = ask(core, "money team!=halcyon racing");
    expect(without.refs).toHaveLength(s.rows.filter((r) => r[s.links.indexOf("team")] !== halcyon).length);
    const amounts = (line: string) => ask(core, line).refs.map(([, i]) => s.rows[i][col(s, "amount")] as number);
    expect(amounts("money sort amount asc")).toEqual(s.rows.map((r) => r[col(s, "amount")] as number).sort((x, y) => x - y));
    expect(amounts("money sort amount desc")[0]).toBe(Math.max(...amounts("money")));
    expect(refused("money team<halcyon")).toBe(true);
    expect(refused("money race=monza")).toBe(true);
  });

  it("compares two drivers inside a season, and draws the longer bar for the better side", () => {
    const whole = ask(core, "marrow vs valcourt");
    const part = ask(core, "marrow vs valcourt 2024");
    expect(part.read).toContain("2024");
    expect(part.rows[0].value).not.toBe(whole.rows[0].value);
    const s = whole.rows.find((r) => r.label === "Average finish")!;
    const [x, y] = s.value.split(" : ").map(Number);
    expect(s.share! > 0.5).toBe(x < y);
  });

  it("does not drop the words that change a question", () => {
    // "Since Monaco" is not "at Monaco", and two seasons cannot stand against each other.
    for (const line of ["points since monaco", "points 2024 vs 2025", "best results 2024 of everything", "fastest pit stop this weekend"]) expect({ line, refused: refused(line) }).toEqual({ line, refused: true });
    const s = core.set("results")!;
    const marrow = core.nodes.findIndex((n) => n.n === "Elias Marrow");
    const own = s.rows.filter((r) => r[0] === marrow);
    const total = own.reduce((a, r) => a + (r[col(s, "points")] as number), 0);
    expect(ask(core, "marrow points by season").value).toBe(String(total));
    expect(Math.abs(Number(ask(core, "average points per race marrow").value) - total / new Set(own.map((r) => r[2])).size)).toBeLessThan(0.051);
    expect(ask(core, "marrow best result").value).toBe(String(Math.min(...own.filter((r) => r[col(s, "session")] === "race" && r[col(s, "position")] != null).map((r) => r[col(s, "position")] as number))));
    expect(ask(core, "total pit stops").value).toBe(String(core.set("stops")!.rows.length));
    expect(ask(core, "sprint results 2025").refs).toHaveLength(s.rows.filter((r) => r[col(s, "session")] === "sprint" && core.nodes[r[2] as number].t!.startsWith("2025")).length);
  });

  it("takes the weather of the session it is asked about", () => {
    const rainy = (fact: string) => new Set(core.nodes.flatMap((n, i) => (n.k === "race" && n.facts!.some(([l, v]) => l === fact && v === true) ? [i] : [])));
    const races = (line: string, set: string) => ask(core, line).refs.map(([, i]) => core.set(set)!.rows[i][core.set(set)!.links.indexOf("race")] as number);
    for (const r of races("poles in the rain", "qualifying")) expect(rainy("Rain in qualifying")).toContain(r);
    for (const r of races("wins in the rain", "results")) expect(rainy("Rain in the race")).toContain(r);
  });

  it("lists the things of one kind that belong to another", () => {
    expect(ask(core, "marrow team").rows.map((r) => r.label)).toEqual(["Halcyon Racing"]);
    const drivers = ask(core, "drivers 2024");
    expect(drivers.rows.length + drivers.more).toBeGreaterThan(15);
    expect(ask(core, "how many races 2024").nodes).toHaveLength(core.nodes.filter((n) => n.k === "race" && n.t!.startsWith("2024")).length);
  });

  it("keeps the time before the career apart: found by name, never counted into it", () => {
    const y = ask(core, "2022");
    expect(core.nodes[y.nodes[0]].k).toBe("past");
    expect(ask(core, "finals 2022").refs).toHaveLength(30);
    expect(ask(core, "pastresults 2022 position=1").refs).toHaveLength(12);
    const refusal = ask(core, "wins 2022");
    expect(refusal.kind).toBe("miss");
    for (const h of refusal.hints) expect(ask(core, h).refs.length, h).toBeGreaterThan(0);
    const marrow = core.nodes.findIndex((n) => n.n === "Elias Marrow");
    expect(core.touching[marrow].some(([si]) => core.sets[si].family === "before")).toBe(true);
    expect(neighbours(core, marrow).some((x) => ["past", "former"].includes(core.nodes[x.node].k))).toBe(false);
    // The years of the career are those with a season of its own.
    expect(core.span[0]).toBeGreaterThan(day("2023-12-31"));
    const [on, off] = ["show history", "hide history"].map((x) => command(core, x));
    expect([on, off]).toEqual([{ do: "family", family: "before", on: true }, { do: "family", family: "before", on: false }]);
  });

  it("offers further lines that can all be read", () => {
    const q = ask(core, "most wins");
    expect(q.hints.length).toBeGreaterThan(0);
    for (const h of q.hints) expect(ask(core, h).kind).toBe("rank");
  });
});

describe("ring in the head of a page", () => {
  const r = (raceId: number, driverId: number, finishPosition: number | null, more = {}) => ({ raceId, seasonId: raceId < 10 ? 1 : 2, round: raceId % 10, session: "race", driverId, teamId: 1, finishPosition, gridPosition: finishPosition, status: finishPosition ? "finished" : "dnf", ...more });
  const years = new Map([[1, 2024], [2, 2025]]);

  it("gives every race of the career its place, so a race not driven stays a gap", () => {
    const facts = [r(1, 7, 1), r(1, 8, 2), r(2, 8, 1), r(11, 7, null), r(11, 8, 1), r(11, 7, 1, { session: "sprint" })];
    const loops = careerLoops(facts, (x) => x.driverId === 7, years, 2, () => "#ff0000");
    expect(loops.map((l) => l.at)).toEqual([0.5 / 3, 2.5 / 3]);
    expect(loops.map((l) => [l.size, l.out, l.strong])).toEqual([[1, false, false], [SMALLEST, true, true]]);
    expect(loops[1].title).toBe("2025 R1: retired");
  });

  it("draws a better finish larger, and the grid of a race in order", () => {
    const sizes = Array.from({ length: 20 }, (_, i) => loopSize(i + 1, 20));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(sizes.at(-1)).toBeGreaterThan(SMALLEST);
    const loops = raceLoops([{ key: 1, name: "A", color: null, grid: 2, place: 1 }, { key: 2, name: "B", color: null, grid: 1, place: null }, { key: 3, name: "C", color: null, grid: null, place: 2 }]);
    expect(loops.map((l) => l.key)).toEqual(["2", "1", "3"]);
    expect(loops[2].title).toBe("C: no grid place, P2");
  });

  it("shows the podium of each round at the place of the round in the calendar", () => {
    const loops = seasonLoops([r(1, 7, 1), r(1, 8, 2), r(1, 9, 4), r(3, 8, 3)], [1, 2, 3, 4], (d) => `D${d}`, () => null);
    expect(loops.map((l) => [l.at, l.title])).toEqual([[0.125, "R1: D7, P1"], [0.125, "R1: D8, P2"], [0.625, "R3: D8, P3"]]);
  });
});

describe("findings", () => {
  it("rest on records, and the line beside each can be read", () => {
    const list = signals(core);
    expect(list.length).toBeGreaterThan(5);
    for (const s of list) {
      expect(s.refs.length + s.nodes.length, s.id).toBeGreaterThan(0);
      for (const [set, row] of s.refs) expect(core.sets[set].rows[row], s.id).toBeDefined();
      if (s.line) expect(readScreen(core, s.line) ? "window" : ask(core, s.line).kind, s.id).not.toBe("miss");
      expect(`${s.text} ${s.value}`).not.toMatch(/NaN|undefined|null/);
    }
  });
});

describe("demo career of the landing page", () => {
  it("is the fictional one and still has the shape the Core reads", () => {
    const demo = JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph;
    expect(demo.career.demo).toBe(true);
    expect(demo.career.name).toContain("fictional");
    expect(demo.sets.map((s) => [s.id, s.links, s.fields])).toEqual(graph.sets.map((s) => [s.id, s.links, s.fields]));
    expect(demo.nodes.map((n) => n.n)).toEqual(graph.nodes.map((n) => n.n));
  });
});
