/** The Core as a workplace: windows and what they show, the terminal, the shapes with chosen axes, selections and the way there from every page. */
import { secret, secretList, SECRET_IDS, SECRET_WORDS } from "@/lib/core/secrets";
import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { extractF1m24 } from "@/ingestion/adapters/f1m24/adapter";
import { importDataset } from "@/ingestion/import-service";
import { inflateWeb } from "@/ingestion/platform/inflate-web";
import { openSqliteNode } from "@/ingestion/platform/sqlite-node";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";
import { command, STYLES } from "@/lib/core/commands";
import { results, standings } from "@/lib/core/facts";
import { graphOfDataset } from "@/lib/core/from-dataset";
import { layoutCore, placeSpace } from "@/lib/core/layout";
import { col, createCore, nodeKey, ofKind, type Core } from "@/lib/core/model";
import { comparable, facets, keepPick, pickTitle, toggled } from "@/lib/core/pick";
import { meant } from "@/lib/core/meant";
import { sense } from "@/lib/core/sense";
import { coreHref, placeOf } from "@/lib/core/place";
import { available, changed, DESKS, parseSpec, readScreen, sayScreen, SCREENS, sameScreen, screenFor, screenOf } from "@/lib/core/screens";
import type { Block } from "@/lib/core/screens/types";
import { formOf, screenText } from "@/lib/core/screens/text";
import { AXES, PLAIN_AXES, readAxes, SPACE_HALF, spaceSample } from "@/lib/core/shapes";
import { hints, inked, man, onward, shell, steps, work } from "@/lib/core/shell";
import { arrange, closeAll, closeWindow, cycle, edge, fill, front, keep, lowerAll, MAX_WINDOWS, NO_WINDOWS, openWindow, parseKept, parseWindows, place, places, raiseAll, recall, reopen, shown, stretch, WAYS, type Windows } from "@/lib/core/windows";
import { ALL_GROUPS } from "@/components/layout/nav";
import { buildSyntheticDb, wrapAsGvas } from "./helpers/synthetic-save";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));
const { careerGraph } = await import("@/services/core");

let core: Core;
beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  const db = await getDb();
  await runMigrations(db);
  current = await createWorkspace(db);
  expect((await importDataset(db, current.id, buildDevFixture(), "fixture")).status).toBe("succeeded");
  const [{ id }] = await db.query.dataSources.findMany({ columns: { id: true } });
  core = createCore((await careerGraph(id))!);
});
afterAll(() => closeDb());

const sane = (x: unknown) => expect(JSON.stringify(x)).not.toMatch(/NaN|undefined|Infinity/);
/** Every screen a career has, in every tab and at three moments: nothing broken, and the line that names it opens it again. */
function checkScreens(c: Core) {
  const days = results(c).map((r) => r.day);
  for (const def of available(c)) {
    const line = def.id === "scatter" ? "scatter salary vs points" : def.id === "answer" ? "chart wins by driver" : def.id === "records" ? "records results" : def.words[0];
    const spec = readScreen(c, line)!;
    expect(spec, line).toBeTruthy();
    const again = readScreen(c, sayScreen(c, spec))!;
    expect(again && sameScreen(again, spec), `${line} said as ${sayScreen(c, spec)}`).toBe(true);
    for (const until of [Infinity, days[Math.floor(days.length / 2)] ?? 0, 0]) {
      const s = screenOf(c, spec, until);
      if (until === Infinity) expect(s, line).toBeTruthy();
      if (!s) continue;
      sane({ ...s, refs: undefined });
      expect(s.title).toBeTruthy();
      expect(new Set(s.views.map((v) => v.id)).size).toBe(s.views.length);
      for (const v of s.views) {
        expect(def.views.map(([id]) => id), `${line}: ${v.id}`).toContain(v.id);
        expect(screenText(c, s, v.id, 5)).not.toMatch(/NaN|undefined|\[object/);
      }
      for (const n of s.nodes ?? []) expect(c.nodes[n]).toBeTruthy();
      for (const [si, ri] of s.refs ?? []) expect(c.sets[si].rows[ri]).toBeTruthy();
    }
  }
}

describe("windows of the Core", () => {
  it("build from the career, name themselves and stay whole at any moment", () => {
    expect(available(core).length).toBeGreaterThan(15);
    checkScreens(core);
  });

  it("count like the standings", () => {
    const year = results(core).at(-1)!.seasonId;
    const s = screenOf(core, { id: "standings" })!;
    const rows = (s.views[0].blocks[0] as Extract<Block, { is: "table" }>).rows;
    const own = standings(core, year);
    expect(rows).toHaveLength(own.length);
    expect(rows[0].node).toBe(own[0].key);
    expect(rows[0].v).toContain(own[0].points);
  });

  it("read names, years, choices and tabs in any order, and refuse what they do not know", () => {
    const [d, t] = [core.nodes[ofKind(core, "driver")[0]], core.nodes[ofKind(core, "team")[0]]];
    expect(readScreen(core, `driver ${d.n}`)).toMatchObject({ id: "driver", keys: [nodeKey(d)] });
    expect(readScreen(core, `driver @${nodeKey(d)}`)).toMatchObject({ id: "driver", keys: [nodeKey(d)] });
    expect(readScreen(core, `constructor ${t.n}`)).toMatchObject({ id: "team", keys: [nodeKey(t)] });
    expect(readScreen(core, "standings places")).toMatchObject({ id: "standings", view: "places" });
    expect(readScreen(core, "standings constructors")).toMatchObject({ opt: { of: "teams" } });
    for (const bad of ["standings banana", "driver nobody", "constructor constructor2", "prototype", "", "__proto__"]) expect(readScreen(core, bad), bad).toBeNull();
    for (const w of ["constructor", "toString", "valueOf"]) expect(() => screenOf(core, { id: "standings", opt: { of: w, stat: w } })).not.toThrow();
  });

  it("take two years as one season against another, in either order and in everyday words", () => {
    const [a, b] = [...new Set(results(core).map((r) => core.nodes[r.seasonId].a![0]))].sort();
    if (!b) return;
    for (const line of [`compare seasons ${a} ${b}`, `${a} vs ${b}`, `compare ${a} and ${b}`, `seasons ${a} ${b}`, `${a} against ${b}`]) expect(readScreen(core, line), line).toMatchObject({ id: "seasons", year: a, opt: { and: b } });
    expect(readScreen(core, `${b} vs ${a}`)).toMatchObject({ year: b, opt: { and: a } });
    expect(readScreen(core, `${a} vs ${a}`)?.id).not.toBe("seasons");
    expect(readScreen(core, `compare 1901 and ${a}`)?.id).not.toBe("seasons");
    const s = screenOf(core, readScreen(core, `compare seasons ${a} ${b}`)!)!;
    // Both sides are lit, and no race is on both.
    expect(s.nodes!.length && s.second!.length).toBeGreaterThan(0);
    expect(s.nodes!.filter((n) => s.second!.includes(n))).toEqual([]);
  });

  it("answer everyday questions, and say nothing to nonsense", () => {
    for (const [line, id] of [["when was the title decided", "title"], ["who is the strongest driver", "elo"], ["which race was the most chaotic", "shuffle"], ["who beats whom most", "duels"], ["how much is pole worth", "gridvalue"], ["who would have won with the old points", "scales"], ["longest winning streak", "streaks"]]) {
      const read = meant(core, line);
      if (screenOf(core, readScreen(core, SCREENS.find((s) => s.id === id)!.words[0])!)) expect(readScreen(core, read ?? "")?.id, line).toBe(id);
    }
    for (const line of ["banana", "", "constructor", "__proto__"]) expect(meant(core, line)).toBeNull();
  });

  it("light up while they are typed, without claiming to be a name", () => {
    for (const line of ["title race", "who can still win the title", "streaks"]) {
      const s = sense(core, line)!;
      expect(s.best, line).toBe(-1);
      expect(s.says, line).toMatch(/^Window: /);
      for (const n of s.nodes) expect(core.nodes[n]).toBeDefined();
    }
    expect(sense(core, "banana split")).toBeNull();
  });

  it("change by their own fields and come back from the browser only in a valid form", () => {
    for (const def of available(core)) {
      const spec = { id: def.id, ...(def.id === "records" ? { q: "results" } : def.id === "scatter" ? { q: "salary vs points" } : def.id === "answer" ? { q: "wins by driver" } : {}) };
      for (const k of screenOf(core, spec)?.controls ?? []) for (const [v] of k.options.slice(0, 4)) { const next = screenOf(core, changed(spec, k.id, v)); if (next) sane({ ...next, refs: undefined }); }
    }
    expect(parseSpec({ id: "standings", year: "2024", keys: ["a", 1], opt: { a: "b", c: 1 }, view: 3 })).toEqual({ id: "standings", year: "2024", keys: ["a"], opt: { a: "b" } });
    for (const bad of [null, 1, {}, { id: "nope" }, { id: 3 }, []]) expect(parseSpec(bad)).toBeNull();
  });

  it("open for everything that can be clicked", () => {
    for (const k of ["driver", "team", "race", "season", "staff", "circuit"] as const) for (const i of ofKind(core, k).slice(0, 5)) expect(screenOf(core, screenFor(core, i)), core.nodes[i].n).toBeTruthy();
  });

  it("are not offered by a career that holds nothing, and nothing breaks on it", () => {
    const empty = createCore({ career: core.career, nodes: [], sets: [] });
    expect(available(empty)).toEqual([]);
    for (const s of SCREENS) for (const w of s.words) expect(readScreen(empty, w), w).toBeNull();
    const l = layoutCore(empty);
    expect(placeSpace(empty, l, PLAIN_AXES)).toMatchObject({ shown: 0, of: 0 });
    expect(spaceSample(empty, PLAIN_AXES)).toEqual([0, 0]);
    expect(hints(empty, "sta", {}, [])).toBeInstanceOf(Array);
    for (const line of ["standings", "most wins", "axes finish", "@driver:1", "from 2024 to 2025"]) expect(() => { readScreen(empty, line); command(empty, line); shell(line); man(empty, line); }).not.toThrow();
  });

  it("have sets for one job each, made of windows that exist", () => {
    for (const d of DESKS) expect(d.lines.flatMap((l) => readScreen(core, l) ?? []).length, d.id).toBeGreaterThan(1);
  });
});

describe("the desk", () => {
  const open = (...ids: string[]) => ids.reduce<Windows>((d, id) => openWindow(d, { id }), NO_WINDOWS);
  const area = (d: Windows) => [...places(d, 1360, 660).values()];
  const overlap = (d: Windows) => { const l = area(d); return l.some((a, i) => l.slice(i + 1).some((b) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6)); };
  const ids = SCREENS.map((s) => s.id);

  it("lays windows out without gaps or overlaps, for any number of them", () => {
    for (let n = 1; n <= MAX_WINDOWS; n++)
      for (const [way] of WAYS) {
        const d = arrange(open(...ids.slice(0, n)), way);
        const l = area(d);
        expect(l).toHaveLength(n);
        for (const r of l) { expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(1 + 1e-9); expect(r.y + r.h).toBeLessThanOrEqual(1 + 1e-9); }
        if (way === "pile") continue;
        expect(overlap(d), `${way} ${n}`).toBe(false);
        // One window alone leaves the Core in view beside it.
        expect(l.reduce((a, r) => a + r.w * r.h, 0)).toBeCloseTo(n === 1 ? 0.6 : 1, 5);
      }
  });

  it("opens the same thing once, unless asked for a second", () => {
    const d = open("standings", "race", "standings");
    expect(d.list).toHaveLength(2);
    expect(front(d)!.spec.id).toBe("standings");
    expect(openWindow(d, { id: "race" }, true).list).toHaveLength(3);
    expect(open(...ids, ...ids).list.length).toBeLessThanOrEqual(MAX_WINDOWS);
  });

  it("closes, brings back, puts down, fills and goes round", () => {
    const d = open("standings", "race", "grid");
    const w = front(d)!;
    const closed = closeWindow(d, w.id);
    expect(closed.list).toHaveLength(2);
    expect(front(reopen(closed))!.spec.id).toBe("grid");
    expect(reopen(NO_WINDOWS)).toBe(NO_WINDOWS);
    expect(shown(lowerAll(d))).toHaveLength(0);
    expect(shown(raiseAll(lowerAll(d)))).toHaveLength(3);
    expect(fill(d, w.id).full).toBe(w.id);
    expect(fill(fill(d, w.id), w.id).full).toBeNull();
    let round = d;
    const seen = new Set<number>();
    for (let i = 0; i < 3; i++) { round = cycle(round); seen.add(front(round)!.id); }
    expect(seen.size).toBe(3);
    expect(closeAll(d).list).toHaveLength(0);
    expect(closeAll(d).gone).toHaveLength(3);
  });

  it("moves one window without moving the others, and pulls neighbours along on a shared edge", () => {
    const d = arrange(open("standings", "race"), "columns");
    const now = places(d, 1360, 660);
    const [a, b] = d.list.map((w) => w.id);
    const moved = place(d, a, { x: 0.2, y: 0.2, w: 0.4, h: 0.4 }, now);
    expect(places(moved, 1360, 660).get(b)).toEqual(now.get(b));
    const [ra, rb] = [now.get(a)!, now.get(b)!];
    const wide = places(stretch(d, a, { ...ra, w: ra.w + 0.1 }, now), 1360, 660);
    expect(wide.get(b)!.x).toBeCloseTo(rb.x + 0.1, 6);
    expect(wide.get(b)!.x + wide.get(b)!.w).toBeCloseTo(1, 6);
    expect(edge(0.001, 0.5)).toMatchObject({ x: 0, w: 0.5 });
    expect(edge(0.5, 0.5)).toBeNull();
  });

  it("keeps sets under a name and trusts nothing that comes from storage", () => {
    const d = open("standings", "race");
    const k = keep(d, "mine");
    expect(recall(NO_WINDOWS, k).list.map((w) => w.spec.id)).toEqual(["standings", "race"]);
    expect(parseKept(JSON.parse(JSON.stringify([k])), [])).toHaveLength(1);
    expect(parseWindows(JSON.parse(JSON.stringify(d)), NO_WINDOWS).list).toHaveLength(2);
    for (const bad of [null, 1, [], { list: 3 }, { list: [{ id: "x", spec: { id: "nope" } }], order: "a" }]) expect(parseWindows(bad, NO_WINDOWS).list).toHaveLength(0);
    expect(parseKept([{ name: 3 }, null], [])).toHaveLength(0);
  });
});

describe("the terminal", () => {
  it("takes several lines at once and passes an answer on", () => {
    expect(steps("standings; race | csv ;; wins by driver | table | head 5")).toEqual([
      { line: "standings", pipes: [] },
      { line: "race", pipes: ["csv"] },
      { line: "wins by driver", pipes: ["table", { head: 5 }] },
    ]);
    expect(steps("wins | banana")[0].bad).toBe("banana");
  });
  it("works on rows without counting what is missing", () => {
    const grid = { head: ["Name", "Points", "Wins"], rows: [["A", 10, 1], ["B", null, 3], ["C", 25, 0], ["D", 4, 5]] };
    const names = (line: string) => work(grid, steps(line)[0].pipes).grid.rows.map((r) => r[0]).join("");
    expect(names("x | sort points")).toBe("CADB");
    expect(names("x | sort points up")).toBe("DACB");
    expect(names("x | sort name")).toBe("ABCD");
    expect(names("x | where points > 5")).toBe("AC");
    expect(names("x | where name has b | reverse")).toBe("B");
    expect(names("x | sort wins | last 2")).toBe("AC");
    expect(work(grid, steps("x | sort points | average")[0].pipes).text).toBe("Points, average: 13 (3 values, 1 without one)");
    expect(work(grid, steps("x | highest")[0].pipes).text).toBe("Wins, highest: 5, D (4 values)");
    expect(work(grid, steps("x | sort laps")[0].pipes).bad).toContain("points, wins");
  });

  it("colours a line without changing a sign of it", () => {
    const d = core.nodes[ofKind(core, "driver")[0]].n;
    for (const line of ["standings 2026 | sort wins | head 5", `${d} vs  x`, "results grid>10 position<=3; most wins|bars", '  man "a | b', "ž | | ;;", "money amount<-3m"]) expect(inked(core, line).map((x) => x.t).join("")).toBe(line);
    const is = (line: string) => inked(core, line).filter((x) => x.t.trim()).map((x) => `${x.t}:${x.is}`);
    expect(is("standings 2026 | sort wins")).toEqual(["standings:window", "2026:number", "|:sign", "sort:pipe", "wins:measure"]);
    expect(is(`most wins ${d}`)).toContain(`${d}:name`);
    expect(is("most wins | banana")).toContain("banana:bad");
    // A word that is still being typed is not wrong yet.
    expect(is("most wins | av")).toContain("av:pipe");
  });

  it("offers only next steps that can be read, and none after an order", () => {
    for (const line of ["most wins", "standings", "standings | sort wins | head 5", "most wins | bars"]) {
      const next = onward(core, line, ["Place", "Driver", "Points", "Wins"]);
      expect(next.length, line).toBeGreaterThan(2);
      for (const h of next) { expect(steps(h.line)[0].bad, h.line).toBeUndefined(); expect(h.line).not.toBe(line); }
    }
    for (const line of ["tile", "screens", "man wins"]) expect(onward(core, line)).toEqual([]);
  });

  it("completes the other side of a comparison with things of the same kind, and a grouping with its words", () => {
    const [a, b] = ofKind(core, "driver").map((i) => core.nodes[i].n);
    const l = hints(core, `${a} vs ${b.slice(0, 2)}`, {}, []);
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((x) => x.note === "Driver")).toBe(true);
    expect(hints(core, "wins by t", {}, []).map((x) => x.line)).toEqual(["wins by team"]);
  });

  it("writes a figure in the unit of its column", () => {
    const bars = (f: "sec" | "int") => ({ is: "bars" as const, f, items: [] });
    const grid = (f: "sec" | "int") => ({ head: ["Name", "Stop"], rows: [["A", 2260], ["B", 2500]], form: formOf(bars(f)) });
    expect(work(grid("sec"), ["lowest"]).draw).toMatchObject({ is: "figure", value: "2.260 s", who: "A" });
    expect(work(grid("int"), ["average"]).draw).toMatchObject({ is: "figure", value: "2,380" });
    expect(work(grid("sec"), ["bars"]).draw).toMatchObject({ is: "bars", rows: [{ text: "2.260 s" }, { text: "2.500 s" }] });
  });

  it("reads orders and leaves questions alone", () => {
    expect(shell("tile")).toMatchObject({ do: "arrange" });
    expect(shell("desk garage")).toMatchObject({ do: "desk", name: "garage" });
    expect(shell("keep as sunday")).toMatchObject({ do: "keep", name: "sunday" });
    expect(shell("let duel = standings; race")).toMatchObject({ do: "macro", name: "duel", line: "standings; race" });
    for (const q of ["most wins", "wins by driver", "results grid>10", "constructor", "toString"]) expect(shell(q), q).toBeNull();
  });

  it("explains what it knows and completes with a note", () => {
    expect(man(core, "standings")).toContain("Tabs");
    expect(man(core, "wins")).toBeTruthy();
    expect(man(core, "banana")).toBeNull();
    const h = hints(core, "stan", {}, []);
    expect(h[0].line).toBe("standings");
    expect(h.every((x) => x.note)).toBe(true);
    const d = core.nodes[ofKind(core, "driver")[0]].n;
    expect(hints(core, `driver ${d.slice(0, 4)}`, {}, []).some((x) => x.line === `driver ${d}`)).toBe(true);
  });

  it("keeps its hidden lines away from everything it already understands, and tells only what the save holds", () => {
    expect(new Set(SECRET_WORDS).size).toBe(SECRET_WORDS.length);
    for (const w of SECRET_WORDS) {
      expect(command(core, w), w).toBeNull();
      expect(shell(w), w).toBeNull();
      expect(readScreen(core, w), w).toBeNull();
      expect(SECRET_IDS).toContain(secret(core, w)?.id);
    }
    expect(secret(core, "wins by driver")).toBeNull();
    expect(secret(core, core.nodes[ofKind(core, "driver")[0]].n)).toBeNull();
    const first = secret(core, "smooth operator")!.say!;
    expect(core.nodes.some((n) => n.k === "driver" && first.includes(n.n))).toBe(true);
    expect(secretList([]).say).toContain(`0 of ${SECRET_IDS.length}`);
    expect(secretList(SECRET_IDS).say).toContain("All");
  });

  it("commands the picture: colours, styles, axes and a part of the career", () => {
    expect(command(core, "colour by result")).toEqual({ do: "colour", by: "finish" });
    expect(command(core, "color by year")).toEqual({ do: "colour", by: "season" });
    for (const s of STYLES) expect(command(core, `style ${s.id}`)).toEqual({ do: "style", style: s.id });
    expect(command(core, "axes date, finish and grid")).toEqual({ do: "axes", words: ["date", "finish", "grid"] });
    expect(command(core, "axes banana")).toBeNull();
    const [a, z] = [2024, 2030];
    expect(command(core, `from ${a} to ${z}`)).toMatchObject({ do: "range", range: [0, 1] });
    expect(command(core, "from 2030 to 2024")).toBeNull();
  });
});

describe("the shapes of the results", () => {
  const at = (l: ReturnType<typeof layoutCore>, id: keyof typeof l.positions, i: number) => [...l.positions[id].subarray(i * 3, i * 3 + 3)];
  const main = () => { const si = core.sets.findIndex((s) => s.id === "results"); const s = core.sets[si]; return { si, s, of: (f: (r: (typeof s.rows)[number]) => boolean) => s.rows.findIndex((r) => r[col(s, "session")] === "race" && f(r)) }; };

  it("mean what they say", () => {
    const l = layoutCore(core);
    const { si, s, of } = main();
    const race = s.rows[of((r) => r[col(s, "position")] === 1)][2];
    const point = (p: number) => l.first[si] + of((r) => r[2] === race && r[col(s, "position")] === p);
    // Dial: a winner stands further out than the twelfth of the same day, at the same angle.
    const [w, t] = [at(l, "dial", point(1)), at(l, "dial", point(12))];
    expect(Math.hypot(w[0], w[2])).toBeGreaterThan(Math.hypot(t[0], t[2]));
    expect(Math.atan2(w[0], w[2])).toBeCloseTo(Math.atan2(t[0], t[2]), 5);
    // Ridge: more points, higher; the same weekend in one column.
    const [a, b] = [at(l, "ridge", point(1)), at(l, "ridge", point(12))];
    expect(a[1]).toBeGreaterThan(b[1]);
    expect(a[0]).toBeCloseTo(b[0], 6);
    // City: a driver's later race stands on a higher floor of the same tower.
    const list = results(core).filter((r) => r.session === "race");
    const [x, y] = list.filter((r) => r.driverId === list[0].driverId && r.teamId === list[0].teamId);
    const [low, high] = [x, y].map((r) => at(l, "city", l.first[r.ref[0]] + r.ref[1]));
    expect(high[1]).toBeGreaterThan(low[1]);
    expect(high[0]).toBeCloseTo(low[0], 6);
  });

  it("put a result where its three values are, and leave out what lacks one", () => {
    const l = layoutCore(core);
    const f = placeSpace(core, l, ["finish", "grid", "points"]);
    const list = results(core);
    expect(f.of).toBe(list.length);
    expect(f.shown).toBe(list.filter((r) => r.finishPosition != null && r.gridPosition != null).length);
    expect(spaceSample(core, ["finish", "grid", "points"])).toEqual([f.shown, f.of]);
    for (const r of list) {
      const [x, y] = at(l, "space", l.first[r.ref[0]] + r.ref[1]);
      const inBox = Math.max(Math.abs(x), Math.abs(y)) <= SPACE_HALF + 1e-6;
      if (r.finishPosition === 1 && r.gridPosition != null) expect(x).toBeCloseTo(SPACE_HALF, 5);
      if (r.finishPosition != null && r.gridPosition != null) expect(inBox).toBe(true);
    }
    for (const a of AXES) { const g = placeSpace(core, l, readAxes([a.id])!); sane(g.ticks); expect(l.positions.space.every(Number.isFinite)).toBe(true); expect(l.threads.positions.space.every(Number.isFinite)).toBe(true); }
  });

  it("collider: a disc per season on one axis, winners in the middle, the same day at the same angle", () => {
    const l = layoutCore(core);
    const { discs, radius } = l.shapes.collider;
    expect(discs.map((d) => d.year)).toEqual([...discs.map((d) => d.year)].sort());
    expect(new Set(discs.map((d) => d.x)).size).toBe(discs.length);
    for (const r of results(core).filter((x) => x.session === "race")) {
      const [x, y, z] = at(l, "collider", l.first[r.ref[0]] + r.ref[1]);
      expect(x).toBeCloseTo(discs.find((d) => d.node === r.seasonId)!.x, 5);
      if (r.finishPosition != null) expect(Math.hypot(y, z)).toBeCloseTo(radius(r.finishPosition), 5);
    }
    expect(l.positions.collider.every(Number.isFinite)).toBe(true);
    expect(l.threads.positions.collider.every(Number.isFinite)).toBe(true);
  });

  it("take axes by their words and keep the ones that are not named", () => {
    expect(readAxes(["finish"], PLAIN_AXES)).toEqual(["finish", "date", "title"]);
    expect(readAxes(["date", "date"])).toBeNull();
    expect(readAxes(["constructor"])).toEqual(["team", "date", "title"]);
    expect(readAxes(["toString"])).toBeNull();
  });
});

describe("a selection", () => {
  it("adds, takes out, counts and compares", () => {
    const [d1, d2] = ofKind(core, "driver");
    const one = toggled(core, null, { node: d1 })!;
    const two = toggled(core, one, { node: d2 })!;
    expect(comparable(core, two.nodes)).toEqual([d1, d2]);
    expect(pickTitle(two)).toBe("2 things");
    expect(toggled(core, one, { node: d1 })).toBeNull();
    const p = keepPick(core, core.touching[d1], []);
    const kinds = facets(core, p).find((f) => f.id === "kind")!;
    expect(kinds.rows.reduce((n, r) => n + r.n, 0)).toBe(core.touching[d1].length);
    expect(facets(core, p).find((f) => f.id === "driver")!.rows[0].node).toBe(d1);
    const s = screenOf(core, { id: "records", q: p.id })!;
    expect(s.refs).toHaveLength(core.touching[d1].length);
    expect(screenOf(core, { id: "records", q: "pick:999999" })!.views).toHaveLength(0);
  });
});

describe("the way from a page to the Core", () => {
  const year = () => Number(core.nodes[results(core).at(-1)!.seasonId].n.match(/\d{4}/)![0]);
  it("leads from every page about the career to windows that open", () => {
    const pages = ALL_GROUPS.flatMap((g) => g.children.map((c) => c.href)).filter((h) => h !== "/core");
    const real = (k: "race" | "driver" | "team") => core.nodes[results(core)[0][k === "race" ? "raceId" : k === "driver" ? "driverId" : "teamId"]].id;
    for (const h of [...pages, `/races/${real("race")}`, `/drivers/${real("driver")}`, `/teams/${real("team")}`, "/seasons/1"]) {
      const line = placeOf(h, year());
      if (/^\/(data\/(import|history|sources)|settings)/.test(h)) { expect(coreHref(h, year())).toBeNull(); continue; }
      expect(line, h).not.toBeNull();
      for (const l of line!.split(";").filter(Boolean)) {
        const spec = readScreen(core, l);
        // A career without the data has no such window; the line itself is still known.
        if (!spec) expect(SCREENS.some((s) => !s.has(core) && s.words.some((w) => l.startsWith(w))), `${h}: ${l}`).toBe(true);
        else expect(screenOf(core, spec), `${h}: ${l}`).toBeTruthy();
      }
    }
  });
});

describe("a career read from a save", () => {
  it("fills every window it has data for", async () => {
    checkScreens(createCore(graphOfDataset(await extractF1m24(wrapAsGvas(await buildSyntheticDb({ withSprint: true })), "synthetic.sav", {}, { inflate: inflateWeb, openSqlite: openSqliteNode }))));
  });
  it.skipIf(!process.env.F1M24_SAMPLE_SAV || !existsSync(process.env.F1M24_SAMPLE_SAV))("fills every window from a real save", async () => {
    checkScreens(createCore(graphOfDataset(await extractF1m24(readFileSync(process.env.F1M24_SAMPLE_SAV!), "real.sav", {}, { inflate: inflateWeb, openSqlite: openSqliteNode }))));
  }, 120_000);
});
