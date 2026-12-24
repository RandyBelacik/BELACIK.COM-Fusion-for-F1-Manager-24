/** What the entire career added: shapes, the close view, the show, posters, posts, the log and the records behind them. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NONE, polesOver, reachBack, shownCount, ZERO, attempts, circuitCharacter, driverStandings, milestones, nextMark, polesFromRecord, rivalries, rulesFromResults, seasonHalves, titleHistory, weekendFeats, winningMargins } from "@/lib/analytics";
import { careerCounts, tallyOf } from "@/lib/core/earlier";
import { finished, qualifyingFacts, results, standings } from "@/lib/core/facts";
import { MORE, outline } from "@/lib/core/forms";
import { FORMATIONS, layoutCore } from "@/lib/core/layout";
import { command } from "@/lib/core/commands";
import { createCore, nodeKey, ofKind } from "@/lib/core/model";
import { holdFocus, holdNames, mainThings, ROOM, stepAt } from "@/lib/core/near";
import { coreHref, placeOf } from "@/lib/core/place";
import { CAREER, posterOf, posterText } from "@/lib/core/poster";
import { buildScreen, readScreen, sayScreen, screenOf, whyNone } from "@/lib/core/screens";
import { plainMd, screenMarkdown } from "@/lib/core/screens/text";
import type { Block } from "@/lib/core/screens/types";
import { leaders, lengthOf, runAt, runOf, runOfSeasons, shareAt, shortOf, stepsBy, type Run } from "@/lib/core/run";
import { duelLink, hasStory, matchScene, readMatch, story, storyOf } from "@/lib/core/story";
import type { CoreGraph } from "@/lib/core/types";
import { parseDiary } from "@/lib/core/diary";
import { res } from "./helpers/facts";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph);
const main = results(core).filter((r) => r.session === "race");
const seasons = [...new Set(main.map((r) => r.seasonId))];
const first = seasons[0];

describe("the five further shapes", () => {
  const l = layoutCore(core);
  const at = (id: (typeof MORE)[number], i: number) => l.positions[id].slice(i * 3, i * 3 + 3);
  const set = core.sets.findIndex((s) => s.id === "results");
  const pointOf = (r: (typeof main)[number]) => l.first[set] + r.ref[1];

  it("stand in the list with the others, each with its meaning and a word for the console", () => {
    expect(FORMATIONS).toHaveLength(32);
    expect(new Set(FORMATIONS.map((f) => f.id)).size).toBe(32);
    for (const f of FORMATIONS) { expect(f.reads.length, f.id).toBeGreaterThan(20); expect(command(core, f.label.toLowerCase()), f.label).toBeTruthy(); }
  });
  it("give every record a finite place, the same one each time", () => {
    const again = layoutCore(core);
    for (const id of MORE) {
      expect(l.positions[id].every(Number.isFinite), id).toBe(true);
      expect(again.positions[id], id).toEqual(l.positions[id]);
    }
  });
  it("crown: whoever has more points after a weekend stands higher", () => {
    const lastRace = main.filter((r) => r.seasonId === first).at(-1)!.raceId;
    const table = standings(core, first);
    const y = (d: number) => at("crown", pointOf(main.find((r) => r.raceId === lastRace && r.driverId === d)!))[1];
    const there = table.filter((t) => main.some((r) => r.raceId === lastRace && r.driverId === t.key));
    expect(there.length).toBeGreaterThan(5);
    there.slice(1).forEach((t, i) => { if (t.points < there[i].points) expect(y(t.key)).toBeLessThan(y(there[i].key)); });
  });
  it("hourglass: the better the finish, the nearer to the axis", () => {
    const race = main.filter((r) => r.raceId === main[0].raceId && r.finishPosition != null).sort((a, b) => a.finishPosition! - b.finishPosition!);
    const far = race.map((r) => { const [x, , z] = at("hourglass", pointOf(r)); return Math.hypot(x, z); });
    far.slice(1).forEach((d, i) => expect(d).toBeGreaterThan(far[i]));
  });
  it("an outline closes, and a circuit without one is a ring", () => {
    for (const name of ["Autodromo Nazionale Monza", "nowhere"]) {
      const [a, b] = [outline(name)(0), outline(name)(1)];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]), name).toBeLessThan(1e-6);
    }
  });
});

describe("the close view", () => {
  it("steps in by distance and does not flicker at an edge", () => {
    expect([1, 1.5, 2.5, 9].map((c) => stepAt(c, 0))).toEqual([0, 1, 2, 3]);
    expect(stepAt(1.4, 1)).toBe(1);
    expect(stepAt(1.4, 0)).toBe(0);
  });
  it("keeps the thing in focus until another is clearly nearer", () => {
    const near = [{ i: 1, d: 100 }, { i: 2, d: 150 }];
    expect(holdFocus(near, 2)).toBe(2);
    expect(holdFocus([{ i: 1, d: 10 }, { i: 2, d: 400 }], 2)).toBe(1);
    expect(holdFocus([], 2)).toBe(-1);
    expect(holdNames([{ i: 1, d: 100 }, { i: 2, d: 110 }, { i: 3, d: 120 }], [3], 1)).toEqual([3]);
  });
  it("writes the least when calm, and names only what a career is told by", () => {
    for (const k of ["names", "values"] as const) ROOM.calm[k].forEach((n, i) => expect(n).toBeLessThanOrEqual(ROOM.all[k][i]));
    expect(mainThings(core, false).every((i) => ["driver", "team", "race", "season", "circuit", "past"].includes(core.nodes[i].k))).toBe(true);
  });
});

describe("the guided show", () => {
  it("shows the first and the second of the table with their own points and places", () => {
    const duels = story(core).filter((s) => s.duel);
    expect(duels.length).toBeGreaterThanOrEqual(seasons.length);
    for (const { duel, season } of duels) {
      const table = [standings(core, season!), standings(core, season!, "team")].find((t) => t[0].key === duel!.sides[0].node)!;
      expect(duel!.sides.map((s) => [s.node, s.place, s.points])).toEqual(table.slice(0, 2).map((t) => [t.key, t.position, t.points]));
      // The course ends at the points of the table.
      for (const s of duel!.sides) expect(s.course.at(-1)).toBeCloseTo(s.points, 5);
    }
  });
  it("tells one driver or constructor, and nothing about somebody who never raced", () => {
    for (const i of [main[0].driverId, main[0].teamId]) { expect(hasStory(core, i)).toBe(true); expect(storyOf(core, i).length).toBeGreaterThan(1); }
    expect(hasStory(core, ofKind(core, "circuit")[0])).toBe(false);
  });
});

describe("a duel through the Core", () => {
  const [a, b] = standings(core, first);
  const season = results(core).filter((r) => r.seasonId === first);
  it("ends with the points of the table, and at no step has more than was scored by then", () => {
    const run = runOf(core, "driver", [a.key, b.key], season, null, first)!;
    expect(run.steps.at(-1)!.points).toEqual([a.points, b.points]);
    run.steps.forEach((s, i) => s.points.forEach((p, k) => expect(p).toBeGreaterThanOrEqual(run.steps[i - 1]?.points[k] ?? 0)));
    for (const s of run.steps) expect(s.won).toBe(s.place[0] === 1 ? 0 : s.place[1] === 1 ? 1 : -1);
    expect(runOf(core, "driver", [a.key, a.key], season)).toBeNull();
  });
  it("adds the points of a race with the flag, stays inside of the run, and takes a few breaths", () => {
    const run = runOf(core, "driver", [a.key, b.key], season)!;
    expect(runAt(run, 0).points).toEqual([0, 0]);
    expect(runAt(run, 0.2).points).toEqual([0, 0]);
    expect(runAt(run, 1).points).toEqual(run.steps[0].points);
    expect(runAt(run, 999).points).toEqual(run.steps.at(-1)!.points);
    expect(lengthOf(run)).toBeGreaterThanOrEqual(4);
    expect(lengthOf(run)).toBeLessThanOrEqual(18);
  });
  it("takes its time where the lead changes hands, and any race can be gone to", () => {
    const step = (a: number, b: number) => ({ race: a, label: "", t: [0, 0], at: [null, null], place: [null, null], points: [a, b], won: -1 }) as Run["steps"][number];
    const run: Run = { kind: "driver", sides: [0, 1], names: ["A", "B"], short: ["A", "B"], steps: [step(25, 18), step(25, 43), step(50, 43), step(50, 50), step(75, 60)], decided: null };
    expect(leaders(run)).toEqual([0, 1, 0, 0, 0]);
    for (let u = 0; u <= 5; u += 0.25) expect(stepsBy(run, shareAt(run, u))).toBeCloseTo(u, 6);
    const lasts = (i: number) => shareAt(run, i + 1) - shareAt(run, i);
    expect(lasts(1)).toBeGreaterThan(lasts(0));
    expect(lasts(3)).toBeCloseTo(lasts(0), 6);
    expect(lasts(4)).toBeGreaterThan(lasts(3));
  });
  it("compares two seasons only over the rounds that both have run", () => {
    if (seasons.length < 2) return;
    const run = runOfSeasons(core, seasons[0], seasons[1])!;
    const has = (s: number) => new Set(main.filter((r) => r.seasonId === s).map((r) => r.round));
    expect(run.steps.length).toBeLessThanOrEqual(Math.min(has(seasons[0]).size, has(seasons[1]).size));
  });
  it("opens from its address and from a line, and refuses what does not match", () => {
    const run = runOf(core, "driver", [a.key, b.key], season, null, first);
    const q = new URL(duelLink(core, run)!, "http://x").searchParams;
    const match = readMatch(core, q.get("duel"), q.get("in"))!;
    expect(match).toEqual({ sides: [a.key, b.key], season: first });
    const scene = matchScene(core, match)!;
    expect(scene.duel!.sides.map((s) => [s.node, s.place, s.points])).toEqual([[a.key, a.position, a.points], [b.key, b.position, b.points]]);
    expect(matchScene(core, { sides: match.sides })!.duel!.sides.every((s) => s.place === null)).toBe(true);
    const line = `duel ${core.nodes[a.key].n} ${core.nodes[b.key].n}`;
    expect(command(core, line)).toEqual({ do: "duel", match: { sides: [a.key, b.key], season: undefined } });
    expect(readMatch(core, `${nodeKey(core.nodes[a.key])},${nodeKey(core.nodes[a.key])}`, null)).toBeNull();
    expect(readMatch(core, `${nodeKey(core.nodes[a.key])},${nodeKey(core.nodes[first])}`, null)).toBeNull();
    expect(readMatch(core, "driver:1", null)).toBeNull();
    expect(command(core, "duel nobody nothing")).toBeNull();
  });
  it("writes a constructor by its name and never leaves nothing", () => {
    for (const t of ofKind(core, "team")) expect(shortOf(core, t).length).toBeGreaterThan(1);
  });
});

describe("the entire career", () => {
  it("of a driver adds up to the results, in every reach at least the career", () => {
    for (const d of new Set(main.map((r) => r.driverId))) {
      const own = results(core).filter((r) => r.driverId === d);
      const c = careerCounts(core, d);
      expect(c.points).toBeCloseTo(own.reduce((a, r) => a + r.points, 0), 5);
      expect(c.wins).toBe(own.filter((r) => r.session === "race" && r.status === "finished" && r.finishPosition === 1).length);
      const all = tallyOf(core, d, "all").v;
      for (const k of ["starts", "wins", "podiums", "points"] as const) expect(all[k]!, k).toBeGreaterThanOrEqual(c[k]!);
    }
  });
  it("leads from a page to windows of the same reach", () => {
    expect(placeOf("/dashboard", null, true)).toContain("entire career");
    expect(placeOf(`/drivers/${core.nodes[main[0].driverId].id}`, null, true)).toContain("career @driver:");
    expect(placeOf("/dashboard", 2025, false)).not.toContain("entire career");
    expect(coreHref("/dashboard", null, true)).toMatch(/^\/core\?/);
    for (const path of ["/dashboard", "/patterns", "/log", "/poster", "/races", "/drivers", "/teams"]) for (const every of [true, false]) {
      for (const line of placeOf(path, 2025, every)!.split(";").filter(Boolean)) expect(readScreen(core, line), `${path}: ${line}`).toBeTruthy();
    }
  });
  it("says why a window is empty and names a season that has it", () => {
    const line = "pit crews";
    const spec = readScreen(core, line)!;
    const none = whyNone(core, { ...spec, year: "1901" });
    expect(none.say).toContain("1901");
    if (none.instead) expect(screenOf(core, none.instead)!.views.length).toBeGreaterThan(0);
    expect(whyNone(core, { id: spec.id }).instead).toBeNull();
  });
  it("counts every season in the standings of the career, and says so in its line", () => {
    const spec = readScreen(core, "standings entire career")!;
    expect(sayScreen(core, spec)).toContain("entire career");
    const rows = (screenOf(core, spec)!.views[0].blocks[0] as Extract<Block, { is: "table" }>).rows;
    for (const row of rows) expect(row.v).toContain(careerCounts(core, row.node!).points);
  });
});

describe("a career on an earlier day", () => {
  const ends = seasons.map((s) => Math.max(...main.filter((r) => r.seasonId === s).map((r) => r.day)));
  const over = seasons.findIndex((s) => finished(core, s));
  const champion = standings(core, seasons[over])[0].key;
  it("has a champion from the last race of a season on, and none before it", () => {
    expect(over).toBeGreaterThanOrEqual(0);
    expect(finished(core, seasons[over], ends[over] - 1)).toBe(false);
    expect(finished(core, seasons[over], ends[over])).toBe(true);
    expect(careerCounts(core, champion, ends[over] - 1).titles).toBe(0);
    expect(careerCounts(core, champion, ends[over]).titles).toBe(1);
    expect(posterOf(core, CAREER, ends[over])!.sub).toContain(String(core.nodes[seasons[over]].a![0]));
    const table = (day: number) => buildScreen(core, readScreen(core, "standings entire career")!, day)!.views[0].blocks[0] as Extract<Block, { is: "table" }>;
    const titles = (day: number) => { const t = table(day); return t.rows.map((r) => r.v[t.cols.findIndex((k) => k.label === "Titles")]).filter(Boolean).length; };
    expect([titles(ends[over] - 1), titles(ends[over])]).toEqual([0, 1]);
  });
  it("gives a season that still runs no final place", () => {
    const open = seasons.find((s) => !finished(core, s));
    if (open == null) return;
    const rows = (buildScreen(core, readScreen(core, "record book view=seasons")!)!.views.find((v) => v.id === "seasons")!.blocks[0] as Extract<Block, { is: "table" }>).rows;
    for (const r of rows.filter((q) => q.v[0] === open)) expect(r.v.at(-1)).toMatch(/so far$/);
  });
});

describe("what is known in part", () => {
  it("adds up the seasons that are known and says that the sum is a lower limit; nothing known is no figure", () => {
    expect(polesOver([10, null, 4])).toEqual({ poles: 14, part: ["poles"] });
    expect(polesOver([0, null])).toEqual({ poles: null });
    expect(polesOver([0, 3])).toEqual({ poles: 3 });
    const t = reachBack({ ...ZERO, poles: 14, part: ["poles"] }, undefined, "career");
    expect([shownCount(t, "poles"), Boolean(t.least.poles), t.least.wins]).toEqual([14, true, undefined]);
  });
  it("never writes at least zero", () => {
    const t = reachBack(ZERO, { seasons: [{ ...NONE, season: 2023, place: 4, points: 80 }], total: null }, "all");
    expect(t.least.wins).toBeTruthy();
    expect([shownCount(t, "wins"), shownCount(t, "points")]).toEqual([null, 80]);
  });
  it("counts teammates in qualifying only where both drove for that constructor", () => {
    const rows = (screenOf(core, readScreen(core, "teammates entire career")!)!.views[0].blocks[0] as Extract<Block, { is: "table" }>).rows;
    for (const r of rows) {
      const [t, a, , , q, , b] = r.v as [number, number, number, string, string | null, number, number];
      const both = [...Map.groupBy(qualifyingFacts(core).filter((f) => f.teamId === t && (f.driverId === a || f.driverId === b)), (f) => f.raceId).values()].filter((l) => l.length === 2).length;
      expect(q ? q.split(" : ").reduce((n, x) => n + Number(x), 0) : 0).toBe(both);
    }
  });
});

describe("posters and posts", () => {
  it("draw one ray for each start and say what each means", () => {
    const d = main[0].driverId;
    const p = posterOf(core, d)!;
    expect(p.rays).toHaveLength(main.filter((r) => r.driverId === d && r.status !== "dns").length);
    for (const r of p.rays) { expect(r.says).toMatch(/Grand Prix/); if (r.q != null) { expect(r.q).toBeGreaterThanOrEqual(0); expect(r.q).toBeLessThanOrEqual(1); } }
    const all = posterOf(core, CAREER)!;
    expect(all.slots).toHaveLength(new Set(main.map((r) => r.raceId)).size);
    expect(all.foot).toContain("fictional demo data");
    expect(posterText(all)).not.toMatch(/undefined|NaN/);
    expect(posterOf(core, d, 0)).toBeNull();
    // Poles of some seasons only are a lower limit, on the picture too.
    for (const i of new Set(main.map((r) => r.driverId))) { const [n, says] = [careerCounts(core, i), posterOf(core, i)!.figures.find(([k]) => k === "Poles")![1]]; expect(says.endsWith("+")).toBe(!!n.part); }
  });
  it("write tables as Markdown in which no name can break a row", () => {
    const text = screenMarkdown(core, screenOf(core, readScreen(core, "standings")!)!);
    const rows = text.split("\n").filter((l) => l.startsWith("|"));
    expect(rows.length).toBeGreaterThan(10);
    const bars = (l: string) => l.replaceAll("\\|", "").split("|").length;
    expect(new Set(rows.map(bars)).size).toBe(1);
  });
  it("let nothing from a save become a link or a heading, and write a whole career when asked", () => {
    expect(plainMd("[x](https://example.org) *a* <b> `c`")).toBe("\\[x\\](https://example.org) \\*a\\* \\<b\\> \\`c\\`");
    const log = screenOf(core, { id: "log", opt: { span: "all" } }!)!;
    const lines = (limit?: number) => screenMarkdown(core, log, "log", limit).split("\n").filter((l) => l.startsWith("|")).length - 2;
    expect(lines(5)).toBe(5);
    expect(lines(Infinity)).toBe(new Set(main.map((r) => r.raceId)).size);
  });
  it("keep only text as notes of the log", () => {
    expect(parseDiary({ "race:5": "note", "race:6": 1, "race:7": " ", other: "x" }, {})).toEqual({ "race:5": "note" });
    expect(parseDiary("no", { x: "y" })).toEqual({ x: "y" });
  });
  it("lead back to the thing they are about", () => {
    const spec = readScreen(core, `career @${nodeKey(core.nodes[main[0].driverId])}`)!;
    expect(spec).toMatchObject({ id: "life" });
    expect(readScreen(core, sayScreen(core, spec))).toMatchObject({ id: "life", keys: spec.keys });
  });
});

describe("record books", () => {
  it("never let the number of those who can still win rise", () => {
    // Driver 3 starts only in round 2 and is counted from the first round on.
    const list = [res({ driverId: 1, round: 1, pos: 1, points: 25 }), res({ driverId: 2, round: 1, pos: 2, points: 18 }), res({ driverId: 1, round: 2, pos: 1, points: 25 }), res({ driverId: 2, round: 2, pos: 2, points: 18 }), res({ driverId: 3, round: 2, pos: 3, points: 15 })];
    const calendar = [1, 2, 3, 4].map((round) => ({ round, completed: round <= 2, sprint: false }));
    const rules = rulesFromResults([...list, ...results(core)])!;
    const alive = titleHistory(list, calendar, rules, "driver", driverStandings).rounds.map((r) => r.alive);
    expect(alive[0]).toBe(3);
    alive.slice(1).forEach((n, i) => expect(n).toBeLessThanOrEqual(alive[i]));
  });
  it("know the next mark, and that behind the last one there is none", () => {
    expect(nextMark("wins", 98)).toEqual({ mark: 100, missing: 2 });
    expect(nextMark("wins", 1000)).toBeNull();
    // Two marks can fall in one race.
    expect(milestones([res({ driverId: 1, round: 1, pos: 1, points: 300 })], new Set()).list.filter((m) => m.kind === "points").map((m) => m.n)).toEqual([1, 100, 250]);
  });
  it("find weekends in one pair of hands and the smallest margins, only where the times are stored", () => {
    const list = [
      res({ driverId: 1, round: 1, pos: 1, gridPosition: 1, fastestLap: true, totalTimeMs: 5_000_000, lapsCompleted: 50 }), res({ driverId: 2, round: 1, pos: 2, gridPosition: 2, totalTimeMs: 5_000_400, lapsCompleted: 50 }), res({ driverId: 3, round: 1, pos: 3, gridPosition: 3 }),
      res({ driverId: 3, round: 2, pos: 1, gridPosition: 4, totalTimeMs: 5_000_000, lapsCompleted: 50 }), res({ driverId: 1, round: 2, pos: 2, gridPosition: 1, lapsCompleted: 49, totalTimeMs: 5_000_100 }),
    ];
    const [a, b] = weekendFeats(list);
    expect(a).toMatchObject({ hatTrick: 1, oneTwo: 101, frontRow: 101, sweep: 101 });
    expect(b).toMatchObject({ winner: 3, hatTrick: null, oneTwo: null });
    expect(winningMargins(list)).toEqual([{ raceId: 1, winner: 1, second: 2, ms: 400 }]);
    expect(circuitCharacter(list)).toMatchObject({ races: 2, fromFirst: 1, winnerGrid: 2.5, marginMs: 400 });
  });
  it("count rivals by races next to each other, whoever was ahead more often first", () => {
    const list = [1, 2, 3].flatMap((round) => [res({ driverId: 1, round, pos: round === 1 ? 1 : 2 }), res({ driverId: 2, round, pos: round === 1 ? 2 : 1 })]);
    expect(rivalries(list)[0]).toMatchObject({ a: 2, b: 1, next: 3, ahead: 2, both: 3 });
  });
  it("split a season only when both halves are long enough", () => {
    const run = (n: number) => Array.from({ length: n }, (_, i) => res({ driverId: 1, round: i + 1, pos: 1, points: i < n / 2 ? 10 : 20 }));
    expect(seasonHalves(run(7), (r) => r.driverId)).toBeNull();
    expect(seasonHalves(run(8), (r) => r.driverId)).toEqual({ split: 4, rows: [{ key: 1, first: 10, second: 20, diff: 10 }] });
  });
  it("tell an unknown number from none", () => {
    expect(attempts([{ won: null, lost: 3 }])).toBeNull();
    expect(attempts([{ won: 0, lost: 0 }])).toEqual({ won: 0, tried: 0, rate: null });
    expect(attempts([{ won: 3, lost: 1 }, { won: null, lost: null }])).toEqual({ won: 3, tried: 4, rate: 0.75 });
    expect(polesFromRecord(21, [{ starts: 21, poles: 4 }])).toBe(4);
    // A record that counts other races than the results is not used.
    expect(polesFromRecord(21, [{ starts: 22, poles: 4 }])).toBeNull();
    expect(polesFromRecord(21, [])).toBeNull();
  });
});
