import { firstRounds, seasonProfile, tableChange, type SeasonProfile } from "@/lib/analytics/seasons";
import { classified, raceOrderChange } from "@/lib/analytics/patterns";
import { constructorStandings, driverStandings } from "@/lib/analytics/standings";
import { mean } from "@/lib/analytics/statistics";
import { circuitOf, finished, once, qualifyingFacts, results, type CoreResult } from "../facts";
import { fmtCell, type Core } from "../model";
import { runOfSeasons } from "../run";
import type { Cell, Format } from "../types";
import { brief, C, colour, dashes, factOf, name, racesOf, seasonsRun, sum, table, thing, tidy, until, yearOf } from "./base";
import { calendarOf } from "./patterns";
import type { Block, Control, Row, ScreenDef, Series } from "./types";

type Kind = "driver" | "team";
const idOf = (r: CoreResult, k: Kind) => (k === "driver" ? r.driverId : r.teamId);
const rank = (k: Kind, l: CoreResult[]) => (k === "driver" ? driverStandings(l) : constructorStandings(l));
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** A season in figures. `rounds`: only so many of its first rounds. */
export function profileOf(c: Core, season: number, day = Infinity, rounds = Infinity): SeasonProfile | null {
  return once(c, `profile ${season} ${day} ${rounds}`, () => {
    const list = firstRounds(until(results(c), day).filter((r) => r.seasonId === season), rounds);
    const calendar = calendarOf(c, season, day);
    // The first rounds of a season that went on are not a season with those rounds left: only a whole one can be decided.
    const p = seasonProfile(list, calendar, (r) => (r as CoreResult).overtakes);
    return p && rounds < calendar.filter((r) => r.completed).length ? { ...p, decided: null } : p;
  });
}
type Line = { label: string; tip?: string; f: Format; v: (p: SeasonProfile) => number | null; text?: (c: Core, p: SeasonProfile, season: number) => string | null };
/** What a season is compared by, in the order of the table. */
const LINES: Line[] = [
  { label: "First of the drivers", f: "text", v: () => null, text: (c, p) => (p.champion ? `${name(c, p.champion.key)}, ${fmtCell(p.champion.points, "points")}` : null) },
  { label: "First of the constructors", f: "text", v: () => null, text: (c, p) => (p.topTeam ? `${name(c, p.topTeam.key)}, ${fmtCell(p.topTeam.points, "points")}` : null) },
  { label: "Races", f: "int", v: (p) => p.rounds },
  { label: "Lead of the first, points", f: "points", v: (p) => p.margin },
  { label: "Lead of the first, in wins", f: "num", tip: "Points between first and second divided by the points of a win", v: (p) => p.marginInWins },
  { label: "Races won by the first", f: "share", v: (p) => p.champion?.rate ?? null },
  { label: "Changes of the lead", f: "int", tip: "In the drivers' championship, from one round to the next", v: (p) => p.leadChanges },
  { label: "Decided after round", f: "int", tip: "Nobody could catch the leader any more", v: (p) => p.decided },
  { label: "Different winners", f: "int", v: (p) => p.winners },
  { label: "Winners, as if equal", f: "num", tip: "1 ÷ the sum of the squared shares of the wins", v: (p) => p.effectiveWinners },
  { label: "Winning constructors", f: "int", v: (p) => p.winningTeams },
  { label: "Constructors, as if equal", f: "num", tip: "1 ÷ the sum of the squared shares of the points", v: (p) => p.effectiveTeams },
  { label: "Points of the best constructor", f: "share", tip: "Share of all points", v: (p) => p.topTeam?.share ?? null },
  { label: "Drivers on a podium", f: "int", v: (p) => p.podiums },
  { label: "Drivers with points", f: "int", v: (p) => p.scorers },
  { label: "Won from first on the grid", f: "share", v: (p) => (p.fromFirst.of ? p.fromFirst.hit / p.fromFirst.of : null) },
  { label: "Order changed in the race", f: "share", tip: "Pairs of cars that changed places between grid and flag, on average", v: (p) => p.orderChange },
  { label: "Overtakes a race", f: "num", v: (p) => p.overtakes },
  { label: "Retired a race", f: "num", v: (p) => p.retired },
  { label: "Winner ahead by, seconds", f: "num", tip: "Median gap from first to second, when both were on one lap", v: (p) => (p.winMargin == null ? null : p.winMargin / 1000) },
];
const say = (v: number | null, f: Format) => (v == null ? "—" : f === "num" ? v.toFixed(1) : fmtCell(v, f));
const change = (a: number | null, b: number | null, f: Format): string => {
  if (a == null || b == null) return "—";
  const d = f === "share" ? Math.round(b * 100) - Math.round(a * 100) : Math.round((b - a) * 10) / 10;
  return d === 0 ? "0" : `${d > 0 ? "+" : "−"}${Math.abs(d)}${f === "share" ? " pp" : ""}`;
};
const safety = (c: Core, l: CoreResult[]) => mean([...new Set(l.map((r) => r.raceId))].flatMap((r) => { const v = factOf(c, r, "Safety cars"); return typeof v === "number" ? [v] : []; }));
const wet = (c: Core, l: CoreResult[]) => { const v = [...new Set(l.map((r) => r.raceId))].map((r) => factOf(c, r, "Rain in the race")).filter((x) => typeof x === "boolean"); return v.length ? v.filter(Boolean).length : null; };

/** Both values of a line on its own scale, the larger one full. Equal ones and a single one have nothing to show. */
const pair = (a: number | null, b: number | null): Pick<Row, "fill"> => (a == null || b == null || a === b || Math.max(a, b) <= 0 ? {} : { fill: { 1: Math.max(0, a) / Math.max(a, b), 2: Math.max(0, b) / Math.max(a, b) } });

/** Two seasons of the career side by side: A is the earlier one unless the line says otherwise. */
export const SEASONS: ScreenDef = {
  id: "seasons", words: ["compare seasons", "seasons", "two seasons"], label: "Compare seasons", about: "One season against another: title, form, line-up, circuits", group: "Analysis", season: true, second: "and", size: "wide",
  words2: { constructors: ["of", "teams"], teams: ["of", "teams"], drivers: ["of", "drivers"], "every round": ["count", "all"], "same rounds": ["count", "same"] },
  views: [["overview", "Overview"], ["course", "Round by round"], ["table", "Championship"], ["change", "Who gained"], ["seats", "Line-up"], ["circuits", "Circuits"], ["all", "Every season"]],
  has: (c) => seasonsRun(c).length > 1,
  build(c, x) {
    const run = seasonsRun(c).filter((s) => until(results(c), x.until).some((r) => r.seasonId === s));
    if (run.length < 2) return null;
    const asked = run.find((s) => yearOf(c, s) === x.opt("and"));
    // One year in the line stands against the season before it; none at all: the last two.
    const named = x.dated && run.includes(x.season) ? x.season : undefined;
    const b = asked ?? (named != null && named !== run[0] ? named : (named === run[0] ? run[1] : run.at(-1)!));
    const a = named != null && named !== b ? named : (run[run.indexOf(b) - 1] ?? run.find((s) => s !== b)!);
    const [ya, yb] = [yearOf(c, a), yearOf(c, b)];
    const all = until(results(c), x.until);
    const [wholeA, wholeB] = [a, b].map((s) => all.filter((r) => r.seasonId === s));
    const [na, nb] = [wholeA, wholeB].map((l) => Math.max(0, ...l.map((r) => r.round)));
    const same = Math.min(na, nb);
    const [overA, overB] = [a, b].map((s) => finished(c, s, x.until));
    const count = x.opt("count") === "all" || x.opt("count") === "same" ? x.opt("count")! : overA && overB ? "all" : "same";
    const limit = count === "same" ? same : Infinity;
    const [la, lb] = [firstRounds(wholeA, limit), firstRounds(wholeB, limit)];
    const [pa, pb] = [profileOf(c, a, x.until, limit), profileOf(c, b, x.until, limit)];
    if (!pa || !pb) return null;
    const k: Kind = x.opt("of") === "teams" ? "team" : "driver";
    const [ra, rb] = [rank(k, la), rank(k, lb)];
    const [ma, mb] = [ra, rb].map((l) => new Map(l.map((r) => [r.key, r])));
    const counted = na === nb && count === "all" ? `All ${na} rounds of both` : count === "same" ? `The first ${same} rounds of both` : `${na} rounds of ${ya}, ${nb} of ${yb}`;
    const starts = (l: CoreResult[], i: number, of: Kind) => new Set(l.filter((r) => r.session === "race" && r.status !== "dns" && idOf(r, of) === i).map((r) => r.raceId)).size;
    const points = (l: CoreResult[], i: number, of: Kind) => sum(l.filter((r) => idOf(r, of) === i).map((r) => r.points));

    const led = (over: boolean, rounds: number, y: string) => (rounds > limit ? `Led ${y} after round ${limit}` : `${over ? "Champion" : "Leads"} ${y}`);
    const extra: [string, Format, number | null, number | null][] = [["Races in the rain", "int", wet(c, la), wet(c, lb)], ["Safety cars a race", "num", safety(c, la), safety(c, lb)]];
    const overview = [
      ...LINES.filter((l) => l.text || l.v(pa) != null || l.v(pb) != null).map((l): Row => ({ v: l.text ? [l.label, l.text(c, pa, a), l.text(c, pb, b), null] : [l.label, say(l.v(pa), l.f), say(l.v(pb), l.f), change(l.v(pa), l.v(pb), l.f)], ...(l.text ? {} : pair(l.v(pa), l.v(pb))) })),
      ...extra.filter(([, , v, w]) => v != null || w != null).map(([label, f, v, w]): Row => ({ v: [label, say(v, f), say(w, f), change(v, w, f)], ...pair(v, w) })),
    ];

    // Championship and who gained
    const field = [...ra.map((r) => r.key), ...rb.map((r) => r.key).filter((i) => !ma.has(i))];
    const mix = tableChange(ra, rb);
    const both = field.filter((i) => starts(la, i, k) >= 3 && starts(lb, i, k) >= 3).map((i) => { const [v, w] = [points(la, i, k) / starts(la, i, k), points(lb, i, k) / starts(lb, i, k)]; return { i, v, w, d: w - v }; }).sort((p, q) => q.d - p.d);

    // Round by round
    const long = Math.max(...[la, lb].flatMap((l) => l.map((r) => r.round)));
    const [ca, cb] = [racesOf(c, a), racesOf(c, b)];
    const axis = Array.from({ length: long }, (_, i) => ({ label: `Round ${i + 1}: ${[ca[i], cb[i]].map((r) => (r == null ? "—" : name(c, r))).join(" / ")}`, short: `${i + 1}`, node: cb[i] ?? ca[i] }));
    const running = (l: CoreResult[], i: number) => { let n = 0; const last = Math.max(...l.map((r) => r.round)); return axis.map((_, j) => (j + 1 > last ? null : (n = tidy(n + sum(l.filter((r) => r.round === j + 1 && idOf(r, k) === i).map((r) => r.points)))))); };
    const course: Series[] = [
      ...ra.slice(0, 3).map((r): Series => ({ ...thing(c, r.key, a), name: `${brief(c, r.key)} ${ya}`, v: running(la, r.key) })),
      ...rb.slice(0, 3).map((r): Series => ({ ...thing(c, r.key, b), name: `${brief(c, r.key)} ${yb}`, dash: true, v: running(lb, r.key) })),
    ];
    const leads = [[la, ra, ya, a, false], [lb, rb, yb, b, true]].map(([l, , y, s, dash]): Series => {
      const list = l as CoreResult[];
      const last = Math.max(...list.map((r) => r.round));
      return { name: `${y}`, color: (s as number) === a ? null : "second", dash: dash as boolean, v: axis.map((_, j) => { if (j + 1 > last) return null; const t = rank(k, list.filter((r) => r.round <= j + 1)); return t[1] ? tidy(t[0].points - t[1].points) : null; }) };
    });
    const winner = (l: CoreResult[], race: number | undefined) => l.find((r) => r.raceId === race && r.session === "race" && classified(r) && r.finishPosition === 1)?.driverId ?? -1;

    // Line-up: the team of the last race of each season
    const drivers = [...new Set([...wholeA, ...wholeB].map((r) => r.driverId))];
    const seat = (l: CoreResult[], d: number) => l.findLast((r) => r.driverId === d)?.teamId ?? -1;
    const moves = drivers.map((d) => ({ d, from: seat(wholeA, d), to: seat(wholeB, d) })).map((m) => ({ ...m, what: m.from < 0 ? "New" : m.to < 0 ? "Gone" : m.from === m.to ? "Stayed" : "Moved" }));
    const ORDER = ["Moved", "New", "Gone", "Stayed"];
    const many = (w: string) => moves.filter((m) => m.what === w).length;

    // Circuits that both seasons visited
    const byCircuit = (l: number[]) => new Map(l.map((r) => [circuitOf(c, r), r]));
    const [va, vb] = [byCircuit(ca.filter((r) => la.some((q) => q.raceId === r))), byCircuit(cb.filter((r) => lb.some((q) => q.raceId === r)))];
    const shared = [...va].filter(([n]) => n >= 0 && vb.has(n)).map(([n, r]) => ({ n, a: r, b: vb.get(n)! }));
    const shuffled = (l: CoreResult[], race: number) => { const v = raceOrderChange(l.filter((r) => r.raceId === race)); return v == null ? null : Math.round(v * 1000) / 1000; };
    const pole = (race: number) => qualifyingFacts(c).find((q) => q.raceId === race && q.position === 1)?.driverId ?? -1;
    const best = (l: CoreResult[], race: number, d: number) => l.find((r) => r.raceId === race && r.session === "race" && r.driverId === d && classified(r))?.finishPosition ?? null;
    const again = shared.filter((r) => winner(la, r.a) >= 0 && winner(la, r.a) === winner(lb, r.b)).length;
    const poles = shared.some((r) => pole(r.a) >= 0 || pole(r.b) >= 0);

    // Every season
    const each = run.flatMap((s) => { const p = profileOf(c, s, x.until); return p ? [{ s, p }] : []; });
    const teams = [...new Set(run.flatMap((s) => rank("team", all.filter((r) => r.seasonId === s)).map((r) => r.key)))];
    const places = new Map(run.map((s) => [s, new Map(rank(k, all.filter((r) => r.seasonId === s)).map((r) => [r.key, r.position]))]));
    const who = k === "team" ? teams : [...new Set(run.flatMap((s) => [...places.get(s)!].filter(([, p]) => p <= 10).map(([i]) => i)))];
    const dash = dashes(c, who);
    const col = k === "team" ? "Constructor" : "Driver";
    const only = ["overview", "course", "table", "change", "circuits"];
    const controls: Control[] = [
      { id: "year", label: "A", value: ya, options: run.map((s): [string, string] => [yearOf(c, s), yearOf(c, s)]).reverse().filter(([v]) => v !== yb) }, { id: "and", label: "B", value: yb, options: run.map((s): [string, string] => [yearOf(c, s), yearOf(c, s)]).reverse().filter(([v]) => v !== ya) },
      ...(na !== nb ? [{ id: "count", label: "Rounds", value: count, options: [["same", `First ${same} of both`], ["all", "All of each"]] as [string, string][], only }] : []),
      { id: "of", label: "Championship", value: k === "team" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]], only: ["course", "table", "change", "all"] },
    ];
    const views: { id: string; label: string; blocks: Block[] }[] = [
      { id: "overview", label: "Overview", blocks: [
        { is: "figures", items: [
          { label: led(overA, na, ya), value: pa.champion ? brief(c, pa.champion.key) : "—", ...(pa.champion ? { node: pa.champion.key, sub: `${pa.champion.wins} ${pa.champion.wins === 1 ? "win" : "wins"} in ${pa.rounds}` } : {}) },
          { label: led(overB, nb, yb), value: pb.champion ? brief(c, pb.champion.key) : "—", ...(pb.champion ? { node: pb.champion.key, sub: `${pb.champion.wins} ${pb.champion.wins === 1 ? "win" : "wins"} in ${pb.rounds}` } : {}) },
          { label: "Drivers who moved", value: String(many("Moved")), sub: `${many("New")} new, ${many("Gone")} gone` },
          ...(shared.length ? [{ label: "Circuits won again", value: `${again} of ${shared.length}`, sub: "by the same driver" }] : []),
        ] },
        table([C("What", "text"), C(ya, "text"), C(yb, "text"), C("Change", "text", { tip: `${yb} less ${ya}; pp: percentage points` })], overview, `${counted}.${count === "same" ? " A round is compared with the round of the same number, at another circuit perhaps." : ""} The larger of two values is lit.`),
      ] },
      ...(long > 1 ? [{ id: "course", label: "Round by round", blocks: [
        { is: "lines" as const, title: `Points: ${ya} drawn through, ${yb} broken`, x: axis, y: { label: "Points", f: "points" as const }, series: course },
        { is: "lines" as const, title: "Lead of the first over the second", x: axis, y: { label: "Points", f: "points" as const }, series: leads },
        table([C("", "int", { tip: "Round" }), C(`Race ${ya}`, "node"), C("Winner", "node"), C(`Race ${yb}`, "node"), C("Winner", "node")], axis.map((_, i): Row => ({ v: [i + 1, ca[i] ?? null, winner(la, ca[i]), cb[i] ?? null, winner(lb, cb[i])] })), `${counted}.`),
      ] }] : []),
      { id: "table", label: "Championship", blocks: [
        table([C(col, "node"), C(`Place ${ya}`), C(`Place ${yb}`), C("Places", "int", { signed: true, tip: `Places better in ${yb}` }), C(`Points ${ya}`, "points", { bar: true }), C(`Points ${yb}`, "points", { bar: true }), C(`Wins ${ya}`), C(`Wins ${yb}`), C(`Podiums ${ya}`), C(`Podiums ${yb}`)],
          field.map((i): Row => { const [p, q] = [ma.get(i), mb.get(i)]; return { node: i, color: colour(c, i, q ? b : a), v: [i, p?.position ?? null, q?.position ?? null, p && q ? p.position - q.position : null, p?.points ?? null, q?.points ?? null, p?.wins ?? null, q?.wins ?? null, p?.podiums ?? null, q?.podiums ?? null] }; }),
          `${counted}.${mix == null ? "" : ` ${pct(mix)} of the pairs in both tables changed their order.`}`),
      ] },
      ...(both.length ? [{ id: "change", label: "Who gained", blocks: [
        { is: "bars" as const, f: "num" as const, signed: true, title: `Points for each race, ${yb} less ${ya}`, items: both.map((e) => ({ label: brief(c, e.i), node: e.i, color: colour(c, e.i, b), v: [Math.round(e.d * 100) / 100] })) },
        ...(both.length > 3 ? [{ is: "scatter" as const, title: "Above the diagonal: better than before", x: { label: `Points a race ${ya}`, f: "num" as const }, y: { label: `Points a race ${yb}`, f: "num" as const }, points: both.map((e) => ({ label: brief(c, e.i), node: e.i, color: colour(c, e.i, b), x: Math.round(e.v * 100) / 100, y: Math.round(e.w * 100) / 100 })), note: `Those with at least three races in both. Sprint points included. ${counted}.` }] : []),
      ] }] : []),
      { id: "seats", label: "Line-up", blocks: [
        { is: "figures", items: ORDER.map((w) => ({ label: w, value: String(many(w)) })) },
        table([C("Driver", "node"), C("What", "text"), C(ya, "node"), C(yb, "node"), C(`Points a race ${ya}`, "num"), C(`Points a race ${yb}`, "num")], moves.sort((p, q) => ORDER.indexOf(p.what) - ORDER.indexOf(q.what) || points(wholeB, q.d, "driver") - points(wholeB, p.d, "driver")).map((m): Row => { const v = [wholeA, wholeB].map((l): Cell => { const n = starts(l, m.d, "driver"); return n ? Math.round((points(l, m.d, "driver") / n) * 100) / 100 : null; }); return { node: m.d, color: colour(c, m.d, m.to < 0 ? a : b), v: [m.d, m.what, m.from < 0 ? null : m.from, m.to < 0 ? null : m.to, ...v] }; }), "The constructor of the last race of a season. Whoever changed during a season stands with the last one."),
      ] },
      ...(shared.length ? [{ id: "circuits", label: "Circuits", blocks: [
        table([C("Circuit", "node"), C(`Winner ${ya}`, "node"), C(`Winner ${yb}`, "node"), C("Again", "bool", { tip: "The same driver won" }), ...(poles ? [C(`Pole ${ya}`, "node"), C(`Pole ${yb}`, "node")] : []), C(`Last winner in ${yb}`, "int", { tip: `Where the winner of ${ya} finished in ${yb}` }), C(`Order changed ${ya}`, "share", { tip: "Pairs of cars that changed places between grid and flag" }), C(`Order changed ${yb}`, "share")],
          shared.map((r): Row => { const [w, v] = [winner(la, r.a), winner(lb, r.b)]; return { node: r.n, v: [r.n, w, v, w >= 0 && v >= 0 ? w === v : null, ...(poles ? [pole(r.a), pole(r.b)] : []), best(lb, r.b, w), shuffled(la, r.a), shuffled(lb, r.b)] }; }), `Circuits both seasons have raced at${count === "same" && na !== nb ? ` in their first ${same} rounds` : ""}.${poles ? " Poles are stored for the newest season only." : ""}`),
      ] }] : []),
      ...(each.length > 1 ? [{ id: "all", label: "Every season", blocks: [
        ...(who.length ? [{ is: "lines" as const, title: `Place in the ${k === "team" ? "constructors'" : "drivers'"} championship`, x: each.map((e) => ({ label: `Season ${yearOf(c, e.s)}`, short: yearOf(c, e.s), node: e.s })), y: { label: "Place", f: "int" as const, places: true }, series: who.map((i, j): Series => ({ ...thing(c, i, a), dash: dash[j], v: each.map((e) => places.get(e.s)!.get(i) ?? null) })) }] : []),
        table([C("What", "text"), ...each.map((e) => C(`${yearOf(c, e.s)}${finished(c, e.s, x.until) ? "" : ", so far"}`, "text"))], LINES.map((l): Row => ({ v: [l.label, ...each.map((e) => (l.text ? l.text(c, e.p, e.s) : say(l.v(e.p), l.f)))] })), "Every round of each season."),
      ] }] : []),
    ];
    return {
      title: `${ya} against ${yb}`, sub: counted, href: "/compare/seasons", controls, views,
      nodes: ca.filter((r) => la.some((q) => q.raceId === r)), second: cb.filter((r) => lb.some((q) => q.raceId === r)), refs: [...la, ...lb].map((r) => r.ref), run: runOfSeasons(c, a, b),
    };
  },
};
