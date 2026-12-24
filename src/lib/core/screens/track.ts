import { headToHead } from "@/lib/analytics/head-to-head";
import { computeDriverStats } from "@/lib/analytics/driver-stats";
import { sponsorTargets, TARGET_MIN } from "@/lib/analytics/driver-metrics";
import { pitStopSummary, type PitStopFact } from "@/lib/analytics/extended";
import { buildChannels, joinChannels, PARAMETERS, type ParameterId } from "@/lib/analytics/parameters";
import { medianGap, poleGaps, stageGaps, stageRates, stagesOf, teammateGaps, type QualifyingSession } from "@/lib/analytics/qualifying";
import type { QualifyingFact } from "@/lib/analytics/types";
import { mean, median } from "@/lib/analytics/statistics";
import { standingsMovement, constructorStandings, driverStandings } from "@/lib/analytics/standings";
import { fmtNumber } from "@/lib/format";
import { circuitOf, finished, once, qualifyingFacts, results, seasonOf, sprintQualifyingFacts, stageFacts, type CoreResult } from "../facts";
import { fmtCell, ofKind, type Core, type RecordRef } from "../model";
import type { Cell } from "../types";
import { brief, C, colour, dashes, factOf, heat, name, num, pickControl, placeText, raceName, raced, racesOf, reach, roundAxis, rowsOf, seasonsAll, seasonsRun, SPANS, STATUS, sum, table, teamOf, thing, tidy, until, yearOf } from "./base";
import type { Control, Ctx, MatrixCell, Screen, ScreenDef, Series, Tone } from "./types";

const run = (list: CoreResult[]) => [...new Map(list.map((r) => [r.raceId, r.round] as const))].sort((a, b) => a[1] - b[1]).map(([r]) => r);
/** Races of several seasons by date: a round number names one race of each season. */
const byDate = (list: CoreResult[]) => [...new Map(list.map((r) => [r.raceId, r.day] as const))].sort((a, b) => a[1] - b[1]).map(([r]) => r);
const refsOf = (l: { ref: CoreResult["ref"] }[]) => l.map((r) => r.ref);
const side = (x: Ctx) => (x.opt("of") === "teams" ? "team" : "driver");
const ofControl = (x: Ctx): Control => ({ id: "of", label: "Championship", value: x.opt("of") === "teams" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]] });
const TEAMS: Record<string, [string, string]> = { teams: ["of", "teams"], team: ["of", "teams"], constructors: ["of", "teams"], constructor: ["of", "teams"] as [string, string], drivers: ["of", "drivers"], driver: ["of", "drivers"] };

const standings: ScreenDef = {
  id: "standings", words: ["standings", "championship"], label: "Standings", about: "Table, points race by race, places and gaps, of a season or of every season together", group: "Championship", season: true, words2: { ...TEAMS, ...SPANS },
  views: [["table", "Table"], ["points", "Points"], ["places", "Places"], ["gap", "Gap"], ["share", "Make-up"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const reached = reach(c, x, "season");
    const { list } = reached;
    if (!list.length) return null;
    if (reached.all) return everySeason(c, x, reached);
    const key = side(x) === "team" ? ("teamId" as const) : ("driverId" as const);
    const rank = key === "teamId" ? constructorStandings : driverStandings;
    const rows = rank(list);
    const moved = standingsMovement(list, rank);
    const races = run(list);
    const last = races.at(-1)!;
    // Table after every round, for the courses.
    const after = races.map((_, i) => new Map(rank(list.filter((r) => races.indexOf(r.raceId) <= i)).map((r) => [r.key, r])));
    const tops = after.map((m) => Math.max(...[...m.values()].map((r) => r.points)));
    const dash = dashes(c, rows.map((r) => r.key), x.season);
    const course = (v: (r: { points: number; position: number } | undefined, i: number) => number | null): Series[] => rows.map((r, i) => ({ ...thing(c, r.key, x.season), dash: dash[i], quiet: i >= 5, v: after.map((m, k) => v(m.get(r.key), k)) }));
    const axis = roundAxis(c, races);
    const lastOf = (k: number) => list.filter((r) => r.raceId === last && r.session === "race" && r[key] === k).sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99)).map(placeText).join(", ");
    const colsDriver = key === "driverId" ? [C("Constructor", "node")] : [];
    const sprints = list.some((r) => r.session === "sprint");
    return {
      title: `${key === "teamId" ? "Constructors" : "Drivers"} ${x.year}`, sub: `After round ${races.length} of ${racesOf(c, x.season).length}, ${raceName(c, last)}`,
      href: `/seasons/${c.nodes[x.season].id}`, controls: [...reached.controls, ofControl(x)], refs: refsOf(list), nodes: rows.slice(0, 3).map((r) => r.key),
      views: [
        { id: "table", label: "Table", blocks: [table([C("", "int", { tip: "Place" }), C("Moved", "int", { signed: true, tip: "Places won or lost in the last round" }), C(key === "teamId" ? "Constructor" : "Driver", "node"), ...colsDriver, C("Points", "points", { bar: true }), C("Gap", "points", { tip: "To the first" }), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Last race", "text")],
          rows.map((r) => ({ node: r.key, color: colour(c, r.key, x.season), v: [r.position, moved.get(r.key) === "new" ? null : (moved.get(r.key) as number) ?? null, r.key, ...(colsDriver.length ? [teamOf(c, r.key, x.season)] : []), r.points, tidy(rows[0].points - r.points), r.wins, r.podiums, lastOf(r.key)] as Cell[] })))] },
        { id: "points", label: "Points", blocks: [{ is: "lines", x: axis, y: { label: "Points", f: "points" }, series: course((r) => r?.points ?? null) }] },
        { id: "places", label: "Places", blocks: [{ is: "lines", x: axis, y: { label: "Place", f: "int", places: true }, series: course((r) => r?.position ?? null) }] },
        { id: "gap", label: "Gap", blocks: [{ is: "lines", x: axis, y: { label: "Points behind the first", f: "points", places: true }, series: course((r, i) => (r ? tidy(tops[i] - r.points) : null)) }] },
        { id: "share", label: "Make-up", blocks: [key === "teamId"
          ? { is: "bars", f: "points", title: "Points of a constructor by driver", keys: [{ name: "Best scorer" }, { name: "Second" }, { name: "Others" }], items: rows.map((r) => { const by = [...Map.groupBy(list.filter((q) => q.teamId === r.key), (q) => q.driverId)].map(([d, l]) => ({ d, p: sum(l.map((q) => q.points)) })).sort((a, b) => b.p - a.p); return { label: name(c, r.key), node: r.key, color: colour(c, r.key), v: [by[0]?.p ?? 0, by[1]?.p ?? 0, sum(by.slice(2).map((b) => b.p))].map(tidy), text: by.slice(0, 2).map((b) => `${brief(c, b.d)} ${fmtCell(tidy(b.p), "points")}`).join(", ") }; }) }
          : { is: "bars", f: "points", title: sprints ? "Points from races and sprints" : "Points from races", keys: sprints ? [{ name: "Races" }, { name: "Sprints" }] : undefined, items: rows.map((r) => ({ label: name(c, r.key), node: r.key, color: colour(c, r.key, x.season), v: (["race", "sprint"] as const).slice(0, sprints ? 2 : 1).map((s) => tidy(sum(list.filter((q) => q.driverId === r.key && q.session === s).map((q) => q.points)))) })) }] },
      ],
    };
  },
};

/** The championships of a career on one sheet: every season beside the others, and the points added up. */
function everySeason(c: Core, x: Ctx, { list, seasons, controls, sub }: ReturnType<typeof reach>): Screen {
  const team = side(x) === "team";
  const rank = team ? constructorStandings : driverStandings;
  const total = rank(list);
  const tables = seasons.map((s) => ({ s, over: finished(c, s, x.until), at: new Map(rank(list.filter((r) => r.seasonId === s)).map((r) => [r.key, r])) }));
  const titles = (i: number) => tables.filter((t) => t.over && t.at.get(i)?.position === 1).length;
  const rows = [...total].sort((a, b) => titles(b.key) - titles(a.key) || b.points - a.points);
  // The table of a season after each of its races, one season behind the other.
  const steps = seasons.flatMap((s) => { const own = list.filter((r) => r.seasonId === s); const races = run(own); return races.map((r, i) => { const done = new Set(races.slice(0, i + 1)); return { r, s, at: new Map(rank(own.filter((q) => done.has(q.raceId))).map((q) => [q.key, q])) }; }); });
  const tops = steps.map((e) => Math.max(...[...e.at.values()].map((r) => r.points)));
  const before = (i: number, s: number) => sum(tables.filter((t) => seasons.indexOf(t.s) < seasons.indexOf(s)).map((t) => t.at.get(i)?.points ?? 0));
  const dash = dashes(c, total.map((r) => r.key));
  const course = (v: (r: { points: number; position: number } | undefined, k: number, i: number) => number | null): Series[] => total.map((r, i) => ({ ...thing(c, r.key), dash: dash[i], quiet: i >= 5, v: steps.map((e, k) => v(e.at.get(r.key), k, r.key)) }));
  const axis = roundAxis(c, steps.map((e) => e.r));
  const shown = total.filter((r) => r.points > 0);
  return {
    title: team ? "Constructors" : "Drivers", sub, href: "/dashboard", controls: [...controls, ofControl(x)], refs: refsOf(list), nodes: rows.slice(0, 3).map((r) => r.key),
    views: [
      { id: "table", label: "Table", blocks: [table([C(team ? "Constructor" : "Driver", "node"), C("Titles", "int", { best: "high", tip: "Seasons that are over" }), ...tables.map((t) => C(yearOf(c, t.s), "int", { best: "low", tip: t.over ? `Final place in ${yearOf(c, t.s)}` : `Place in ${yearOf(c, t.s)} so far` })), C("Points", "points", { best: "high", bar: true }), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" })],
        rows.map((r) => ({ node: r.key, color: colour(c, r.key), mark: titles(r.key) > 0, v: [r.key, titles(r.key) || null, ...tables.map((t) => t.at.get(r.key)?.position ?? null), r.points, r.wins, r.podiums] as Cell[] })), "A year: the place in its championship. Points, wins and podiums: all seasons together. Marked: champions.")] },
      { id: "points", label: "Points", blocks: [{ is: "lines", title: "Points added up over the career", x: axis, y: { label: "Points", f: "points" }, series: course((r, k, i) => (r || steps.slice(0, k).some((e) => e.at.has(i)) ? tidy(before(i, steps[k].s) + (r?.points ?? 0)) : null)) }] },
      { id: "places", label: "Places", blocks: [{ is: "lines", title: "Place in the championship after every race", x: axis, y: { label: "Place", f: "int", places: true }, series: course((r) => r?.position ?? null), note: "It begins again with every season." }] },
      { id: "gap", label: "Gap", blocks: [{ is: "lines", title: "Behind the leader of the season", x: axis, y: { label: "Points behind the first", f: "points", places: true }, series: course((r, k) => (r ? tidy(tops[k] - r.points) : null)) }] },
      { id: "share", label: "Make-up", blocks: [{ is: "bars", f: "points", title: "Points by season", keys: seasons.map((s) => ({ name: yearOf(c, s) })), items: shown.map((r) => ({ label: name(c, r.key), node: r.key, color: colour(c, r.key), v: tables.map((t) => tidy(t.at.get(r.key)?.points ?? 0)) })) }] },
    ],
  };
}

const GRIDS: Record<string, [label: string, legend: [Tone, string][]]> = {
  finish: ["Finish", [["p1", "Winner"], ["p2", "Second"], ["p3", "Third"], ["pts", "Points"], ["ret", "Retired"]]],
  qualifying: ["Qualifying", [["p1", "Pole"], ["p2", "Second"], ["p3", "Third"], ["pts", "Top ten"]]],
  points: ["Points", [[1, "Fewest"], [5, "Most"]]],
  gained: ["Places gained", [[1, "Lost most"], [3, "Held"], [5, "Gained most"]]],
};
const grid: ScreenDef = {
  id: "grid", words: ["results grid", "grid"], label: "Results grid", about: "Every driver by every round: finishes, qualifying, points or places gained", group: "Championship", season: true, size: "wide", words2: SPANS,
  views: [["finish", "Finish"], ["qualifying", "Qualifying"], ["points", "Points"], ["gained", "Gained"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const reached = reach(c, x, "season");
    const { list, all, season } = reached;
    if (!list.length) return null;
    const order = driverStandings(list).map((r) => r.key);
    const races = all ? byDate(list) : racesOf(c, x.season);
    const heads = roundAxis(c, races).map((r) => ({ label: r.label, short: r.short, node: r.node, stop: r.stop }));
    const called = (r: number) => (all ? c.nodes[r].n : raceName(c, r));
    const main = new Map(list.filter((r) => r.session === "race").map((r) => [`${r.raceId} ${r.driverId}`, r]));
    const q = new Map(until(qualifyingFacts(c), x.until).filter((r) => reached.holds(r.seasonId)).map((r) => [`${r.raceId} ${r.driverId}`, r]));
    const place = (p: number | null, last: number): Tone => (p == null ? "ret" : p === 1 ? "p1" : p === 2 ? "p2" : p === 3 ? "p3" : p <= last ? "pts" : "none");
    const cell: Record<string, (race: number, d: number) => MatrixCell | null> = {
      finish: (race, d) => { const r = main.get(`${race} ${d}`); return r ? { t: placeText(r), tone: r.finishPosition == null ? "ret" : r.finishPosition > 3 && !r.points ? "none" : place(r.finishPosition, 99), strong: q.get(`${race} ${d}`)?.position === 1 || r.gridPosition === 1, tip: `${name(c, d)}, ${called(race)}: ${r.finishPosition != null ? `P${r.finishPosition}` : (STATUS[r.status] ?? "no place")}${r.gridPosition != null ? ` from P${r.gridPosition}` : ""}, ${fmtCell(r.points, "points")} points${r.fastestLap ? ", fastest lap" : ""}`, node: race } : null; },
      qualifying: (race, d) => { const r = q.get(`${race} ${d}`); return r ? { t: String(r.position), tone: place(r.position, 10), tip: `${name(c, d)}, ${called(race)}: P${r.position}, ${fmtCell(r.bestLapMs ?? null, "lap")}`, node: race } : null; },
      points: (race, d) => { const l = list.filter((r) => r.raceId === race && r.driverId === d); const p = tidy(sum(l.map((r) => r.points))); return l.length ? { t: p ? fmtCell(p, "points") : "", tone: p ? heat(p, 0, 26) : "none", tip: `${name(c, d)}, ${called(race)}: ${fmtCell(p, "points")} points`, node: race } : null; },
      gained: (race, d) => { const r = main.get(`${race} ${d}`); if (r?.finishPosition == null || r.gridPosition == null) return null; const g = r.gridPosition - r.finishPosition; return { t: g > 0 ? `+${g}` : g < 0 ? `−${-g}` : "0", tone: (g <= -5 ? 1 : g < 0 ? 2 : g === 0 ? 3 : g < 5 ? 4 : 5) as Tone, tip: `${name(c, d)}, ${called(race)}: from P${r.gridPosition} to P${r.finishPosition}`, node: race }; },
    };
    const views = Object.entries(GRIDS).filter(([id]) => id !== "qualifying" || q.size).map(([id, [label, legend]]) => ({
      id, label: id === "gained" ? "Gained" : label,
      blocks: [{ is: "matrix" as const, corner: "Driver", cols: heads, rows: order.map((d) => ({ label: brief(c, d), node: d, color: colour(c, d, season) })), cells: order.map((d) => races.map((r) => cell[id](r, d))), legend, note: id === "finish" ? "Bold: started from pole." : undefined }],
    }));
    return { title: `Results grid${reached.title}`, sub: all ? `${order.length} drivers, ${races.length} races` : `${order.length} drivers, ${run(list).length} of ${races.length} rounds run`, href: all ? "/races" : `/seasons/${c.nodes[x.season].id}?tab=results`, controls: reached.controls, refs: refsOf(list), views };
  },
};

const calendar: ScreenDef = {
  id: "calendar", words: ["calendar", "schedule", "rounds"], label: "Calendar", about: "Every round of a season or of the career with winner, pole, weather and safety cars", group: "Championship", season: true, size: "wide", words2: SPANS,
  views: [["table", "Rounds"], ["passing", "Overtakes"], ["neutral", "Safety cars"]],
  has: (c) => ofKind(c, "race").length > 0,
  build(c, x) {
    const reached = reach(c, x, "season", seasonsAll(c));
    const { list, all } = reached;
    // Over the career only the rounds that were run: the rest of the last season says nothing yet.
    const races = all ? byDate(list) : racesOf(c, x.season);
    if (!races.length) return null;
    const called = (r: number) => (all ? c.nodes[r].n : raceName(c, r));
    const win = new Map(list.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => [r.raceId, r]));
    const pole = new Map(until(qualifyingFacts(c), x.until).filter((r) => r.position === 1).map((r) => [r.raceId, r.driverId]));
    const sprintPole = new Map(until(sprintQualifyingFacts(c), x.until).filter((r) => r.position === 1).map((r) => [r.raceId, r.driverId]));
    const sprintWin = new Map(list.filter((r) => r.session === "sprint" && r.finishPosition === 1).map((r) => [r.raceId, r.driverId]));
    const done = races.filter((r) => win.has(r));
    const passes = done.flatMap((r) => { const l = list.filter((q) => q.raceId === r && q.session === "race" && q.overtakes != null); return l.length ? [{ label: called(r), node: r, v: [sum(l.map((q) => q.overtakes!))] }] : []; });
    const cars = done.flatMap((r) => { const a = num(factOf(c, r, "Safety cars")); const b = num(factOf(c, r, "Virtual safety cars")); return a == null && b == null ? [] : [{ label: called(r), node: r, v: [a ?? 0, b ?? 0] }]; });
    return {
      title: all ? "Every race" : `Calendar ${x.year}`, sub: all ? reached.sub : `${done.length} of ${races.length} rounds run`, href: `/races?${reached.query}`, controls: reached.controls, nodes: races,
      views: [
        { id: "table", label: "Rounds", blocks: [table([C("", "int", { tip: "Round" }), C("Race", "node"), C("Date", "date"), C("Circuit", "node"), C("Winner", "node"), C("From", "int", { tip: "Grid place of the winner" }), C("Pole", "node"), C("Sprint", "bool"), ...(sprintPole.size ? [C("Sprint pole", "node", { tip: "First in sprint qualifying" })] : []), ...(sprintWin.size ? [C("Sprint winner", "node")] : []), C("Rain", "bool", { tip: "Rain in the race" }), C("Safety cars", "int")],
          races.map((r, i) => ({ node: r, color: win.has(r) ? (c.nodes[win.get(r)!.teamId]?.c ?? null) : null, v: [i + 1, r, c.nodes[r].t ?? null, circuitOf(c, r), win.get(r)?.driverId ?? -1, win.get(r)?.gridPosition ?? null, pole.get(r) ?? -1, factOf(c, r, "Sprint weekend"), ...(sprintPole.size ? [sprintPole.get(r) ?? -1] : []), ...(sprintWin.size ? [sprintWin.get(r) ?? -1] : []), win.has(r) ? factOf(c, r, "Rain in the race") : null, win.has(r) ? factOf(c, r, "Safety cars") : null] })))] },
        ...(passes.length ? [{ id: "passing", label: "Overtakes", blocks: [{ is: "bars" as const, f: "int" as const, title: "Overtakes in the race, all drivers together", items: passes }] }] : []),
        ...(cars.length ? [{ id: "neutral", label: "Safety cars", blocks: [{ is: "bars" as const, f: "int" as const, title: "Safety cars and virtual safety cars", keys: [{ name: "Safety car" }, { name: "Virtual" }], items: cars }] }] : []),
      ],
    };
  },
};

const race: ScreenDef = {
  id: "race", words: ["race", "classification"], label: "Race weekend", about: "One race: classification, order, qualifying, sprint, pit stops and practice", group: "Championship", takes: { kinds: ["race"], max: 1 },
  views: [["result", "Result"], ["order", "Order"], ["qualifying", "Qualifying"], ["pace", "Pace"], ["stops", "Pit stops"], ["practice", "Practice"], ["sprintquali", "Sprint qualifying"], ["sprint", "Sprint"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const every = until(results(c), x.until);
    const i = x.nodes[0] ?? every.at(-1)?.raceId;
    if (i == null) return null;
    const all = results(c).filter((r) => r.raceId === i);
    const season = all[0]?.seasonId ?? c.nodes[i].up?.find((u) => c.nodes[u].k === "season") ?? -1;
    const siblings = [...racesOf(c, season)].filter((r) => c.touching[r].length > 0);
    const controls = [pickControl(c, "node", "Race", siblings.includes(i) ? siblings : [i, ...siblings], [i])];
    const sort = (l: CoreResult[]) => [...l].sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99) || (b.lapsCompleted ?? 0) - (a.lapsCompleted ?? 0));
    const sprintOrder = sprintQualifyingFacts(c).filter((r) => r.raceId === i);
    const qualified = new Map(sprintOrder.map((r) => [r.driverId, r.position]));
    const cls = (l: CoreResult[], of?: Map<number, number>) => {
      const s = sort(l);
      const first = s[0];
      return table([C("", "text", { tip: "Place" }), C("Driver", "node"), C("Constructor", "node"), of?.size ? C("Qualified", "int", { tip: "Place in sprint qualifying; the save keeps no grid of a sprint" }) : C("Grid"), C("Gained", "int", { signed: true, best: "high", ...(of?.size ? { tip: "Places between sprint qualifying and the finish" } : {}) }), C("Laps"), C("Gap", "text", { tip: "Behind the winner, on the lead lap" }), C("Best lap", "lap", { best: "low" }), C("Points", "points", { bar: true })],
        s.map((r) => ({ node: r.driverId, color: c.nodes[r.teamId]?.c, ref: r.ref, v: [placeText(r), r.driverId, r.teamId, ...((from) => [from, r.finishPosition != null && from != null ? from - r.finishPosition : null])(of?.size ? (of.get(r.driverId) ?? null) : r.gridPosition), r.lapsCompleted ?? null,
          r === first ? fmtCell(r.totalTimeMs ?? null, "time") : r.finishPosition != null && r.totalTimeMs != null && first.totalTimeMs != null && r.lapsCompleted === first.lapsCompleted ? `+${((r.totalTimeMs - first.totalTimeMs) / 1000).toFixed(3)}` : r.finishPosition != null && r.lapsCompleted != null && first.lapsCompleted != null && first.lapsCompleted > r.lapsCompleted ? `+${first.lapsCompleted - r.lapsCompleted} ${first.lapsCompleted - r.lapsCompleted === 1 ? "lap" : "laps"}` : null,
          num(rowsOf(c, "results")[r.ref[1]]?.at("best")), r.points] })));
    };
    const main = sort(all.filter((r) => r.session === "race"));
    const sprint = all.filter((r) => r.session === "sprint");
    const stages = stageFacts(c).filter((r) => r.raceId === i);
    const quali = qualifyingFacts(c).filter((r) => r.raceId === i).sort((a, b) => a.position - b.position);
    const stops = rowsOf(c, "stops").filter((r) => r.link("race") === i);
    const practice = rowsOf(c, "practice").filter((r) => r.link("race") === i);
    const dash = dashes(c, main.map((r) => r.driverId), season);
    const lap = (d: number, stage: number, session: QualifyingSession = "race") => stages.find((s) => s.driverId === d && s.shootout === (session === "sprint") && s.stage === stage)?.lapMs ?? null;
    /** A session by its stages; without them the last lap alone. */
    const session = (l: (QualifyingFact & { ref: RecordRef })[], of: QualifyingSession) => {
      const cut = stagesOf(stages, of).length > 0;
      const Q = of === "sprint" ? "SQ" : "Q";
      return table([C("", "int"), C("Driver", "node"), C("Constructor", "node"), ...(cut ? [1, 2, 3].map((n) => C(`${Q}${n}`, "lap", { best: "low" as const })) : [C("Best lap", "lap", { best: "low" as const })]), C("To the first", "num", { unit: "%", signed: true, tip: "Lap of the last stage against that of the first in the order" })],
        l.map((q) => ({ node: q.driverId, color: c.nodes[q.teamId]?.c, ref: q.ref, v: [q.position, q.driverId, q.teamId, ...(cut ? [1, 2, 3].map((n) => lap(q.driverId, n, of)) : [q.bestLapMs ?? null]), q.bestLapMs != null && l[0].bestLapMs != null ? (q.bestLapMs / l[0].bestLapMs - 1) * 100 : null] })),
        of === "sprint" ? "The order is that of the last stage a driver took part in; the save keeps no list of its own for it." : undefined);
    };
    const best = main.flatMap((r) => { const v = num(rowsOf(c, "results")[r.ref[1]]?.at("best")); return v == null ? [] : [{ r, v }]; }).sort((a, b) => a.v - b.v);
    if (!main.length && !quali.length && !practice.length) return { title: c.nodes[i].n, sub: "Not run yet", href: c.nodes[i].href, controls, views: [{ id: "result", label: "Result", blocks: [{ is: "figures", items: (c.nodes[i].facts ?? []).filter(([, v]) => v != null).map(([l, v, f]) => ({ label: l, value: fmtCell(v, f) })) }] }], nodes: [i] };
    const podium = main.slice(0, 3).map((r, k) => ({ label: ["Winner", "Second", "Third"][k], value: brief(c, r.driverId), sub: name(c, r.teamId), node: r.driverId }));
    const fact = (l: string) => fmtCell(factOf(c, i, l), l.includes("Rain") ? "bool" : "int");
    return {
      title: c.nodes[i].n, sub: [c.nodes[i].d, fmtCell(c.nodes[i].t ?? null, "date"), name(c, circuitOf(c, i))].filter(Boolean).join(", "), href: c.nodes[i].href, controls, nodes: [i], refs: c.touching[i],
      views: [
        ...(main.length ? [{ id: "result", label: "Result", blocks: [{ is: "figures" as const, items: [...podium, { label: "Safety cars", value: fact("Safety cars") }, { label: "Rain", value: fact("Rain in the race") }] }, cls(all.filter((r) => r.session === "race"))] },
          { id: "order", label: "Order", blocks: [{ is: "lines" as const, title: "From the grid to the finish", x: [...(quali.length ? [{ label: "Qualifying", short: "Qualifying" }] : []), { label: "Grid", short: "Grid" }, { label: "Finish", short: "Finish" }], y: { label: "Place", f: "int" as const, places: true }, series: main.map((r, k) => ({ ...thing(c, r.driverId, season), dash: dash[k], v: [...(quali.length ? [quali.find((q) => q.driverId === r.driverId)?.position ?? null] : []), r.gridPosition, r.finishPosition] })), note: "A line that ends early retired or was not classified." }] }] : []),
        ...(quali.length ? [{ id: "qualifying", label: "Qualifying", blocks: [session(quali, "race")] }] : []),
        ...(best.length ? [{ id: "pace", label: "Pace", blocks: [{ is: "bars" as const, f: "num" as const, unit: "%", title: "Best race lap behind the fastest of the race", items: best.map(({ r, v }) => ({ label: brief(c, r.driverId), node: r.driverId, color: c.nodes[r.teamId]?.c, v: [(v / best[0].v - 1) * 100], text: fmtCell(v, "lap") })) }] }] : []),
        ...(stops.length ? [{ id: "stops", label: "Pit stops", blocks: [table([C("Driver", "node"), C("Constructor", "node"), C("Stop"), C("In lap"), C("Stationary", "sec", { best: "low", bar: true }), C("Lost to an incident", "sec")],
          [...stops].sort((a, b) => (num(a.at("duration")) ?? 0) - (num(b.at("duration")) ?? 0)).map((r) => ({ node: r.link("driver"), color: c.nodes[r.link("team")]?.c, ref: r.ref, v: [r.link("driver"), r.link("team"), r.at("stop"), r.at("lap"), r.at("duration"), r.at("delay") || null] })))] }] : []),
        ...(practice.length ? [{ id: "practice", label: "Practice", blocks: [(() => {
          const by = [...Map.groupBy(practice, (r) => r.link("driver"))].map(([d, l]) => { const t = (n: number) => num(l.find((r) => r.at("session") === n)?.at("lap")); const laps = [t(1), t(2), t(3)]; const got = laps.filter((v): v is number => v != null); return { d, l, laps, best: got.length ? Math.min(...got) : null }; }).sort((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity));
          const n = Math.max(...practice.map((r) => num(r.at("session")) ?? 0));
          return table([C("Driver", "node"), C("Constructor", "node"), ...[1, 2, 3].slice(0, n).map((k) => C(`FP${k}`, "lap", { best: "low" as const })), C("Laps", "int", { best: "high" })], by.map((r) => ({ node: r.d, color: c.nodes[r.l[0].link("team")]?.c, v: [r.d, r.l[0].link("team"), ...r.laps.slice(0, n), sum(r.l.map((q) => num(q.at("laps")) ?? 0))] })));
        })()] }] : []),
        ...(sprintOrder.length ? [{ id: "sprintquali", label: "Sprint qualifying", blocks: [session(sprintOrder, "sprint")] }] : []),
        ...(sprint.length ? [{ id: "sprint", label: "Sprint", blocks: [cls(sprint, qualified)] }] : []),
      ],
    };
  },
};

/** Share of the sessions in which the last stage was reached. */
const share = ([a, b, z]: readonly [number, number, number]) => (a + b + z ? z / (a + b + z) : null);
const qualifying: ScreenDef = {
  id: "qualifying", words: ["qualifying pace", "qualifying"], label: "Qualifying", about: "Gaps to pole, to the stage best and to the teammate, also of sprint qualifying", group: "Analysis", season: true,
  words2: { ...SPANS, sprint: ["session", "sprint"], "sprint qualifying": ["session", "sprint"] },
  views: [["table", "Table"], ["gaps", "Gap to pole"], ["mates", "Teammates"], ["stages", "Stages"]],
  has: (c) => qualifyingFacts(c).length > 0,
  build(c, x) {
    const known = seasonsRun(c).filter((s) => qualifyingFacts(c).some((r) => r.seasonId === s));
    const reached = reach(c, x, "season", known);
    const { holds, season } = reached;
    const sprints = until(sprintQualifyingFacts(c), x.until).filter((r) => holds(r.seasonId));
    const of: QualifyingSession = x.opt("session") === "sprint" && sprints.length ? "sprint" : "race";
    const q: (QualifyingFact & { ref: RecordRef; day: number })[] = of === "sprint" ? sprints : until(qualifyingFacts(c), x.until).filter((r) => holds(r.seasonId));
    if (!q.length) return null;
    const Q = of === "sprint" ? "SQ" : "Q";
    // From here on only one of the two sessions is in hand, so that the rest need not tell them apart.
    const st = stagesOf(until(stageFacts(c), x.until).filter((r) => holds(r.seasonId)), of);
    const drivers = [...new Set(q.map((r) => r.driverId))];
    const mateOf = (d: number) => { const own = st.filter((s) => s.driverId === d); const n = new Map<number, number>(); for (const s of own) for (const m of st) if (m.raceId === s.raceId && m.teamId === s.teamId && m.driverId !== d) n.set(m.driverId, (n.get(m.driverId) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1; };
    const rows = drivers.map((d) => { const mate = mateOf(d); const gaps = mate >= 0 ? teammateGaps(d, mate, st, of) : []; return { d, mate, place: mean(q.filter((r) => r.driverId === d).map((r) => r.position)), poles: q.filter((r) => r.driverId === d && r.position === 1).length, pole: medianGap(poleGaps(d, q)), stage: medianGap(stageGaps(d, st, of)), gap: medianGap(gaps), won: gaps.filter((g) => g.gapPct < 0).length, of: gaps.length, q3: share(stageRates(d, st, of)) }; }).sort((a, b) => (a.place ?? 99) - (b.place ?? 99));
    const races = [...new Set(q.map((r) => r.raceId))].sort((a, b) => (c.nodes[a].t ?? "").localeCompare(c.nodes[b].t ?? ""));
    const dash = dashes(c, rows.map((r) => r.d), season);
    const axis = roundAxis(c, races);
    return {
      title: `${of === "sprint" ? "Sprint qualifying" : "Qualifying"}${reached.title}`, sub: `${races.length} ${races.length === 1 ? "session" : "sessions"} stored`, href: `/qualifying?${reached.query}${of === "sprint" ? "&session=sprint" : ""}`,
      controls: [...reached.controls, ...(sprints.length ? [{ id: "session", label: "Session", value: of, options: [["race", "Qualifying"], ["sprint", "Sprint qualifying"]] as [string, string][] }] : [])], refs: refsOf(q),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Driver", "node"), C("Constructor", "node"), C("Average place", "num", { best: "low" }), C(of === "sprint" ? "First" : "Poles", "int", { best: "high" }), C("To pole", "num", { unit: "%", best: "low", tip: "Median gap, from three sessions on" }), C("To stage best", "num", { unit: "%", best: "low", tip: "Median gap to the best lap of the same stage" }), C("Teammate", "node"), C("Ahead", "text", { tip: "Sessions ahead of the teammate" }), C("To teammate", "num", { unit: "%", signed: true, tip: "Median; below zero is faster" }), C(`Reached ${Q}3`, "share")],
          rows.map((r) => ({ node: r.d, color: colour(c, r.d, season), v: [r.d, teamOf(c, r.d, season), r.place, r.poles, r.pole, r.stage, r.mate, r.of ? `${r.won} of ${r.of}` : null, r.gap, st.length ? r.q3 : null] })))] },
        { id: "gaps", label: "Gap to pole", blocks: [{ is: "lines", x: axis, y: { label: "Behind the pole lap", f: "num", unit: "%", places: true }, series: rows.map((r, i) => { return { ...thing(c, r.d, season), dash: dash[i], quiet: i >= 5, v: races.map((race) => poleGaps(r.d, q.filter((v) => v.raceId === race))[0]?.gapPct ?? null) }; }) }] },
        { id: "mates", label: "Teammates", blocks: [{ is: "bars", f: "num", unit: "%", signed: true, title: "Median gap to the teammate; to the left is faster", items: rows.filter((r) => r.gap != null).sort((a, b) => a.gap! - b.gap!).map((r) => ({ label: brief(c, r.d), node: r.d, color: colour(c, r.d, season), v: [r.gap!], text: `against ${brief(c, r.mate)}, ahead ${r.won} of ${r.of}` })) }] },
        ...(st.length ? [{ id: "stages", label: "Stages", blocks: [{ is: "bars" as const, f: "int" as const, title: "Sessions by the last stage reached", keys: [{ name: `${Q}3` }, { name: `${Q}2` }, { name: `${Q}1` }], items: rows.map((r) => { const last = [...Map.groupBy(st.filter((s) => s.driverId === r.d), (s) => s.raceId).values()].map((l) => Math.max(...l.map((s) => s.stage))); return { label: brief(c, r.d), node: r.d, color: colour(c, r.d, season), v: [3, 2, 1].map((n) => last.filter((s) => s === n).length) }; }) }] }] : []),
      ],
    };
  },
};

const reliability: ScreenDef = {
  id: "reliability", words: ["reliability"], label: "Reliability", about: "Retirements, power units used and condition of the parts", group: "Analysis", season: true, words2: SPANS,
  views: [["table", "Table"], ["races", "By race"], ["parts", "Condition"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const reached = reach(c, x, "season");
    const list = reached.list.filter((r) => r.session === "race" && r.status !== "dns");
    if (!list.length) return null;
    const teams = [...new Set(list.map((r) => r.teamId))];
    const units = reached.all ? [] : until(rowsOf(c, "units").map((r) => ({ ...r, day: r.day ?? 0 })), x.until).filter((r) => c.nodes[r.link("race")]?.up?.includes(x.season));
    const most = (t: number, k: string) => { const v = units.filter((u) => u.link("team") === t).map((u) => num(u.at(k)) ?? 0); return v.length ? Math.max(...v) : null; };
    const rows = teams.map((t) => { const l = list.filter((r) => r.teamId === t); const out = l.filter((r) => r.status === "dnf").length; return { t, starts: l.length, out }; }).sort((a, b) => a.out / a.starts - b.out / b.starts || b.starts - a.starts);
    const races = reached.all ? byDate(list) : run(list);
    const fitted = rowsOf(c, "fitted");
    const parts = [...new Set(fitted.map((r) => String(r.at("part"))))];
    const cars = teams.flatMap((t) => [1, 2].filter((n) => fitted.some((r) => r.link("team") === t && r.at("car") === n)).map((n) => ({ t, n })));
    return {
      title: `Reliability${reached.title}`, sub: `${rows.reduce((a, r) => a + r.out, 0)} retirements in ${list.length} starts. The save does not record why a car retired`, href: `/reliability?${reached.query}`, controls: reached.controls, refs: refsOf(list.filter((r) => r.status === "dnf")),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Constructor", "node"), C("Starts"), C("Retired", "int", { best: "low", bar: true }), C("Rate", "share"), ...(units.length ? [C("Engines", "int", { tip: "Most used by one car this season" }), C("ERS"), C("Gearboxes")] : [])], rows.map((r) => ({ node: r.t, color: c.nodes[r.t].c, v: [r.t, r.starts, r.out, r.out / r.starts, ...(units.length ? [most(r.t, "engines"), most(r.t, "ers"), most(r.t, "gearboxes")] : [])] })))] },
        { id: "races", label: "By race", blocks: [{ is: "bars", f: "int", title: "Retirements in each race", items: races.map((r) => ({ label: reached.all ? c.nodes[r].n : raceName(c, r), node: r, v: [list.filter((q) => q.raceId === r && q.status === "dnf").length], text: list.filter((q) => q.raceId === r && q.status === "dnf").map((q) => brief(c, q.driverId)).join(", ") })) }] },
        ...(cars.length ? [{ id: "parts", label: "Condition", blocks: [{ is: "matrix" as const, corner: "Car", cols: parts.map((p) => ({ label: p, short: p })), rows: cars.map(({ t, n }) => ({ label: `${name(c, t)} ${n}`, node: t, color: c.nodes[t].c })), cells: cars.map(({ t, n }) => parts.map((p): MatrixCell | null => { const r = fitted.find((q) => q.link("team") === t && q.at("car") === n && q.at("part") === p); const v = num(r?.at("condition")); return v == null ? null : { t: `${Math.round(v * 100)}`, tone: heat(v, 0, 1), tip: `${name(c, t)}, car ${n}, ${p.toLowerCase()}: ${Math.round(v * 100)}%${r!.at("fault") ? `, ${r!.at("fault")} fault` : ""}`, node: r!.link("design") }; })), legend: [[1, "Worn"], [5, "New"]] as [Tone, string][], note: "Per cent, at the date of the save." }] }] : []),
      ],
    };
  },
};

const pits: ScreenDef = {
  id: "pit", words: ["pit crews", "pit crew", "pitlane", "pit lane"], label: "Pit crews", about: "Usual stop, spread, phases of a stop and the crew ratings", group: "Operations", season: true, words2: SPANS,
  views: [["table", "Crews"], ["spread", "Spread"], ["phases", "Phases"], ["fastest", "Fastest"], ["ratings", "Ratings"]],
  has: (c) => rowsOf(c, "stops").length > 0,
  build(c, x) {
    const known = seasonsRun(c).filter((s) => rowsOf(c, "stops").some((r) => c.nodes[r.link("race")]?.up?.includes(s)));
    const reached = reach(c, x, "season", known);
    const mine = <T extends { day: number | null; link: (k: "race") => number }>(l: T[]) => l.filter((r) => c.nodes[r.link("race")]?.up?.some(reached.holds) && (r.day ?? 0) <= x.until);
    const stops = mine(rowsOf(c, "stops"));
    if (!stops.length) return null;
    const stages = mine(rowsOf(c, "stopstages"));
    const winged = new Set(stages.filter((r) => /wing replacement/i.test(String(r.at("stage"))) && (num(r.at("duration")) ?? 0) > 0).map((r) => `${r.link("driver")} ${r.link("race")} ${r.at("stop")}`));
    const facts: (PitStopFact & { r: (typeof stops)[number] })[] = stops.map((r) => ({ r, teamId: r.link("team"), driverId: r.link("driver"), raceId: r.link("race"), durationMs: num(r.at("duration")) ?? 0, incidentDelayMs: num(r.at("delay")) ?? 0, wingChange: winged.has(`${r.link("driver")} ${r.link("race")} ${r.at("stop")}`) }));
    const crews = pitStopSummary(facts);
    const phases = [...new Set(stages.map((r) => String(r.at("stage"))))].filter((p) => !/wing/i.test(p));
    const crew = rowsOf(c, "crew");
    const skills = [...new Set(crew.map((r) => String(r.at("rating"))))];
    const teams = crews.map((r) => r.teamId);
    const clean = (t: number) => facts.filter((f) => f.teamId === t && !f.incidentDelayMs && !f.wingChange);
    return {
      title: `Pit crews${reached.title}`, sub: `${stops.length} stops in ${new Set(stops.map((r) => r.link("race"))).size} races`, href: `/paddock/pit-stops?${reached.query}`, controls: reached.controls, refs: stops.map((r) => r.ref),
      views: [
        { id: "table", label: "Crews", blocks: [table([C("Constructor", "node"), C("Usual stop", "sec", { best: "low", tip: "Median of the stops without an incident or a wing change" }), C("Fastest", "sec", { best: "low" }), C("Spread", "sec", { best: "low", tip: "Middle half of the clean stops" }), C("Stops"), C("Incidents", "int", { best: "low" }), C("Lost a stop", "sec", { tip: "Incident time spread over all stops" })], crews.map((r) => ({ node: r.teamId, color: c.nodes[r.teamId].c, v: [r.teamId, r.medianCleanMs, r.fastestMs, r.iqrCleanMs, r.stops, r.incidents, r.lostPerStopMs || null] })))] },
        { id: "spread", label: "Spread", blocks: [{ is: "spread", y: { label: "Stationary", f: "sec" }, items: teams.map((t) => ({ label: name(c, t), node: t, color: c.nodes[t].c, v: clean(t).map((f) => ({ v: f.durationMs, tip: `${brief(c, f.driverId)}, ${raceName(c, f.raceId)}: ${fmtCell(f.durationMs, "sec")}` })) })), note: "Stops without an incident or a wing change. Box: the middle half; line: the median." }] },
        ...(phases.length ? [{ id: "phases", label: "Phases", blocks: [{ is: "bars" as const, f: "sec" as const, title: "Median time of each phase, clean stops", keys: phases.map((p) => ({ name: p })), items: teams.map((t) => { const ok = new Set(clean(t).map((f) => `${f.driverId} ${f.raceId} ${f.r.at("stop")}`)); return { label: name(c, t), node: t, color: c.nodes[t].c, v: phases.map((p) => median(stages.filter((r) => r.link("team") === t && r.at("stage") === p && ok.has(`${r.link("driver")} ${r.link("race")} ${r.at("stop")}`)).map((r) => num(r.at("duration")) ?? 0)) ?? 0) }; }), note: "Phases overlap in a real stop, so their sum is not the time of the stop." }] }] : []),
        { id: "fastest", label: "Fastest", blocks: [table([C("Constructor", "node"), C("Driver", "node"), C("Race", "node"), C("Stop"), C("Lap"), C("Stationary", "sec", { best: "low", bar: true }), C("Lost", "sec")], [...facts].sort((a, b) => a.durationMs - b.durationMs).map((f) => ({ node: f.teamId, color: c.nodes[f.teamId].c, ref: f.r.ref, v: [f.teamId, f.driverId, f.raceId, f.r.at("stop"), f.r.at("lap"), f.durationMs, f.incidentDelayMs || null] })))] },
        ...(crew.length ? [{ id: "ratings", label: "Ratings", blocks: [{ is: "matrix" as const, corner: "Constructor", cols: skills.map((s) => ({ label: s, short: s })), rows: teams.map((t) => ({ label: name(c, t), node: t, color: c.nodes[t].c })), cells: teams.map((t) => skills.map((s): MatrixCell | null => { const v = num(crew.find((r) => r.link("team") === t && r.at("rating") === s)?.at("value")); const all = crew.filter((r) => r.at("rating") === s).map((r) => num(r.at("value")) ?? 0); return v == null ? null : { t: String(Math.round(v)), tone: heat(v, Math.min(...all), Math.max(...all)), tip: `${name(c, t)}, ${s.toLowerCase()}: ${fmtNumber(v, 1)}`, node: t }; })), legend: [[1, "Lowest"], [5, "Highest"]] as [Tone, string][], note: "Stored ratings at the date of the save. Shade: within the column." }] }] : []),
      ],
    };
  },
};

const PARAM_WORDS = Object.fromEntries(PARAMETERS.flatMap((p) => [[p.label.toLowerCase(), ["m", p.id] as [string, string]]]));
const analysis: ScreenDef = {
  id: "analysis", words: ["analysis", "course"], label: "Analysis", about: "Any measure, race by race, for up to eight drivers", group: "Analysis", season: true, size: "wide", takes: { kinds: ["driver"], max: 8 }, words2: { ...SPANS, ...PARAM_WORDS },
  views: [["course", "Course"], ["spread", "Spread"], ["table", "Table"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const reached = reach(c, x, "season");
    const { list, season } = reached;
    if (!list.length) return null;
    const one = (s: number) => once(c, `channels ${s} ${x.until === Infinity ? "" : list.length}`, () => buildChannels(list.filter((r) => r.seasonId === s), until(qualifyingFacts(c), x.until).filter((r) => r.seasonId === s), until(stageFacts(c), x.until).filter((r) => r.seasonId === s)));
    const ran = reached.seasons.filter((s) => list.some((r) => r.seasonId === s));
    const ch = ran.length > 1 ? joinChannels(ran.map(one)) : one(ran[0]);
    const p = PARAMETERS.find((q) => q.id === (x.opt("m") as ParameterId)) ?? PARAMETERS.find((q) => q.id === "points_cum")!;
    const order = driverStandings(list).map((r) => r.key);
    const asked = x.nodes.filter((n) => order.includes(n));
    const chosen = asked.length ? asked : order.slice(0, 4);
    const races = ran.flatMap((s) => { const own = list.filter((r) => r.seasonId === s); const rounds = new Set(one(s).rounds); return run(own).filter((r) => rounds.has(own.find((q) => q.raceId === r)!.round)); });
    const f = p.unit === "pts" ? ("points" as const) : p.decimals ? ("num" as const) : ("int" as const);
    const unit = p.unit === "%" ? "%" : undefined;
    const dash = dashes(c, chosen, season);
    const vals = (d: number) => ch.channels[p.id][d] ?? [];
    const places = p.unit === "pos" || (p.better === "low" && p.unit === "%") || p.id === "gap_leader";
    const some = (l: (number | null)[]) => l.filter((v): v is number => v != null);
    // A running sum has no middle and no lowest value worth reading: only what it came to.
    const running = p.id === "points_cum";
    const ends = (d: number) => ran.map((s) => vals(d).filter((v, i) => v != null && seasonOf(c, races[i]) === s).at(-1) ?? null);
    return {
      title: `${p.label}${reached.title}`, sub: p.formula, href: `/analysis?${reached.query}`, refs: refsOf(list.filter((r) => chosen.includes(r.driverId))), nodes: chosen,
      controls: [...reached.controls, { id: "m", label: "Measure", value: p.id, options: PARAMETERS.filter((q) => order.some((d) => ch.channels[q.id][d]?.some((v) => v != null))).map((q): [string, string] => [q.id, q.label]) }, pickControl(c, "node", "Drivers", order, chosen, 8)],
      views: [
        { id: "course", label: "Course", blocks: [{ is: "lines", x: roundAxis(c, races), y: { label: p.label, f, unit, places }, series: chosen.map((d, i) => ({ ...thing(c, d, season), dash: dash[i], v: vals(d) })) }] },
        ...(running ? [] : [{ id: "spread", label: "Spread", blocks: [{ is: "spread" as const, y: { label: p.label, f, unit, places }, items: chosen.map((d) => ({ label: brief(c, d), node: d, color: colour(c, d, season), v: vals(d).flatMap((v, i) => (v == null ? [] : [{ v, tip: `${reached.all ? c.nodes[races[i]].n : raceName(c, races[i])}: ${fmtCell(v, f)}${unit ? ` ${unit}` : ""}` }])) })) }] }]),
        { id: "table", label: "Table", blocks: [running ? table([C("Driver", "node"), C("Races"), ...ran.map((s) => C(yearOf(c, s), f, { best: "high" })), ...(ran.length > 1 ? [C("Together", f, { best: "high", bar: true })] : [])], (asked.length ? chosen : order).map((d) => { const own = ends(d); return { node: d, color: colour(c, d, season), v: [d, some(vals(d)).length, ...own, ...(ran.length > 1 ? [tidy(sum(some(own)))] : [])] }; })) : table([C("Driver", "node"), C("Races"), C("Lowest", f, { unit }), C("Median", "num", { unit, best: p.better }), C("Mean", "num", { unit }), C("Highest", f, { unit }), C("Last", f, { unit })], (asked.length ? chosen : order).map((d) => { const v = some(vals(d)); return { node: d, color: colour(c, d, season), v: [d, v.length, v.length ? Math.min(...v) : null, median(v), mean(v), v.length ? Math.max(...v) : null, v.at(-1) ?? null] }; }))] },
      ],
    };
  },
};

const mates: ScreenDef = {
  id: "teammates", words: ["teammates", "team mates", "duels"], label: "Teammates", about: "Head to head inside every constructor", group: "Analysis", season: true, words2: SPANS,
  views: [["table", "Table"], ["share", "Points share"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const reached = reach(c, x, "season");
    const { list } = reached;
    if (!list.length) return null;
    const q = until(qualifyingFacts(c), x.until).filter((r) => reached.holds(r.seasonId));
    const pairs = constructorStandings(list).flatMap(({ key: t }) => {
      const by = [...Map.groupBy(list.filter((r) => r.teamId === t && r.session === "race"), (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length).slice(0, 2).map(([d]) => d);
      return by.length === 2 ? [{ t, a: by[0], b: by[1], h: headToHead(by[0], by[1], list.filter((r) => r.teamId === t), q.filter((r) => r.teamId === t)) }] : [];
    }).map((p) => ({ ...p, pa: tidy(sum(list.filter((r) => r.teamId === p.t && r.driverId === p.a).map((r) => r.points))), pb: tidy(sum(list.filter((r) => r.teamId === p.t && r.driverId === p.b).map((r) => r.points))) })).map((p) => (p.pb > p.pa ? { ...p, a: p.b, b: p.a, pa: p.pb, pb: p.pa, flip: true } : { ...p, flip: false }));
    const duel = (p: (typeof pairs)[number], k: "race" | "qualifying") => { const [a, b] = k === "race" ? p.h.raceAhead : p.h.qualifyingAhead; return a + b ? (p.flip ? `${b} : ${a}` : `${a} : ${b}`) : null; };
    return {
      title: `Teammates${reached.title}`, sub: `The two drivers who started most for each constructor${reached.all ? ", every season" : ""}`, href: `/compare/drivers?${reached.query}`, controls: reached.controls, refs: refsOf(list), nodes: pairs.flatMap((p) => [p.a, p.b]),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Constructor", "node"), C("Ahead on points", "node"), C("Points", "points"), C("Races", "text", { tip: "Who was ahead; a classified finish beats a retirement" }), C("Qualifying", "text", { tip: "Sessions of both for this constructor, where qualifying is stored: who was ahead" }), C("Points", "points"), C("Behind", "node")], pairs.map((p) => ({ node: p.t, color: c.nodes[p.t].c, v: [p.t, p.a, p.pa, duel(p, "race"), duel(p, "qualifying"), p.pb, p.b] })))] },
        { id: "share", label: "Points share", blocks: [{ is: "bars", f: "points", title: "Points of the two drivers", keys: [{ name: "Ahead" }, { name: "Behind" }], items: pairs.map((p) => ({ label: name(c, p.t), node: p.t, color: c.nodes[p.t].c, v: [p.pa, p.pb], text: `${brief(c, p.a)} ${fmtCell(p.pa, "points")}, ${brief(c, p.b)} ${fmtCell(p.pb, "points")}` })) }] },
      ],
    };
  },
};

const targets: ScreenDef = {
  id: "targets", words: ["sponsor targets", "targets"], label: "Sponsor targets", about: "What the race sponsor asked for, and what came of it", group: "Analysis", season: true, words2: SPANS,
  views: [["table", "Table"], ["margin", "Margin"]],
  has: (c) => results(c).some((r) => r.targetPosition != null) || rowsOf(c, "results").some((r) => r.at("target") != null),
  build(c, x) {
    const reached = reach(c, x, "season");
    const { season } = reached;
    const list = reached.list.map((r) => ({ ...r, targetPosition: num(rowsOf(c, "results")[r.ref[1]].at("target")), targetMet: rowsOf(c, "results")[r.ref[1]].at("met") as boolean | null }));
    const rows = driverStandings(list).flatMap(({ key }) => { const t = sponsorTargets(key, list); return t ? [{ d: key, ...t }] : []; }).sort((a, b) => b.rate.rate - a.rate.rate || b.rate.n - a.rate.n);
    if (!rows.length) return { title: `Sponsor targets${reached.title}`, sub: `No figure yet: it takes ${TARGET_MIN} races of a driver with a target and its outcome.`, controls: reached.controls, views: [] };
    return {
      title: `Sponsor targets${reached.title}`, sub: "The difficulty is chosen for each race, so targets are not equally hard", controls: reached.controls, refs: refsOf(list), nodes: rows.slice(0, 3).map((r) => r.d),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Driver", "node"), C("Constructor", "node"), C("Met"), C("Of"), C("Rate", "share", { best: "high", bar: true }), C("Against the target", "num", { signed: true, unit: "places", tip: "Median of target minus finish in classified races; above zero is better than asked" })], rows.map((r) => ({ node: r.d, color: colour(c, r.d, season), v: [r.d, teamOf(c, r.d, season), r.rate.k, r.rate.n, r.rate.rate, r.places] })))] },
        { id: "margin", label: "Margin", blocks: [{ is: "bars", f: "num", signed: true, unit: "places", title: "Median of target minus finishing place", items: rows.filter((r) => r.places != null).sort((a, b) => b.places! - a.places!).map((r) => ({ label: brief(c, r.d), node: r.d, color: colour(c, r.d, season), v: [r.places!] })) }] },
      ],
    };
  },
};

const circuits: ScreenDef = {
  id: "circuits", words: ["circuits", "circuit guide"], label: "Circuits", about: "Every circuit with its races in the career and who won them", group: "Championship",
  views: [["table", "Table"], ["winners", "Winners"]],
  has: (c) => ofKind(c, "circuit").length > 0,
  build(c, x) {
    const wins = until(results(c), x.until).filter((r) => r.session === "race" && r.finishPosition === 1);
    const list = ofKind(c, "circuit").map((n) => { const l = wins.filter((r) => circuitOf(c, r.raceId) === n); const by = [...Map.groupBy(l, (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length); return { n, l, by }; }).filter((r) => c.below[r.n].length).sort((a, b) => b.l.length - a.l.length || name(c, a.n).localeCompare(name(c, b.n)));
    const years = seasonsRun(c);
    return {
      title: "Circuits", sub: `${list.length} circuits on the calendars of the career`, href: "/races", nodes: list.map((r) => r.n),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Circuit", "node"), C("Country", "text"), C("Type", "text"), C("Laps"), C("Length", "num", { unit: "km" }), C("Races", "int", { tip: "Run in this career" }), C("Most wins", "node"), C("Wins", "int"), C("Won from pole", "text", { tip: "Races won from the first place of the grid" }), C("Last winner", "node")], list.map((r) => ({ node: r.n, v: [r.n, c.nodes[r.n].d ?? null, factOf(c, r.n, "Type"), factOf(c, r.n, "Race laps"), factOf(c, r.n, "Length in km"), r.l.length, r.by[0]?.[0] ?? -1, r.by[0]?.[1].length ?? null, r.l.length ? `${r.l.filter((q) => q.gridPosition === 1).length} of ${r.l.length}` : null, r.l.at(-1)?.driverId ?? -1] })))] },
        { id: "winners", label: "Winners", blocks: [{ is: "matrix", corner: "Circuit", cols: years.map((s) => ({ label: c.nodes[s].n, short: yearOf(c, s), node: s })), rows: list.filter((r) => r.l.length).map((r) => ({ label: name(c, r.n), node: r.n })), cells: list.filter((r) => r.l.length).map((r) => years.map((s): MatrixCell | null => { const w = r.l.filter((q) => q.seasonId === s); return w.length ? { t: [...new Set(w.map((q) => brief(c, q.driverId)))].join(", "), tone: "none", tip: w.map((q) => `${c.nodes[q.raceId].n}: ${name(c, q.driverId)}, ${name(c, q.teamId)}`).join("; "), node: w[0].driverId } : null; })) }] },
      ],
    };
  },
};

export const statsOf = (c: Core, d: number, season = -1, day = Infinity) => computeDriverStats(d, until(results(c), day).filter((r) => season < 0 || r.seasonId === season), until(qualifyingFacts(c), day).filter((r) => season < 0 || r.seasonId === season));
export const racersOf = (c: Core) => raced(c, "driver");
export const TRACK: ScreenDef[] = [standings, grid, calendar, race, circuits, qualifying, analysis, mates, reliability, targets, pits];
