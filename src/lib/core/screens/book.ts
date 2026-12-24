import { attempts, circuitCharacter, HALF_MIN, rivalries, seasonHalves, weekendFeats, winningMargins, type Rivalry } from "@/lib/analytics/records";
import { type Count } from "@/lib/analytics/earlier";
import { classified, raceOrderChange } from "@/lib/analytics/patterns";
import { driverStandings } from "@/lib/analytics/standings";
import { mean, median } from "@/lib/analytics/statistics";
import { earlier, kindOf, PLUS, polesIn, REACH, reachOf, tallyCells, tallyOf, titleSeasons, type Kind, reachWords, sourceOf } from "../earlier";
import { circuitOf, finished, once, results, standings, type CoreResult } from "../facts";
import { fmtCell, ofKind, type Core } from "../model";
import type { Cell } from "../types";
import { brief, C, code, colour, heat, name, num, raced, reach, rowsOf, seasonControl, seasonsRun, SPANS, sum, table, thing, tidy, until, yearOf } from "./base";
import { titleOf } from "./patterns";
import type { Block, Control, Ctx, MatrixCell, Row, ScreenDef, View } from "./types";

/** The record book and what else can be read from many races at once. The rules stand in `lib/analytics/records.ts`. */
const KINDS: Record<string, [string, string]> = { constructors: ["of", "teams"], teams: ["of", "teams"], drivers: ["of", "drivers"] };
const wanted = (x: Ctx): Kind => (x.opt("of") === "teams" ? "team" : "driver");
const kindControl = (k: Kind, only?: string[]): Control => ({ id: "of", label: "Counted for", value: k === "team" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]], ...(only ? { only } : {}) });
const mainOf = (l: CoreResult[]) => l.filter((r) => r.session === "race");
const started = (l: CoreResult[]) => l.filter((r) => r.session === "race" && r.status !== "dns");
const ran = (c: Core) => results(c).length > 0;
const r2 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 100) / 100);
const share = (v: number | null | undefined) => (v == null ? null : Math.round(v * 1000) / 1000);
const HEAD: Record<Count, string> = { starts: "Starts", wins: "Wins", podiums: "Podiums", poles: "Poles", fastestLaps: "Fastest laps", points: "Points", titles: "Titles" };
const ORDER: Count[] = ["titles", "wins", "podiums", "poles", "fastestLaps", "points", "starts"];

type Record_ = { what: string; who: number; value: string; at: number; ref?: CoreResult["ref"]; color?: string | null };
/** One line for each record, held by the first who reached it; the window says so. */
function oneRace(c: Core, l: CoreResult[]): Record_[] {
  const main = started(l);
  const out: Record_[] = [];
  const top = <T,>(list: T[], v: (x: T) => number, low = false) => [...list].sort((a, b) => (low ? v(a) - v(b) : v(b) - v(a)))[0];
  const add = (what: string, r: CoreResult | undefined, value: (r: CoreResult) => string) => { if (r) out.push({ what, who: r.driverId, value: value(r), at: r.raceId, ref: r.ref, color: c.nodes[r.teamId]?.c }); };
  const margins = winningMargins(l);
  const [big, close] = [top(margins, (m) => m.ms), top(margins, (m) => m.ms, true)];
  const won = (raceId: number) => main.find((r) => r.raceId === raceId && r.finishPosition === 1 && classified(r));
  if (big) add("Biggest winning margin", won(big.raceId), () => `${fmtCell(big.ms, "sec")} ahead of ${brief(c, big.second)}`);
  if (close) add("Closest finish", won(close.raceId), () => `${fmtCell(close.ms, "sec")} ahead of ${brief(c, close.second)}`);
  const moved = main.filter((r) => classified(r) && r.gridPosition != null).map((r) => ({ r, g: r.gridPosition! - r.finishPosition! }));
  const up = top(moved, (m) => m.g);
  const down = top(moved, (m) => m.g, true);
  if (up?.g > 0) add("Most places gained", up.r, (r) => `${up.g}, from P${r.gridPosition} to P${r.finishPosition}`);
  if (down?.g < 0) add("Most places lost and still classified", down.r, (r) => `${-down.g}, from P${r.gridPosition} to P${r.finishPosition}`);
  const wins = main.filter((r) => classified(r) && r.finishPosition === 1 && r.gridPosition != null);
  const back = top(wins, (r) => r.gridPosition!);
  if (back && back.gridPosition! > 1) add("Win from furthest back", back, (r) => `P${r.gridPosition}`);
  const podium = top(main.filter((r) => classified(r) && r.finishPosition! <= 3 && r.gridPosition != null), (r) => r.gridPosition!);
  if (podium && podium.gridPosition! > 3) add("Podium from furthest back", podium, (r) => `P${r.gridPosition} to P${r.finishPosition}`);
  const weekend = top([...Map.groupBy(l, (r) => `${r.raceId} ${r.driverId}`).values()], (g) => sum(g.map((r) => r.points)));
  if (weekend) add("Most points in a weekend", weekend.at(-1), () => fmtCell(sum(weekend.map((r) => r.points)), "points"));
  const passed = top(main.filter((r) => r.overtakes != null), (r) => r.overtakes!);
  if (passed?.overtakes) add("Most overtakes in a race", passed, (r) => String(r.overtakes));
  const races = [...Map.groupBy(main, (r) => r.raceId)];
  const out_ = top(races.map(([id, g]) => ({ id, n: g.filter((r) => r.status === "dnf").length, of: g.length })), (r) => r.n);
  if (out_?.n) out.push({ what: "Most retirements", who: -1, value: `${out_.n} of ${out_.of} cars`, at: out_.id });
  const mixed = top(races.flatMap(([id, g]) => { const v = raceOrderChange(g); return v == null ? [] : [{ id, v }]; }), (r) => r.v);
  if (mixed) out.push({ what: "Order turned around the most", who: -1, value: `${Math.round(mixed.v * 100)}% of the pairs of cars`, at: mixed.id });
  return out;
}
/** Records of whole seasons that are over. */
function oneSeason(c: Core, day: number): Record_[] {
  const over = seasonsRun(c).filter((s) => finished(c, s, day));
  const t = over.flatMap((s) => { const [a, b] = standings(c, s); const h = titleOf(c, s, "driver"); return a && b ? [{ s, a, b, gap: tidy(a.points - b.points), h, races: c.below[s].filter((n) => c.nodes[n].k === "race").length }] : []; });
  if (!t.length) return [];
  const [far, near] = [[...t].sort((x, y) => y.gap - x.gap)[0], [...t].sort((x, y) => x.gap - y.gap)[0]];
  const early = t.filter((x) => x.h?.clinchRound != null).sort((x, y) => (y.races - y.h!.clinchRound!) - (x.races - x.h!.clinchRound!))[0];
  const line = (what: string, x: (typeof t)[number], value: string): Record_ => ({ what, who: x.a.key, value, at: x.s, color: colour(c, x.a.key, x.s) });
  return [
    line("Title by the most points", far, `${fmtCell(far.gap, "points")} ahead of ${brief(c, far.b.key)}`),
    ...(t.length > 1 ? [line("Title by the fewest points", near, `${fmtCell(near.gap, "points")} ahead of ${brief(c, near.b.key)}`)] : []),
    ...(early && early.races > early.h!.clinchRound! ? [line("Title decided the earliest", early, `After round ${early.h!.clinchRound} of ${early.races}`)] : []),
  ];
}

const book: ScreenDef = {
  id: "book", words: ["record book", "all records", "hall of fame"], label: "Record book", about: "Most titles, wins, podiums and poles, the best seasons, and the records of a single race", group: "Records", size: "wide",
  words2: { ...KINDS, ...REACH }, views: [["totals", "Most of everything"], ["seasons", "Best seasons"], ["race", "One race, one season"], ["board", "Leaders"]], has: ran,
  build(c, x) {
    const k = wanted(x);
    const { span, controls } = reachOf(c, x, ["totals", "seasons", "board"]);
    const list = until(results(c), x.until);
    if (!list.length) return null;
    const people = [...new Set([...raced(c, k), ...(span === "career" ? [] : [...earlier(c).keys()].filter((i) => (k === "team" ? c.nodes[i].k === "team" : c.nodes[i].k !== "team")))])];
    const tallies = people.map((i) => ({ i, t: tallyOf(c, i, span, x.until) })).filter(({ t }) => (t.v.starts ?? 0) > 0 || (t.v.points ?? 0) > 0);
    const by = (key: Count) => [...tallies].filter(({ t }) => (t.v[key] ?? 0) > 0).sort((a, b) => b.t.v[key]! - a.t.v[key]!);
    // Where the count of one is not known, nobody has the most.
    const known = new Set(ORDER.filter((o) => tallies.every(({ t }) => t.v[o] != null)));
    const cols = [C(k === "team" ? "Constructor" : "Driver", "node"), ...ORDER.map((o) => C(HEAD[o], o === "points" ? "points" : "int", { ...(known.has(o) ? { best: "high" as const } : { tip: "Not stored for every season" }), ...(o === "wins" ? { bar: true } : {}) })), C("Wins a start", "share", { best: "high", tip: "Wins ÷ starts; not where one of them is a lower limit" })];
    const total = [...tallies].sort((a, b) => { for (const o of ORDER) { const d = (b.t.v[o] ?? -1) - (a.t.v[o] ?? -1); if (d) return d; } return 0; });
    const totals: Row[] = total.map(({ i, t }) => { const cells = tallyCells(t, 1, ORDER); return { node: i, color: colour(c, i), ...(cells.least ? { least: cells.least } : {}), v: [i, ...cells.v, t.least.wins || t.least.starts || !t.v.starts ? null : share((t.v.wins ?? 0) / t.v.starts)] }; });
    const boards: Block[] = ORDER.filter((o) => known.has(o)).flatMap((o): Block[] => { const all = by(o); const l = all.slice(0, 8); // Most of the field level at the top says nothing.
      return l.length && !(l.length > 3 && all.filter(({ t }) => t.v[o] === l[0].t.v[o]).length > 3) ? [{ is: "bars", f: o === "points" ? "points" : "int", title: HEAD[o], items: l.map(({ i, t }) => ({ label: brief(c, i), node: i, color: colour(c, i), v: [t.v[o]!], ...(t.least[o] ? { text: `${fmtCell(t.v[o], "points")}+` } : {}) })) }] : []; });

    // Best seasons: those of the career, and on request the earlier ones that are stored one by one.
    const own = seasonsRun(c).filter((s) => list.some((r) => r.seasonId === s)).flatMap((s) => standings(c, s, k, x.until).map((r) => {
      const l = started(list).filter((q) => q.seasonId === s && (k === "team" ? q.teamId : q.driverId) === r.key);
      const n = k === "team" ? new Set(l.map((q) => q.raceId)).size : l.length;
      return { v: [s, r.key, n, r.wins, r.podiums, polesIn(c, r.key, s, x.until), r.points, n ? r2(r.points / n) : null, finished(c, s, x.until) ? r.position : `${r.position} so far`] as Cell[], node: r.key, color: colour(c, r.key, s), mark: r.position === 1 && finished(c, s, x.until), least: {} as Record<number, string> };
    }));
    const past = new Map(ofKind(c, "past").map((n) => [String(c.nodes[n].id), n]));
    const old = span === "career" ? [] : people.flatMap((i) => (earlier(c).get(i)?.seasons ?? []).map((s) => {
      const least = Object.fromEntries((s.partial ?? []).flatMap((q) => { const j = { starts: 2, wins: 3, podiums: 4, poles: 5, points: 6 }[q as string]; return j ? [[j, "Only some races of that season are stored"]] : []; }));
      return { v: [past.get(String(s.season)) ?? String(s.season), i, s.starts, s.wins, s.podiums, s.poles, s.points, s.starts && s.points != null && !s.partial?.length ? r2(s.points / s.starts) : null, s.place] as Cell[], node: i, color: colour(c, i), mark: s.place === 1, least };
    }));
    const seasons = [...own, ...old].sort((a, b) => ((b.v[3] as number) ?? -1) - ((a.v[3] as number) ?? -1) || ((b.v[6] as number) ?? 0) - ((a.v[6] as number) ?? 0)).slice(0, 60);
    const single = [...oneRace(c, list), ...oneSeason(c, x.until)];
    const lead = by("wins")[0] ?? by("points")[0];
    const views: (View | null)[] = [
      totals.length ? { id: "totals", label: "Most of everything", blocks: [table(cols, totals, span === "career" ? "Counted from the results of this career. Titles: seasons that are over." : `${sourceOf(c)}${tallies.some(({ t }) => Object.keys(t.least).length) ? ` ${PLUS}` : ""}`)] } : null,
      seasons.length ? { id: "seasons", label: "Best seasons", blocks: [table([C("Season", "node"), C(k === "team" ? "Constructor" : "Driver", "node"), C("Races"), C("Wins", "int", { best: "high", bar: true }), C("Podiums", "int", { best: "high" }), C("Poles", "int", { best: "high" }), C("Points", "points", { best: "high" }), C("Points a race", "num", { best: "high" }), C("Place", "int", { best: "low" })],
        seasons.map((s): Row => ({ node: s.node, color: s.color, mark: s.mark, ...(Object.keys(s.least).length ? { least: s.least } : {}), v: s.v })), "By wins, then points. Marked: champion. Seasons with more races or more sprints give more points; points a race can be compared across them.")] } : null,
      single.length ? { id: "race", label: "One race, one season", blocks: [table([C("Record", "text"), C("Held by", "node"), C("Value", "text"), C("Race or season", "node")], single.map((s): Row => ({ node: s.who >= 0 ? s.who : s.at, color: s.color ?? null, ...(s.ref ? { ref: s.ref } : {}), v: [s.what, s.who, s.value, s.at] })), "Within this career. Where two are level, the first to reach it is named.")] } : null,
      boards.length ? { id: "board", label: "Leaders", blocks: boards } : null,
    ];
    return {
      title: "Record book", sub: `${k === "team" ? "Constructors" : "Drivers"}, ${reachWords(c, span)}`,
      controls: [kindControl(k, ["totals", "seasons", "board"]), ...controls], nodes: total.slice(0, 5).map(({ i }) => i), refs: lead ? list.filter((r) => (kindOf(c, lead.i) === "team" ? r.teamId : r.driverId) === lead.i && r.finishPosition === 1).map((r) => r.ref) : [],
      views: views.filter((v): v is View => v != null),
    };
  },
};

const feats: ScreenDef = {
  id: "feats", words: ["perfect weekends", "hat tricks", "one two finishes", "one twos"], label: "Perfect weekends", about: "First on the grid, first at the flag and the fastest lap; one-twos and front rows of a constructor", group: "Records", season: true,
  words2: SPANS, views: [["table", "Who"], ["races", "Every race"]], has: ran,
  build(c, x) {
    const r = reach(c, x, "all");
    const l = weekendFeats(r.list);
    if (!l.length) return null;
    const count = (v: (number | null)[]) => { const m = new Map<number, number>(); for (const i of v) if (i != null) m.set(i, (m.get(i) ?? 0) + 1); return m; };
    const wins = count(l.map((f) => f.winner));
    const hat = count(l.map((f) => f.hatTrick));
    const [two, row, both, sweep] = [count(l.map((f) => f.oneTwo)), count(l.map((f) => f.frontRow)), count(l.map((f) => f.doublePodium)), count(l.map((f) => f.sweep))];
    const from = count(mainOf(r.list).filter((q) => classified(q) && q.finishPosition === 1 && q.gridPosition === 1).map((q) => q.driverId));
    const drivers = [...wins].sort((a, b) => (hat.get(b[0]) ?? 0) - (hat.get(a[0]) ?? 0) || b[1] - a[1]);
    const teams = [...new Set([...both.keys(), ...row.keys()])].sort((a, b) => (sweep.get(b) ?? 0) - (sweep.get(a) ?? 0) || (two.get(b) ?? 0) - (two.get(a) ?? 0) || (both.get(b) ?? 0) - (both.get(a) ?? 0));
    const grid = mainOf(r.list).some((q) => q.gridPosition != null);
    return {
      title: `Perfect weekends${r.title}`, sub: `${l.filter((f) => f.hatTrick != null).length} in ${r.sub.toLowerCase()}`, controls: r.controls, nodes: [...hat.keys(), ...l.filter((f) => f.hatTrick != null).map((f) => f.raceId)],
      views: [
        { id: "table", label: "Who", blocks: [
          table([C("Driver", "node"), C("Perfect weekends", "int", { best: "high", bar: true, tip: "Started first, won and set the fastest lap" }), C("Won from first place", "int", { best: "high" }), C("Wins", "int", { best: "high" })], drivers.map(([d, n]): Row => ({ node: d, color: colour(c, d, r.season), v: [d, grid ? (hat.get(d) ?? 0) : null, grid ? (from.get(d) ?? 0) : null, n] })), "The first grid place stands for pole. Leading every lap is not stored, so there is no \"grand slam\" here.", "Drivers"),
          ...(teams.length ? [table([C("Constructor", "node"), C("One-two", "int", { best: "high", bar: true, tip: "First and second in the race" }), C("Front row", "int", { best: "high", tip: "First and second on the grid" }), C("Both on the podium", "int", { best: "high" }), C("Everything", "int", { best: "high", tip: "Front row, one-two and the fastest lap" })], teams.map((t): Row => ({ node: t, color: c.nodes[t].c, v: [t, two.get(t) ?? 0, grid ? (row.get(t) ?? 0) : null, both.get(t) ?? 0, grid ? (sweep.get(t) ?? 0) : null] })), undefined, "Constructors")] : []),
        ] },
        { id: "races", label: "Every race", blocks: [table([C("Race", "node"), C("Winner", "node"), C("Perfect weekend", "bool"), C("One-two", "node"), C("Front row", "node"), C("Everything", "bool")], [...l].reverse().map((f): Row => ({ node: f.raceId, color: f.winner != null ? colour(c, f.winner, c.nodes[f.raceId].up?.find((u) => c.nodes[u].k === "season")) : null, mark: f.hatTrick != null, v: [f.raceId, f.winner ?? -1, f.hatTrick != null, f.oneTwo ?? -1, f.frontRow ?? -1, f.sweep != null] })), "Marked: a perfect weekend.")] },
      ],
    };
  },
};

const margins: ScreenDef = {
  id: "margins", words: ["winning margins", "margins", "closest finishes"], label: "Winning margins", about: "How far ahead the winner was, race by race", group: "Records", season: true,
  words2: SPANS, views: [["course", "Race by race"], ["table", "Table"], ["drivers", "Winners"]], has: (c) => winningMargins(results(c)).length > 0,
  build(c, x) {
    const r = reach(c, x, "all");
    const l = winningMargins(r.list);
    if (!l.length) return null;
    const close = [...l].sort((a, b) => a.ms - b.ms);
    const winners = [...Map.groupBy(l, (m) => m.winner)].map(([d, m]) => ({ d, n: m.length, mid: median(m.map((q) => q.ms))!, max: Math.max(...m.map((q) => q.ms)), min: Math.min(...m.map((q) => q.ms)) })).sort((a, b) => b.mid - a.mid);
    const season = (race: number) => c.nodes[race].up?.find((u) => c.nodes[u].k === "season") ?? -1;
    const missing = r.races.length - l.length;
    return {
      title: `Winning margins${r.title}`, sub: `${l.length} of ${r.races.length} races`, controls: r.controls, nodes: [close[0].raceId, close.at(-1)!.raceId],
      views: [
        { id: "course", label: "Race by race", blocks: [
          { is: "figures", items: [{ label: "Middle value", value: fmtCell(median(l.map((m) => m.ms)), "sec") }, { label: "Closest", value: fmtCell(close[0].ms, "sec"), sub: name(c, close[0].raceId), node: close[0].raceId }, { label: "Biggest", value: fmtCell(close.at(-1)!.ms, "sec"), sub: name(c, close.at(-1)!.raceId), node: close.at(-1)!.raceId }] },
          { is: "bars", f: "sec", title: "Time between first and second", items: l.map((m) => ({ label: r.all ? name(c, m.raceId) : `${code(c, m.raceId)}, ${brief(c, m.winner)}`, node: m.raceId, color: colour(c, m.winner, season(m.raceId)), v: [m.ms] })), note: `In the colour of the winner.${missing ? ` ${missing} ${missing === 1 ? "race is" : "races are"} left out: no time is stored for the first two, or they did not finish on the same lap.` : ""}` },
        ] },
        { id: "table", label: "Table", blocks: [table([C("Race", "node"), C("Winner", "node"), C("Second", "node"), C("Margin", "sec", { best: "low", bar: true })], close.map((m): Row => ({ node: m.raceId, color: colour(c, m.winner, season(m.raceId)), v: [m.raceId, m.winner, m.second, m.ms] })), "The closest first.")] },
        { id: "drivers", label: "Winners", blocks: [table([C("Winner", "node"), C("Wins", "int", { bar: true, tip: "With a stored margin" }), C("Middle margin", "sec"), C("Smallest", "sec"), C("Largest", "sec")], winners.map((w): Row => ({ node: w.d, color: colour(c, w.d, r.season), v: [w.d, w.n, w.mid, w.min, w.max] })), "The middle value does not move with one race won by a minute.")] },
      ],
    };
  },
};

const RIVAL_MIN = 3;
const rivals: ScreenDef = {
  id: "rivals", words: ["rivalries", "rivals"], label: "Rivalries", about: "Who keeps finishing right behind whom", group: "Records", season: true,
  words2: SPANS, views: [["pairs", "Pairs"], ["podium", "For the podium"], ["people", "Everyone"]], has: ran,
  build(c, x) {
    const r = reach(c, x, "all");
    const l = rivalries(r.list);
    if (!l.length) return null;
    const front = rivalries(r.list.filter((q) => q.finishPosition != null && q.finishPosition <= 4)).filter((p) => p.next > 1);
    const mates = (p: Rivalry) => mainOf(r.list).some((q) => q.driverId === p.a && p.raceIds.includes(q.raceId) && mainOf(r.list).some((w) => w.driverId === p.b && w.raceId === q.raceId && w.teamId === q.teamId));
    const tab = (list: Rivalry[], title?: string) => table([C("Driver", "node"), C("Ahead", "int"), C("Behind", "int"), C("Rival", "node"), C("Together", "int", { bar: true, tip: "Races in which they finished in neighbouring places" }), C("Of races both finished", "share"), C("Same car", "bool", { tip: "Teammates in at least one of these races" }), C("Last time", "node")], list.map((p): Row => ({ node: p.a, color: colour(c, p.a, r.season), v: [p.a, p.ahead, p.next - p.ahead, p.b, p.next, share(p.next / p.both), mates(p), p.raceIds.at(-1)!] })), "Neighbouring places at the flag of a main race, whatever the gap between them. Retirements do not count.", title);
    const pairs = l.filter((p) => p.next >= Math.min(RIVAL_MIN, l[0].next)).slice(0, 40);
    // For each driver the one met most often.
    const each = [...new Set(l.flatMap((p) => [p.a, p.b]))].map((d) => { const p = l.find((q) => q.a === d || q.b === d)!; const first = p.a === d; return { d, o: first ? p.b : p.a, n: p.next, ahead: first ? p.ahead : p.next - p.ahead }; }).sort((a, b) => b.n - a.n);
    const best = l[0];
    return {
      title: `Rivalries${r.title}`, sub: `${name(c, best.a)} and ${name(c, best.b)} finished next to each other ${best.next} times`, controls: r.controls, nodes: [best.a, best.b],
      refs: mainOf(r.list).filter((q) => best.raceIds.includes(q.raceId) && (q.driverId === best.a || q.driverId === best.b)).map((q) => q.ref),
      views: [
        { id: "pairs", label: "Pairs", blocks: [tab(pairs)] },
        ...(front.length ? [{ id: "podium", label: "For the podium", blocks: [tab(front.slice(0, 30), "Neighbours within the first four")] }] : []),
        { id: "people", label: "Everyone", blocks: [table([C("Driver", "node"), C("Meets most often", "node"), C("Together", "int", { bar: true }), C("Ahead"), C("Behind")], each.map((e): Row => ({ node: e.d, color: colour(c, e.d, r.season), v: [e.d, e.o, e.n, e.ahead, e.n - e.ahead] })))] },
      ],
    };
  },
};

const halves: ScreenDef = {
  id: "halves", words: ["two halves", "season halves", "second half"], label: "Two halves", about: "Points a race before and after the middle of a season: who found speed and who lost it", group: "Records", season: true,
  words2: { ...KINDS, ...SPANS }, views: [["change", "Change"], ["table", "Table"]], has: (c) => seasonsRun(c).some((s) => seasonHalves(results(c).filter((r) => r.seasonId === s), (r) => r.teamId) != null),
  build(c, x) {
    const k = wanted(x);
    const id = (q: { teamId: number; driverId: number }) => (k === "team" ? q.teamId : q.driverId);
    const own = (s: number) => until(results(c), x.until).filter((r) => r.seasonId === s);
    const known = seasonsRun(c).filter((s) => seasonHalves(own(s), id));
    if (!known.length) return null;
    const reached = reach(c, x, "all", known);
    if (reached.all) {
      // A season that still runs has no second half yet, so it stays out unless there is no other.
      const over = known.filter((s) => finished(c, s, x.until));
      const open = over.length ? known.filter((s) => !over.includes(s)) : [];
      const each = (over.length ? over : known).map((y) => ({ y, h: new Map(seasonHalves(own(y), id)!.rows.map((r) => [r.key, r])) }));
      const all = [...new Set(each.flatMap((e) => [...e.h.keys()]))].map((i) => { const l = each.flatMap((e) => e.h.get(i) ?? []); return { i, l, mean: r2(mean(l.map((r) => r.diff)))! }; }).sort((a, b) => b.mean - a.mean);
      return {
        title: "Two halves", sub: `The second half of a season against its first, ${each.length} ${each.length === 1 ? "season" : "seasons"}`, controls: [kindControl(k), ...reached.controls], nodes: [all[0], all.at(-1)!].map((e) => e.i),
        views: [
          { id: "change", label: "Change", blocks: [{ is: "bars", f: "num", signed: true, title: "Points a race in the second half minus the first, mean of the seasons", items: all.map((e) => ({ label: brief(c, e.i), node: e.i, color: colour(c, e.i), v: [e.mean], text: `${fmtCell(e.mean, "num")}, ${e.l.length} ${e.l.length === 1 ? "season" : "seasons"}` })), note: `Sprints included. Only who started at least ${HALF_MIN - 1} races in each half of a season.${open.length ? ` ${open.map((s) => yearOf(c, s)).join(", ")} is not over and left out.` : ""}` }] },
          { id: "table", label: "Table", blocks: [table([C(k === "team" ? "Constructor" : "Driver", "node"), C("Mean", "num", { signed: true, best: "high" }), ...each.map((e) => C(yearOf(c, e.y), "num", { signed: true, best: "high", tip: `Points a race in the second half of ${yearOf(c, e.y)} minus the first` }))], all.map((e): Row => ({ node: e.i, color: colour(c, e.i), v: [e.i, e.mean, ...each.map((q) => q.h.get(e.i)?.diff ?? null)] })), "Points for each race started, second half minus first.")] },
        ],
      };
    }
    const s = known.includes(x.season) ? x.season : known.at(-1)!;
    const h = seasonHalves(own(s), id)!;
    const n = new Set(mainOf(own(s)).map((r) => r.raceId)).size;
    const over = finished(c, s, x.until);
    return {
      title: `Two halves ${yearOf(c, s)}`, sub: `Races 1 to ${h.split} against ${h.split + 1} to ${n}${over ? "" : ", season not over"}`,
      controls: [kindControl(k), ...seasonControl(c, s, known)], nodes: [h.rows[0], h.rows.at(-1)!].filter(Boolean).map((r) => r.key),
      views: [
        { id: "change", label: "Change", blocks: [{ is: "bars", f: "num", signed: true, title: "Points a race in the second half minus the first", items: h.rows.map((r) => ({ label: brief(c, r.key), node: r.key, color: colour(c, r.key, s), v: [r.diff] })), note: `Sprints included. Only who started at least ${HALF_MIN - 1} races in each half. New cars, new drivers and other circuits all play a part.` }] },
        { id: "table", label: "Table", blocks: [table([C(k === "team" ? "Constructor" : "Driver", "node"), C("First half", "num", { best: "high" }), C("Second half", "num", { best: "high" }), C("Change", "num", { signed: true, best: "high" })], h.rows.map((r): Row => ({ node: r.key, color: colour(c, r.key, s), v: [r.key, r.first, r.second, r.diff] })), "Points for each race started.")] },
      ],
    };
  },
};

const character: ScreenDef = {
  id: "character", words: ["circuit character", "lap records", "lap record"], label: "Circuit character", about: "Where the grid decides, where cars break down, where it is close, and the lap records", group: "Records", season: true, size: "wide",
  words2: SPANS, views: [["table", "Character"], ["laps", "Lap records"], ["map", "Grid or race"]], has: ran,
  build(c, x) {
    const r = reach(c, x, "all");
    const by = [...Map.groupBy(mainOf(r.list), (q) => circuitOf(c, q.raceId))].filter(([k]) => k >= 0).map(([k, l]) => ({ k, h: circuitCharacter(l) }));
    if (!by.length) return null;
    const lap = (id: string, field: string, ok: (at: (k: string) => Cell) => boolean) => {
      const best = new Map<number, { ms: number; d: number; race: number; ref: CoreResult["ref"]; team: number }>();
      for (const q of rowsOf(c, id)) {
        const race = q.link("race");
        const ms = num(q.at(field));
        if (ms == null || ms <= 0 || race < 0 || q.link("driver") < 0 || !ok(q.at) || (q.day ?? 0) > x.until || !r.holds(c.nodes[race].up?.find((u) => c.nodes[u].k === "season") ?? -1)) continue;
        const k = circuitOf(c, race);
        if (k >= 0 && ms < (best.get(k)?.ms ?? Infinity)) best.set(k, { ms, d: q.link("driver"), race, ref: q.ref, team: q.link("team") });
      }
      return best;
    };
    const [race, quali] = [lap("results", "best", (at) => at("session") === "race"), lap("qualifying", "lap", () => true)];
    const circuits = by.map(({ k }) => k).sort((a, b) => name(c, a).localeCompare(name(c, b)));
    const hot = by.filter(({ h }) => h.order != null && h.winnerGrid != null);
    const fact = (k: number, label: string) => { const v = c.nodes[k].facts?.find(([l]) => l === label)?.[1]; return typeof v === "number" ? v : null; };
    const laps = circuits.filter((k) => race.has(k) || quali.has(k) || fact(k, "Lap record") != null);
    return {
      title: `Circuit character${r.title}`, sub: `${r.sub} at ${by.length} circuits`, controls: r.controls, href: "/circuits", nodes: circuits,
      views: [
        { id: "table", label: "Character", blocks: [table([C("Circuit", "node"), C("Races"), C("Won from first place", "share", { tip: "Races won by the car that started first" }), C("Winner started", "num", { tip: "Mean grid place of the winners" }), C("Order changed", "share", { bar: true, tip: "Pairs of cars that finished in the other order than they started" }), C("Retired", "share", { best: "low" }), C("Winning margin", "sec", { tip: "Middle value" })],
          [...by].sort((a, b) => (b.h.order ?? -1) - (a.h.order ?? -1)).map(({ k, h }): Row => ({ node: k, v: [k, h.races, h.winnerGrid == null ? null : share(h.fromFirst / h.races), r2(h.winnerGrid), share(h.order), share(h.retired), h.marginMs == null ? null : h.marginMs] })), "The races of this career only. With two or three visits this is what happened, not what a circuit is like.")] },
        ...(laps.length ? [{ id: "laps", label: "Lap records", blocks: [table([C("Circuit", "node"), C("Lap record", "lap", { tip: "Race lap record as the game keeps it, laps from before the career included" }), C("Year", "code"), C("Held by", "node", { tip: "Known when it was set in this career" }), C("Fastest race lap here", "lap", { tip: "Of the races of this career" }), C("Set by", "node"), C("In", "node"), C("To the record", "sec"), C("Qualifying lap here", "lap"), C("Set by", "node")], laps.map((k): Row => {
          const [a, b, record] = [race.get(k), quali.get(k), fact(k, "Lap record")];
          const own = a && record != null && a.ms <= record;
          return { node: k, color: a ? c.nodes[a.team]?.c : null, ...(a ? { ref: a.ref } : {}), v: [k, record, fact(k, "Record set in"), own ? a.d : -1, a?.ms ?? null, a?.d ?? -1, a?.race ?? -1, a && record != null ? Math.max(0, a.ms - record) : null, b?.ms ?? null, b?.d ?? -1] };
        }), "The lap record is the one the game keeps for races, so one from before the career stands until it is beaten. The save drops qualifying of older seasons, so an earlier lap may have been faster.")] }] : []),
        ...(hot.length > 2 ? [{ id: "map", label: "Grid or race", blocks: [{ is: "scatter" as const, title: "Right: the order changed more. Up: the winner started further back", x: { label: "Order changed", f: "share" as const }, y: { label: "Grid place of the winner", f: "num" as const }, points: hot.map(({ k, h }) => ({ label: name(c, k), node: k, x: share(h.order)!, y: r2(h.winnerGrid)! })) }] }] : []),
      ],
    };
  },
};

const nations: ScreenDef = {
  id: "nations", words: ["nations", "countries", "nationalities"], label: "Nations", about: "Points, wins and podiums by the country of the drivers", group: "Records", season: true,
  words2: SPANS, views: [["points", "Points"], ["table", "Table"], ["course", "Season by season"]], has: (c) => raced(c, "driver").some((d) => c.nodes[d].d),
  build(c, x) {
    const r = reach(c, x, "all");
    const of = (d: number) => c.nodes[d].d || "Not stored";
    const champions = titleSeasons(c, "driver", x.until);
    const make = (l: CoreResult[]) => [...Map.groupBy(l, (q) => of(q.driverId))].map(([n, g]) => {
      const m = started(g);
      return { n, drivers: driverStandings(g).map((q) => q.key), starts: m.length, wins: m.filter((q) => classified(q) && q.finishPosition === 1).length, podiums: m.filter((q) => classified(q) && q.finishPosition! <= 3).length, points: tidy(sum(g.map((q) => q.points))) };
    }).sort((a, b) => b.points - a.points || b.starts - a.starts);
    const list = make(r.list);
    if (!list.length) return null;
    const seasons = seasonsRun(c).filter((s) => until(results(c), x.until).some((q) => q.seasonId === s));
    const every = seasons.map((s) => ({ s, l: make(until(results(c), x.until).filter((q) => q.seasonId === s)) }));
    const titles = (e: (typeof list)[number]) => sum(e.drivers.map((d) => (champions.get(d) ?? []).filter((s) => r.holds(s)).length));
    const all = sum(list.map((e) => e.points));
    const cells: (MatrixCell | null)[][] = list.map((e) => every.map(({ s, l }) => { const v = l.find((q) => q.n === e.n); return v ? { t: fmtCell(v.points, "points"), tone: heat(v.points, 0, Math.max(...l.map((q) => q.points))), tip: `${e.n}, ${yearOf(c, s)}: ${fmtCell(v.points, "points")} points, ${v.wins} wins, ${v.drivers.map((d) => brief(c, d)).join(", ")}`, node: v.drivers[0] } : null; }));
    return {
      title: `Nations${r.title}`, sub: `${list.length} countries, ${new Set(r.list.map((q) => q.driverId)).size} drivers`, controls: r.controls, nodes: list[0].drivers,
      views: [
        { id: "points", label: "Points", blocks: [{ is: "bars", f: "points", title: "Points of all drivers of a country together", items: list.filter((e) => e.points > 0).map((e) => ({ label: e.n, node: e.drivers[0], color: colour(c, e.drivers[0], r.season), v: [e.points] })), note: "In the colour of the best driver of the country. There is no championship of nations in the game; this only adds up." }] },
        { id: "table", label: "Table", blocks: [table([C("Country", "text"), C("Drivers", "text"), C("Titles", "int", { best: "high" }), C("Starts"), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Points", "points", { best: "high", bar: true }), C("Of all points", "share"), C("Points a start", "num", { best: "high" })], list.map((e): Row => ({ node: e.drivers[0], color: colour(c, e.drivers[0], r.season), v: [e.n, e.drivers.map((d) => brief(c, d)).join(", "), titles(e), e.starts, e.wins, e.podiums, e.points, all ? share(e.points / all) : null, e.starts ? r2(e.points / e.starts) : null] })), "Titles: seasons that are over.")] },
        ...(every.length > 1 && r.all ? [{ id: "course", label: "Season by season", blocks: [{ is: "matrix" as const, corner: "Country", cols: every.map(({ s }) => ({ label: `Season ${yearOf(c, s)}`, short: yearOf(c, s), node: s })), rows: list.map((e) => ({ label: e.n, node: e.drivers[0], color: colour(c, e.drivers[0]) })), cells }] }] : []),
      ],
    };
  },
};

/** Overtakes and defences of a result, as the game counts them. */
const moves = (c: Core) => once(c, "moves", () => new Map(rowsOf(c, "results").map((r) => [r.ref[1], { won: num(r.at("overtakes")), lost: num(r.at("overtaken")), held: num(r.at("defended")), beaten: num(r.at("beaten")) }])));
const craft: ScreenDef = {
  id: "craft", words: ["racecraft", "overtakes", "overtaking", "defending"], label: "Racecraft", about: "Overtakes and defences that worked, and places gained from the grid", group: "Records", season: true,
  words2: { ...SPANS, ...KINDS }, views: [["table", "Table"], ["map", "Attack and defence"], ["races", "By race"]], has: (c) => [...moves(c).values()].some((m) => m.won != null),
  build(c, x) {
    const r = reach(c, x, "all");
    const k = wanted(x);
    const l = started(r.list);
    const at = (q: CoreResult) => moves(c).get(q.ref[1])!;
    const rows = [...Map.groupBy(l, (q) => (k === "team" ? q.teamId : q.driverId))].flatMap(([i, g]) => {
      const [a, d] = [attempts(g.map((q) => at(q))), attempts(g.map((q) => ({ won: at(q).held, lost: at(q).beaten })))];
      const gain = g.filter((q) => classified(q) && q.gridPosition != null).map((q) => q.gridPosition! - q.finishPosition!);
      return a && d ? [{ i, n: g.length, a, d, gain: mean(gain) }] : [];
    }).sort((p, q) => q.a.won / q.n - p.a.won / p.n);
    if (!rows.length) return null;
    const races = r.races.flatMap((n) => { const a = attempts(l.filter((q) => q.raceId === n).map((q) => at(q))); return a ? [{ n, a }] : []; });
    const many = Math.max(...rows.map((q) => q.n)) / 4;
    return {
      title: `Racecraft${r.title}`, sub: `${fmtCell(sum(rows.map((q) => q.a.won)), "int")} overtakes in ${races.length} races, as the game counts them`, controls: [kindControl(k), ...r.controls], nodes: rows.slice(0, 5).map((q) => q.i),
      views: [
        { id: "table", label: "Table", blocks: [table([C(k === "team" ? "Constructor" : "Driver", "node"), C("Starts"), C("Overtakes", "int", { best: "high" }), C("A start", "num", { best: "high", bar: true, tip: "Overtakes for each start" }), C("Worked", "share", { best: "high", tip: "Successful overtakes of all attempts" }), C("Defences", "int", { best: "high" }), C("Held", "share", { best: "high", tip: "Successful defences of all attempts" }), C("Places gained", "num", { signed: true, best: "high", tip: "Mean of grid minus finish, classified finishes" })], rows.map((q): Row => ({ node: q.i, color: colour(c, q.i, r.season), v: [q.i, q.n, q.a.won, r2(q.a.won / q.n), share(q.a.rate), q.d.won, share(q.d.rate), r2(q.gain)] })), "Who starts at the front has nobody to pass, so many overtakes are no proof of a good race. How the game counts an attempt is not documented.")] },
        { id: "map", label: "Attack and defence", blocks: [{ is: "scatter", title: "Right: more attacks work. Up: more defences hold", x: { label: "Overtakes that worked", f: "share" }, y: { label: "Defences that held", f: "share" }, points: rows.filter((q) => q.n >= many && q.a.rate != null && q.d.rate != null).map((q) => ({ ...thing(c, q.i, r.season), label: brief(c, q.i), x: share(q.a.rate)!, y: share(q.d.rate)! })), note: "Whoever started fewer than a quarter of the races is left out." }] },
        { id: "races", label: "By race", blocks: [{ is: "bars", f: "int", title: "Overtakes in each race", items: races.map(({ n, a }) => ({ label: r.all ? name(c, n) : code(c, n), node: n, v: [a.won] })) }] },
      ],
    };
  },
};

export const BOOK: ScreenDef[] = [book, feats, margins, rivals, craft, halves, character, nations];
