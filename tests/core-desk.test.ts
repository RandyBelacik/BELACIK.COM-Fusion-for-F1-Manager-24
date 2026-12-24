/** What the Core does with its records: commands, the board, files, notes, the guided show, and the career built from a file in the browser. */
import { existsSync, readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { dataSources } from "@/db/schema";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { extractF1m24 } from "@/ingestion/adapters/f1m24/adapter";
import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { importDataset } from "@/ingestion/import-service";
import { inflateWeb } from "@/ingestion/platform/inflate-web";
import { openSqliteNode } from "@/ingestion/platform/sqlite-node";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";
import { about } from "@/lib/core/about";
import { ask } from "@/lib/core/ask";
import { askPin, boardText, MAX_PINS, nodePin, parsePins, recordPin, resolve, ties } from "@/lib/core/board";
import { command, commandWords, yearWindow, years } from "@/lib/core/commands";
import { championshipOn, first, results, standings } from "@/lib/core/facts";
import { graphOfDataset } from "@/lib/core/from-dataset";
import { CIRCUITS, landDots } from "@/lib/core/geo";
import { layoutCore } from "@/lib/core/layout";
import { createCore, findNode, nodeKey, ofKind, recordDay, type Core } from "@/lib/core/model";
import { profile } from "@/lib/core/profile";
import { signals } from "@/lib/core/signals";
import { story } from "@/lib/core/story";
import type { CoreGraph } from "@/lib/core/types";
import { buildSyntheticDb, wrapAsGvas } from "./helpers/synthetic-save";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));
const { careerGraph } = await import("@/services/core");

const saneText = (x: unknown) => expect(JSON.stringify(x)).not.toMatch(/NaN|undefined|Infinity/);
/** The career as the server gives it after the import. */
async function stored(ds: CanonicalDatasetInput): Promise<CoreGraph> {
  const db = await getDb();
  current = await createWorkspace(db);
  expect((await importDataset(db, current.id, ds, "file")).status).toBe("succeeded");
  const [{ id }] = await db.select().from(dataSources).where(eq(dataSources.workspaceId, current.id));
  return (await careerGraph(id))!;
}
/** Names instead of numbers: the browser counts its own ids. */
const contents = (g: CoreGraph) => ({
  nodes: g.nodes.map((n) => `${n.k} ${n.n}`).sort(),
  sets: Object.fromEntries(g.sets.map((s) => [s.id, s.rows.map((r) => JSON.stringify(r.map((v, i) => (i < s.links.length ? (g.nodes[v as number]?.n ?? null) : v)))).sort()])),
});

let core: Core;
let marrow: number;
beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  await runMigrations(await getDb());
  core = createCore(graphOfDataset(buildDevFixture()));
  marrow = core.nodes.findIndex((n) => n.n === "Elias Marrow");
});
afterAll(() => closeDb());

describe("career built in the browser", () => {
  it("holds the same things and records as the stored one", async () => {
    expect(contents(core)).toEqual(contents(await stored(buildDevFixture())));
  });

  it("is made from a save while it is read: every table is named once, and none is claimed before it was found", async () => {
    const found = new Map<string, number>();
    const read: string[] = [];
    const file = wrapAsGvas(await buildSyntheticDb({ withSprint: true }));
    const ds = await extractF1m24(file, "Career1.sav", { careerName: "Mine" }, { openSqlite: openSqliteNode, inflate: inflateWeb }, undefined, {
      found: (tables) => tables.forEach(([name, rows]) => found.set(name, rows)),
      read: (name) => {
        expect(found.has(name)).toBe(true);
        read.push(name);
      },
    });
    expect(read).toHaveLength(found.size);
    expect(new Set(read).size).toBe(found.size);
    expect(contents(graphOfDataset(ds))).toEqual(contents(await stored(ds)));
  });

  const sample = process.env.F1M24_SAMPLE_SAV;
  it.skipIf(!sample || !existsSync(sample!))("does so for a real save", async () => {
    const ds = await extractF1m24(readFileSync(sample!), "sample.sav", {}, { openSqlite: openSqliteNode, inflate: inflateWeb });
    const [mine, theirs] = [contents(graphOfDataset(ds)), contents(await stored(ds))];
    // Counts and equality only: a failure must not print the save.
    for (const id of Object.keys(theirs.sets)) expect([id, mine.sets[id]?.length, mine.sets[id]?.every((r, i) => r === theirs.sets[id][i])]).toEqual([id, theirs.sets[id].length, true]);
    expect(mine.nodes.length).toBe(theirs.nodes.length);
  }, 120_000);
});

describe("commands", () => {
  it("reads what it offers, and leaves questions and names to the console", () => {
    expect(command(core, "globe")).toEqual({ do: "form", form: "globe" });
    expect(command(core, "Hide money")).toEqual({ do: "family", family: "money", on: false });
    expect(command(core, "colour by constructor")).toEqual({ do: "colour", by: "team" });
    const [y] = years(core);
    expect(command(core, `only ${y}`)).toEqual({ do: "year", year: y });
    expect(command(core, "only 1950")).toBeNull();
    for (const line of ["most wins", "Elias Marrow", "wins 2025", "show me the money", ""]) expect(command(core, line)).toBeNull();
    for (const start of ["gl", "hi", "on", "co", "pi", "vi"]) for (const w of commandWords(core, start)) expect(command(core, w), w).not.toBeNull();
    // No command hides a question that the console could answer.
    for (const w of ["show", "table", "video", "pins", "clear"]) expect(ask(core, w).kind, w).toBe("miss");
  });

  it("cuts one year out of the career without touching the next", () => {
    const [lo, hi] = core.span;
    for (const y of years(core)) {
      const [a, z] = yearWindow(core, y);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(z).toBeLessThanOrEqual(1);
      for (const s of core.sets) for (const r of s.rows) {
        const d = recordDay(core, s, r);
        if (d == null) continue;
        const at = (d - lo) / (hi - lo);
        expect(at >= a - 1e-9 && at <= z + 1e-9).toBe(new Date(d * 86_400_000).getUTCFullYear() === y);
      }
    }
  });
});

describe("board", () => {
  it("finds pinned things, questions and records again, and drops what the career no longer has", () => {
    const si = core.sets.findIndex((s) => s.id === "results");
    const pins = [nodePin(core, marrow), askPin("most wins: 2025"), recordPin(core, [si, 3]), "node:driver:999999"].map((key) => ({ key }));
    // Another reading of the same career: the pins are kept by content, not by place.
    const again = createCore(graphOfDataset(buildDevFixture()));
    expect(resolve(again, pins).map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== "pin")))).toEqual([{ is: "node", i: marrow }, { is: "ask", line: "most wins: 2025" }, { is: "record", ref: [si, 3] }, { is: "gone" }]);
  });

  it("says what links two things: their common records, else a chain", () => {
    const team = core.sets.find((s) => s.id === "results")!.rows.find((r) => r[0] === marrow || r.includes(marrow));
    expect(team).toBeDefined();
    const other = ofKind(core, "driver").find((d) => d !== marrow)!;
    const [t] = ties(core, [marrow, other, marrow]);
    expect([t.a, t.b]).toEqual([marrow, other]);
    if (t.shared.length) for (const [s, r] of t.shared) expect(core.sets[s].rows[r]).toEqual(expect.arrayContaining([marrow, other]));
    else expect([t.way!.at(0), t.way!.at(-1)]).toEqual([marrow, other]);
  });

  it("takes nothing strange from the storage of the browser", () => {
    expect(parsePins("x", [])).toEqual([]);
    expect(parsePins([null, 5, { key: 1 }, { key: "script:x" }, { key: "ask:a", note: 3 }, { key: "ask:a" }], [])).toEqual([{ key: "ask:a" }]);
    expect(parsePins(Array.from({ length: 100 }, (_, i) => ({ key: `ask:${i}` })), [])).toHaveLength(MAX_PINS);
    expect(boardText(core, resolve(core, [{ key: nodePin(core, marrow), note: "watch" }]))).toMatch(/Fictional demo career[\s\S]*Elias Marrow[\s\S]*watch/);
  });
});

describe("files, notes and the show", () => {
  it("say something sane about every single thing", () => {
    core.nodes.forEach((n, i) => {
      const notes = about(core, i);
      saneText([notes, profile(core, i)]);
      expect(new Set(notes.map((x) => x.id)).size, nodeKey(n)).toBe(notes.length);
      for (const x of notes) {
        for (const [s, r] of x.refs) expect(core.sets[s].rows[r], x.id).toBeDefined();
        for (const j of x.nodes) expect(core.nodes[j], x.id).toBeDefined();
        expect(x.rule.length, x.id).toBeGreaterThan(10);
      }
    });
  });

  it("agree with the standings of the pages", () => {
    const last = results(core).at(-1)!;
    const now = championshipOn(core, last.day)!;
    expect(now.drivers).toEqual(standings(core, last.seasonId));
    expect(championshipOn(core, results(core)[0].day - 1)).toBeNull();
    const wins = results(core).filter((r) => r.driverId === marrow && r.session === "race" && r.finishPosition === 1).length;
    const note = about(core, marrow).find((n) => n.id === "rank-wins");
    if (note) expect(note.value).toContain(String(wins));
    expect(ask(core, "Elias Marrow wins").value ?? String(wins)).toContain(String(wins));
  });

  it("the show runs through scenes that point at the career", () => {
    const scenes = story(core);
    expect(scenes.length).toBeGreaterThan(4);
    saneText(scenes);
    for (const s of scenes) {
      for (const [set, r] of s.refs) expect(core.sets[set].rows[r]).toBeDefined();
      if (s.span) expect(s.span[0]).toBeLessThan(s.span[1]);
    }
  });

  it("never gives a best that several share to one alone", () => {
    const main = results(core).filter((r) => r.session === "race");
    const top = Math.max(...main.map((r) => r.overtakes ?? 0));
    const level = main.filter((r) => r.overtakes === top);
    const s = signals(core).find((x) => x.id === "passes")!;
    expect(s.refs).toHaveLength(level.length);
    if (level.length > 1) expect(s.text).toContain(`${level.length - 1} more`);
    expect(first([3, 3, 1], (x) => x)).toEqual({ top: 3, same: [3, 3], more: "; 1 more is level" });
    expect(first([], (x) => x)).toEqual({ top: undefined, same: [], more: "" });
  });

  it("says that a season is still running where a whole year's salary meets the points so far", () => {
    const s = signals(core).find((x) => x.id === "cost")!;
    expect(s.title).toMatch(/so far$/);
    expect(s.text).toMatch(/points of \d+ of \d+ races/);
  });

  it("keeps a race without the counted thing in the course of time", () => {
    const raced = new Set(results(core).filter((r) => r.session === "race").map((r) => r.raceId)).size;
    const line = ask(core, "retirements by race");
    expect(line.course).toHaveLength(raced);
    expect(line.course!.some((p) => p.n === 0)).toBe(true);
    expect(ask(core, "results status=dnf count by race").course).toHaveLength(raced);
  });

  it("draws a course only over races or seasons, and not a flat one", () => {
    const line = ask(core, "points by race for Elias Marrow");
    if (line.course) expect(new Set(line.course.map((p) => p.n)).size).toBeGreaterThan(1);
    expect(ask(core, "spending by team").course).toBeUndefined();
  });
});

describe("globe and wall", () => {
  it("knows a place for circuits only from the list, in degrees", () => {
    for (const [name, c] of Object.entries(CIRCUITS)) expect(Math.abs(c.at[0]) <= 180 && Math.abs(c.at[1]) <= 90, name).toBe(true);
    const dots = landDots();
    expect(dots.length).toBeGreaterThan(5000);
    expect(dots.every(([lon, lat]) => Math.abs(lon) <= 180.01 && Math.abs(lat) < 84)).toBe(true);
    // Somewhere in the Sahara there is land, in the middle of the South Atlantic there is none.
    const near = (x: number, y: number) => dots.some(([a, b]) => Math.hypot(a - x, b - y) < 1.5);
    expect([near(10, 22), near(-20, -30)]).toEqual([true, false]);
  });

  it("gives every driver and constructor of the wall one row, and time runs from left to right", () => {
    const l = layoutCore(core);
    expect(new Set(l.wall.rows.map((r) => r.y)).size).toBe(l.wall.rows.length);
    expect(l.wall.years.map((y) => y.x)).toEqual([...l.wall.years.map((y) => y.x)].sort((a, b) => a - b));
    expect(findNode(core, nodeKey(core.nodes[l.wall.rows[0].node]))).toBe(l.wall.rows[0].node);
  });
});
