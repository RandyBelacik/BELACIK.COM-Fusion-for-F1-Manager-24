import { mean } from "@/lib/analytics/statistics";
import { constructorStandings, driverStandings } from "@/lib/analytics/standings";
import { fmtDate } from "@/lib/format";
import { finished, qualifyingFacts, results, type CoreResult } from "../facts";
import { fmtCell, isoDay, type Core } from "../model";
import { kinship, pairs, sideOf, trunk, type Pairs } from "../versus";
import type { Cell, Format } from "../types";
import { brief, C, colour, keyOf, name, num, pickControl, placeText, raced, raceName, racesOf, rowsOf, seasonsRun, sum, table, teamOf, tidy, until, yearOf } from "./base";
import { ratingMean } from "./people";
import type { Column, Control, Row, ScreenDef, Series } from "./types";

type Kind = "driver" | "team";
const idOf = (r: CoreResult, k: Kind) => (k === "driver" ? r.driverId : r.teamId);
/** What a driver or a constructor reached in a list of results. */
const reached = (list: CoreResult[]) => {
  const main = list.filter((r) => r.session === "race");
  const at = main.flatMap((r) => (r.finishPosition != null && r.status === "finished" ? [r.finishPosition] : []));
  return { points: tidy(sum(list.map((r) => r.points))), starts: main.length, wins: at.filter((p) => p === 1).length, podiums: at.filter((p) => p <= 3).length, finish: mean(at) };
};
const NOTHING = { points: null, starts: null, wins: null, podiums: null, finish: null };
const group = (list: CoreResult[], k: Kind) => new Map([...Map.groupBy(list, (r) => idOf(r, k))].map(([i, l]) => [i, reached(l)]));
/** Everyone of the first career in its order, then those only the second one has. */
const everyone = (p: Pairs, first: number[], second: number[]): { a: number; b: number }[] => {
  const seen = new Set<number>();
  const own = first.map((a) => { const b = p.to.get(a) ?? -1; seen.add(b); return { a, b }; });
  return [...own, ...second.filter((b) => !seen.has(b)).map((b) => ({ a: p.from.get(b) ?? -1, b }))];
};
const salary = (c: Core, d: number) => { const l = rowsOf(c, "contracts").filter((r) => r.link("driver") === d).flatMap((r) => num(r.at("salary")) ?? []); return l.length ? Math.max(...l) : null; };
const balance = (c: Core, t: number) => num(rowsOf(c, "balances").filter((r) => r.link("team") === t && r.day != null).sort((a, b) => a.day! - b.day!).at(-1)?.at("balance"));
const buildings = (c: Core, t: number) => mean(rowsOf(c, "facilities").filter((r) => r.link("team") === t).flatMap((r) => num(r.at("level")) ?? []));
/** Records of the career, without the list of the fields of its save. */
const stored = (c: Core) => sum(c.sets.filter((s) => s.family !== "archive").map((s) => s.rows.length)).toLocaleString("en-GB");
const less = (b: number | null, a: number | null) => (a == null || b == null ? null : Math.round((b - a) * 100) / 100);
const PAIR = (label: string, f: Format | "node" = "int", more: Partial<Column> = {}): Column[] => [C(`${label} A`, f, more), C(`${label} B`, f, more)];

/** Two careers side by side: A is the one the Core shows, B the one that was chosen. */
export const VERSUS: ScreenDef = {
  id: "versus", words: ["compare saves", "saves", "versus"], label: "Compare saves", about: "This career against another one, or against a save file", group: "Analysis", season: true, size: "wide",
  takes: { kinds: ["driver", "team", "race"], max: 1 },
  words2: { constructors: ["of", "teams"], teams: ["of", "teams"], drivers: ["of", "drivers"], "all races": ["count", "all"], "races of both": ["count", "both"] },
  views: [["overview", "Overview"], ["table", "Championship"], ["rounds", "Round by round"], ["drivers", "Drivers"], ["teams", "Constructors"], ["one", "One of them"], ["race", "One race"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const other = sideOf(x.opt("with"));
    if (!other) return { title: "Compare saves", sub: x.opt("with")?.startsWith("file") ? "The second save was only opened in this browser. Choose it again." : "Choose a career or a save file to put beside this one.", href: "/compare/saves", views: [] };
    const o = other.core;
    const p = pairs(c, o);
    const t = trunk(c, o);
    const one = t.common.length > 0 && t.alike === t.common.length;
    // Two points of one career are compared as they are; two careers over the races that both have run.
    const count = !t.common.length ? "all" : x.opt("count") === "all" || x.opt("count") === "both" ? x.opt("count")! : one ? "all" : "both";
    const [inA, inB] = [new Set(t.common.map((r) => r.a)), new Set(t.common.map((r) => r.b))];
    const [listA, listB] = [until(results(c), x.until).filter((r) => count === "all" || inA.has(r.raceId)), until(results(o), x.until).filter((r) => count === "all" || inB.has(r.raceId))];
    // The newest season that both have raced in, unless the line names another.
    const shared = new Set(t.common.map((r) => c.nodes[r.a].up?.find((u) => c.nodes[u].k === "season") ?? -1));
    const open = seasonsRun(c).filter((s) => count === "all" || shared.has(s));
    const seasonA = open.includes(x.season) && (x.dated || shared.has(x.season) || !shared.size) ? x.season : (open.findLast((s) => shared.has(s)) ?? open.at(-1) ?? x.season);
    const year = yearOf(c, seasonA);
    const seasonB = p.to.get(seasonA) ?? -1;
    const [yearA, yearB] = [listA.filter((r) => r.seasonId === seasonA), listB.filter((r) => r.seasonId === seasonB)];
    const kind: Kind = x.opt("of") === "teams" ? "team" : "driver";
    const rank = (k: Kind, l: CoreResult[]) => (k === "driver" ? driverStandings(l) : constructorStandings(l));
    const cell = (a: number, b: number): Cell => (a >= 0 ? a : b >= 0 ? o.nodes[b].n : null);
    const nameB = (b: number): Cell => (b >= 0 ? o.nodes[b].n : null);
    const counted = count === "both" ? "Only races that both have run are counted" : "Every race of each is counted";

    // Overview
    const moved = raced(c, "driver").flatMap((a) => { const b = p.to.get(a); if (b == null || !raced(o, "driver").includes(b)) return []; const [ta, tb] = [teamOf(c, a), teamOf(o, b)]; return ta >= 0 && tb >= 0 ? [{ a, b, ta, tb, same: p.to.get(ta) === tb }] : []; });
    const elsewhere = moved.filter((m) => !m.same);
    const [totalA, totalB] = [group(listA, "driver"), group(listB, "driver")];
    const [teamsA, teamsB] = [group(listA, "team"), group(listB, "team")];
    const champion = (k: Core, season: number, of: Kind, l: CoreResult[]) => { const own = l.filter((r) => r.seasonId === season); const top = rank(of, own)[0]; return season >= 0 && top ? `${name(k, top.key)}, ${fmtCell(top.points, "points")}${finished(k, season) && x.until === Infinity ? "" : " so far"}` : null; };
    const own = (k: Core, m: typeof teamsA) => { const y = k.career.playerTeam; if (y == null || y < 0) return [null, null]; const s = m.get(y); return [name(k, y), s ? `${fmtCell(s.points, "points")} points, ${s.wins} wins, ${s.podiums} podiums` : null]; };
    const most = (k: Core, m: typeof totalA) => { const top = [...m].sort((a, b) => b[1].wins - a[1].wins || b[1].podiums - a[1].podiums)[0]; return top?.[1].wins ? `${name(k, top[0])}, ${top[1].wins}` : null; };
    const spanOf = (k: Core) => { const y = seasonsRun(k).map((s) => yearOf(k, s)); return y.length > 1 ? `${y[0]} to ${y.at(-1)}` : (y[0] ?? null); };
    const years = [...new Set([...seasonsRun(c).map((s) => yearOf(c, s)), ...seasonsRun(o).map((s) => yearOf(o, s))])].sort();
    const at = (k: Core, y: string) => seasonsRun(k).find((s) => yearOf(k, s) === y) ?? -1;
    const [allA, allB] = [until(results(c), x.until), until(results(o), x.until)];
    const [mineA, mineB] = [own(c, group(allA, "team")), own(o, group(allB, "team"))];
    const told: [string, Cell, Cell][] = [
      ["Career", c.career.name, other.label], ["Date of the save", fmtCell(c.career.asOf, "date"), fmtCell(o.career.asOf, "date")], ["Seasons", spanOf(c), spanOf(o)],
      ["Races run", String(new Set(allA.map((r) => r.raceId)).size), String(new Set(allB.map((r) => r.raceId)).size)],
      ["Own constructor", mineA[0], mineB[0]], ["What it reached", mineA[1], mineB[1]],
      ...years.flatMap((y): [string, Cell, Cell][] => [[`Drivers' champion ${y}`, champion(c, at(c, y), "driver", allA), champion(o, at(o, y), "driver", allB)], [`Constructors' champion ${y}`, champion(c, at(c, y), "team", allA), champion(o, at(o, y), "team", allB)]]),
      ["Most wins", most(c, group(allA, "driver")), most(o, group(allB, "driver"))], ["Records stored", stored(c), stored(o)],
    ];
    /** The thing whose value is furthest apart. */
    const apart = (what: string, f: Format, list: [number, number][], a: (i: number) => number | null | undefined, b: (i: number) => number | null | undefined): Row[] => {
      const all = list.flatMap(([i, j]) => { const [v, w] = [a(i), b(j)]; return v == null || w == null ? [] : [{ i, v, w, d: Math.abs(w - v) }]; }).sort((p1, p2) => p2.d - p1.d);
      const top = all[0];
      return top && top.d > 1e-9 ? [{ node: top.i, color: colour(c, top.i), v: [what, top.i, fmtCell(top.v, f), fmtCell(top.w, f), fmtCell(tidy(top.d), f)] }] : [];
    };
    const [couples, houses] = [moved.map((m): [number, number] => [m.a, m.b]), raced(c, "team").flatMap((a): [number, number][] => { const b = p.to.get(a); return b == null ? [] : [[a, b]]; })];
    const furthest = [
      ...apart("Points of a driver", "points", couples, (i) => totalA.get(i)?.points, (i) => totalB.get(i)?.points), ...apart("Wins of a driver", "int", couples, (i) => totalA.get(i)?.wins, (i) => totalB.get(i)?.wins),
      ...apart("Points of a constructor", "points", houses, (i) => teamsA.get(i)?.points, (i) => teamsB.get(i)?.points), ...apart("Salary a year", "money", couples, (i) => salary(c, i), (i) => salary(o, i)),
      ...apart("Mean rating of a driver", "num", couples, (i) => ratingMean(c, i), (i) => ratingMean(o, i)), ...apart("Balance of a constructor", "money", houses, (i) => balance(c, i), (i) => balance(o, i)),
    ];

    // Championship of one season
    const [rankA, rankB] = [new Map(rank(kind, yearA).map((r) => [r.key, r])), new Map(rank(kind, yearB).map((r) => [r.key, r]))];
    const field = everyone(p, [...rankA.keys()], [...rankB.keys()]);
    const standing = field.map(({ a, b }): Row => {
      const [ra, rb] = [rankA.get(a), rankB.get(b)];
      return { node: a >= 0 ? a : undefined, color: a >= 0 ? colour(c, a, seasonA) : (colour(o, b, seasonB) ?? null), v: [cell(a, b), ...(kind === "driver" ? [a >= 0 ? teamOf(c, a, seasonA) : null, b >= 0 ? nameB(teamOf(o, b, seasonB)) : null] : []), ra?.position ?? null, rb?.position ?? null, ra?.points ?? null, rb?.points ?? null, less(rb?.points ?? null, ra?.points ?? null), ra?.wins ?? null, rb?.wins ?? null] };
    });

    // Round by round
    const calendar = racesOf(c, seasonA).map((a) => ({ a, b: p.to.get(a) ?? -1 }));
    const ranA = new Set(yearA.map((r) => r.raceId));
    const ranB = new Set(yearB.map((r) => r.raceId));
    const rounds = calendar.filter((r) => ranA.has(r.a) || ranB.has(r.b));
    const axis = rounds.map((r, i) => ({ label: c.nodes[r.a].n, short: `${i + 1}`, node: r.a }));
    const running = (l: CoreResult[], k: Kind, key: number, ran: ReadonlySet<number>, of: (r: { a: number; b: number }) => number) => { let n = 0; return rounds.map((r) => (ran.has(of(r)) ? (n = tidy(n + sum(l.filter((q) => q.raceId === of(r) && idOf(q, k) === key).map((q) => q.points)))) : null)); };
    const leaders = everyone(p, [...rankA.keys()].slice(0, 4), [...rankB.keys()].slice(0, 4));
    const course: Series[] = leaders.flatMap(({ a, b }): Series[] => [
      ...(rankA.has(a) ? [{ name: `${brief(c, a)}, A`, node: a, color: colour(c, a, seasonA), v: running(yearA, kind, a, ranA, (r) => r.a) }] : []),
      ...(rankB.has(b) ? [{ name: `${brief(o, b)}, B`, ...(a >= 0 ? { node: a } : {}), color: colour(o, b, seasonB), dash: true, v: running(yearB, kind, b, ranB, (r) => r.b) }] : []),
    ]);
    const winner = (l: CoreResult[], race: number) => l.find((r) => r.raceId === race && r.session === "race" && r.finishPosition === 1)?.driverId ?? -1;
    const pole = (k: Core, race: number) => qualifyingFacts(k).find((q) => q.raceId === race && q.position === 1)?.driverId ?? -1;
    const level = (r: { a: number; b: number }) => {
      if (!ranA.has(r.a) || !ranB.has(r.b)) return null;
      const there = new Map(yearB.filter((q) => q.raceId === r.b && q.session === "race").map((q) => [q.driverId, q.finishPosition]));
      return yearA.filter((q) => q.raceId === r.a && q.session === "race" && q.finishPosition != null && there.get(p.to.get(q.driverId) ?? -1) === q.finishPosition).length;
    };
    const known = new Map(t.common.map((r) => [r.a, r.same]));

    // Totals of everyone
    const people = everyone(p, [...totalA].sort((a, b) => b[1].points - a[1].points).map(([i]) => i), [...totalB].sort((a, b) => b[1].points - a[1].points).map(([i]) => i));
    const cars = everyone(p, [...teamsA].sort((a, b) => b[1].points - a[1].points).map(([i]) => i), [...teamsB].sort((a, b) => b[1].points - a[1].points).map(([i]) => i));
    const cloud = (list: { a: number; b: number }[], a: typeof totalA, b: typeof totalB) => list.flatMap((r) => { const [v, w] = [a.get(r.a)?.points, b.get(r.b)?.points]; return v == null || w == null ? [] : [{ label: brief(c, r.a), node: r.a, color: colour(c, r.a), x: v, y: w }]; });
    const spread = (list: { a: number; b: number }[], a: typeof totalA, b: typeof totalB) => { const points = cloud(list, a, b); return points.length > 3 ? [{ is: "scatter" as const, title: "Points in A across, in B up", x: { label: "Points in A", f: "points" as const }, y: { label: "Points in B", f: "points" as const }, points }] : []; };

    // One driver or constructor, one race
    const asked = x.nodes[0];
    const askedKind = asked == null ? null : c.nodes[asked].k;
    const who = askedKind === "driver" || askedKind === "team" ? asked : (rankA.keys().next().value ?? raced(c, "driver")[0]);
    const whoKind = c.nodes[who]?.k === "team" ? "team" : "driver";
    const whoB = p.to.get(who) ?? -1;
    const best = (l: CoreResult[], race: number, key: number) => l.filter((r) => r.raceId === race && r.session === "race" && idOf(r, whoKind) === key).sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99))[0];
    const paid = (l: CoreResult[], race: number, key: number) => { const m = l.filter((r) => r.raceId === race && idOf(r, whoKind) === key); return m.length ? tidy(sum(m.map((r) => r.points))) : null; };
    const [sumA, sumB] = [(whoKind === "driver" ? totalA : teamsA).get(who) ?? NOTHING, (whoKind === "driver" ? totalB : teamsB).get(whoB) ?? NOTHING];
    const figure = (label: string, a: Cell, b: Cell, f: Format) => ({ label, value: fmtCell(a, f), sub: `B: ${fmtCell(b, f)}` });
    const race = askedKind === "race" ? asked : (rounds.findLast((r) => ranA.has(r.a) && ranB.has(r.b))?.a ?? t.common.at(-1)?.a ?? -1);
    const raceB = p.to.get(race) ?? -1;
    const [gridA, gridB] = [[...allA], [...allB]].map((l, i) => l.filter((r) => r.raceId === (i ? raceB : race) && r.session === "race").sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99) || (b.lapsCompleted ?? 0) - (a.lapsCompleted ?? 0)));
    const line = everyone(p, gridA.map((r) => r.driverId), gridB.map((r) => r.driverId));
    const raceControl: Control = { id: "node", label: "Race", value: race >= 0 ? keyOf(c, race) : "", options: t.common.map((r): [string, string] => [keyOf(c, r.a), c.nodes[r.a].n]).reverse(), only: ["race"] };

    const both = count === "both" ? "in both" : "in either";
    const change = new Set(t.common.flatMap((r) => (r.same ? [] : [r.a])));
    return {
      title: "Compare saves", sub: `A is ${c.career.name}${c.career.asOf ? `, ${fmtDate(c.career.asOf.slice(0, 10))}` : ""}. B is ${other.label}${o.career.asOf ? `, ${fmtDate(o.career.asOf.slice(0, 10))}` : ""}`, href: "/compare/saves",
      nodes: [...elsewhere.map((m) => m.a), ...change], refs: results(c).filter((r) => change.has(r.raceId)).map((r) => r.ref),
      controls: [
        ...(t.common.length ? [{ id: "count", label: "Races counted", value: count, options: [["both", "Races of both"], ["all", "All races"]] as [string, string][], only: ["table", "rounds", "drivers", "teams", "one"] }] : []),
        ...(open.length > 1 ? [{ id: "year", label: "Season", value: yearOf(c, seasonA), options: open.map((s): [string, string] => [yearOf(c, s), yearOf(c, s)]).reverse(), only: ["table", "rounds", "one"] }] : []),
        { id: "of", label: "Championship", value: kind === "team" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]], only: ["table", "rounds"] },
        { ...pickControl(c, "node", "Driver or constructor", [...raced(c, "driver"), ...raced(c, "team")], [who]), only: ["one"] }, raceControl,
      ],
      views: [
        { id: "overview", label: "Overview", blocks: [
          { is: "figures", items: [{ label: "Races in both", value: String(t.common.length), ...(t.common.length ? { sub: `${t.common.filter((r) => r.same).length} ended the same` } : {}) }, { label: "First that differs", value: one || !t.common.length ? "—" : raceName(c, t.common[t.alike].a).replace(/ Grand Prix$/, ""), ...(one || !t.common.length ? {} : { sub: fmtDate(isoDay(results(c).find((r) => r.raceId === t.common[t.alike].a)!.day)), node: t.common[t.alike].a }) }, { label: "Drive for another constructor", value: moved.length ? String(elsewhere.length) : "—", sub: moved.length ? `of ${moved.length} drivers in both` : "no driver raced in both" }] },
          table([C("What", "text"), C("A", "text"), C("B", "text")], told.map((v): Row => ({ v })), `${kinship(c, o)} Things are matched by name, people by name and birthday.`),
          ...(furthest.length ? [table([C("What", "text"), C("Whose", "node"), C("A", "text"), C("B", "text"), C("Apart", "text")], furthest, `The largest difference of each kind among what both have. ${counted}.`, "Furthest apart")] : []),
        ] },
        ...(field.length ? [{ id: "table", label: "Championship", blocks: [
          table([C(kind === "team" ? "Constructor" : "Driver", "node"), ...(kind === "driver" ? [C("Constructor A", "node"), C("Constructor B", "text")] : []), ...PAIR("Place"), ...PAIR("Points", "points", { bar: true }), C("B to A", "points", { signed: true, tip: "Points in B less points in A" }), ...PAIR("Wins")], standing, `${counted}: ${ranA.size} of ${year} in A, ${ranB.size} in B.`),
        ] }] : []),
        ...(rounds.length ? [{ id: "rounds", label: "Round by round", blocks: [
          ...(rounds.length > 1 && course.length ? [{ is: "lines" as const, title: `Points ${year}: A drawn through, B broken`, x: axis, y: { label: "Points", f: "points" as const }, series: course }] : []),
          table([C("Race", "node"), C("Winner A", "node"), C("Winner B", "text"), C("Pole A", "node"), C("Pole B", "text"), C("Same place", "int", { tip: "Drivers who finished the race in the same place in both", bar: true }), C("The same", "bool", { tip: "Every place and every point is the same, sprint included" })], rounds.map((r): Row => ({ node: r.a, v: [r.a, winner(yearA, r.a), nameB(winner(yearB, r.b)), pole(c, r.a), nameB(r.b >= 0 ? pole(o, r.b) : -1), level(r), known.get(r.a) ?? null] })), "A pole is known only for the season the save was made in: the game deletes older qualifying."),
        ] }] : []),
        ...(people.length ? [{ id: "drivers", label: "Drivers", blocks: [
          ...spread(people, totalA, totalB),
          table([C("Driver", "node"), C("Constructor A", "node"), C("Constructor B", "text"), ...PAIR("Points", "points"), C("B to A", "points", { signed: true, tip: "Points in B less points in A" }), ...PAIR("Wins"), ...PAIR("Podiums"), ...PAIR("Average finish", "num"), ...PAIR("Rating", "num", { tip: "Mean of the ratings, at the date of the save" }), ...PAIR("Salary", "money")], people.map(({ a, b }): Row => { const [m, n] = [totalA.get(a) ?? NOTHING, totalB.get(b) ?? NOTHING]; return { node: a >= 0 ? a : undefined, color: a >= 0 ? colour(c, a) : colour(o, b), v: [cell(a, b), a >= 0 ? teamOf(c, a) : null, b >= 0 ? nameB(teamOf(o, b)) : null, m.points, n.points, less(n.points, m.points), m.wins, n.wins, m.podiums, n.podiums, m.finish, n.finish, a >= 0 ? ratingMean(c, a) : null, b >= 0 ? ratingMean(o, b) : null, a >= 0 ? salary(c, a) : null, b >= 0 ? salary(o, b) : null] }; }), `Everyone who raced ${both}. ${counted}. The constructor is that of the last race.`),
        ] }] : []),
        ...(cars.length ? [{ id: "teams", label: "Constructors", blocks: [
          ...spread(cars, teamsA, teamsB),
          table([C("Constructor", "node"), ...PAIR("Points", "points"), C("B to A", "points", { signed: true, tip: "Points in B less points in A" }), ...PAIR("Wins"), ...PAIR("Podiums"), ...PAIR("Balance", "money"), ...PAIR("Buildings", "num", { tip: "Mean level of the facilities, at the date of the save" })], cars.map(({ a, b }): Row => { const [m, n] = [teamsA.get(a) ?? NOTHING, teamsB.get(b) ?? NOTHING]; return { node: a >= 0 ? a : undefined, color: a >= 0 ? c.nodes[a].c : o.nodes[b].c, v: [cell(a, b), m.points, n.points, less(n.points, m.points), m.wins, n.wins, m.podiums, n.podiums, a >= 0 ? balance(c, a) : null, b >= 0 ? balance(o, b) : null, a >= 0 ? buildings(c, a) : null, b >= 0 ? buildings(o, b) : null] }; }), `${counted}. A constructor with another name in the other save stands in a row of its own.`),
        ] }] : []),
        ...(who != null && who >= 0 ? [{ id: "one", label: brief(c, who), blocks: [
          { is: "figures" as const, items: [figure("Points, A", sumA.points, sumB.points, "points"), figure("Wins, A", sumA.wins, sumB.wins, "int"), figure("Podiums, A", sumA.podiums, sumB.podiums, "int"), figure("Average finish, A", sumA.finish, sumB.finish, "num")] },
          ...(rounds.length > 1 ? [{ is: "lines" as const, title: `${whoKind === "team" ? "Best finish" : "Finish"} ${year}: A drawn through, B broken`, x: axis, y: { label: "Place", f: "int" as const, places: true }, series: [{ name: "A", node: who, color: colour(c, who, seasonA), v: rounds.map((r) => best(yearA, r.a, who)?.finishPosition ?? null) }, ...(whoB >= 0 ? [{ name: "B", color: colour(o, whoB, seasonB), dash: true, v: rounds.map((r) => best(yearB, r.b, whoB)?.finishPosition ?? null) }] : [])] }] : []),
          table([C("Race", "node"), ...PAIR("Grid"), ...PAIR("Finish", "text"), ...PAIR("Points", "points"), C("B to A", "points", { signed: true, tip: "Points in B less points in A" })], rounds.map((r): Row => { const [m, n] = [best(yearA, r.a, who), best(yearB, r.b, whoB)]; const [v, w] = [paid(yearA, r.a, who), paid(yearB, r.b, whoB)]; return { node: r.a, v: [r.a, m?.gridPosition ?? null, n?.gridPosition ?? null, m ? placeText(m) : null, n ? placeText(n) : null, v, w, less(w, v)] }; }), whoB < 0 ? `${name(c, who)} is not in B.` : `Figures above: ${counted.toLowerCase()}. Rounds of ${year}, sprint points included.`),
        ] }] : []),
        ...(race >= 0 && raceB >= 0 ? [{ id: "race", label: raceName(c, race).replace(/ Grand Prix$/, ""), blocks: [
          table([C("Driver", "node"), C("Constructor A", "node"), C("Constructor B", "text"), ...PAIR("Grid"), ...PAIR("Finish", "text"), C("Places", "int", { signed: true, tip: "Places better in B than in A" }), ...PAIR("Points", "points")], line.map(({ a, b }): Row => { const [m, n] = [gridA.find((r) => r.driverId === a), gridB.find((r) => r.driverId === b)]; return { node: a >= 0 ? a : undefined, color: a >= 0 ? colour(c, a, seasonA) : colour(o, b, seasonB), v: [cell(a, b), m?.teamId ?? null, n ? nameB(n.teamId) : null, m?.gridPosition ?? null, n?.gridPosition ?? null, m ? placeText(m) : null, n ? placeText(n) : null, less(m?.finishPosition ?? null, n?.finishPosition ?? null), m?.points ?? null, n?.points ?? null] }; }), known.get(race) ? "The race ended the same in both." : undefined, c.nodes[race].n),
        ] }] : []),
      ],
    };
  },
};
