import { ageInYear, ageOn, classified, duels, ELO_K, ELO_MIN, ELO_START, eloOrder, eloRatings, eloSwing, gridSlots, gridToFinish, raceOrderChange, rollingPoints, runs, SCALES, sharedPodiums, SPLIT_MIN, splitBy, standingsUnder } from "@/lib/analytics/patterns";
import { constructorStandings, driverStandings } from "@/lib/analytics/standings";
import { effectiveNumber, mean } from "@/lib/analytics/statistics";
import { rulesFromResults, titleHistory, type CalendarRound } from "@/lib/analytics/title";
import { lives, pastStarts, REACH, sourceOf, startsOf, timeText, type Start, type Time } from "../earlier";
import { circuitOf, finished, once, qualifyingFacts, results, type CoreResult } from "../facts";
import { fmtCell, isoDay, type Core } from "../model";
import { runOf } from "../run";
import type { Cell } from "../types";
import { brief, C, colour, dashes, factOf, heat, name, num, raceName, racesOf, reach, roundAxis, seasonOfRace, seasonsRun, SPANS, sum, table, teamOf, thing, tidy, until, yearOf } from "./base";
import type { Block, Control, Ctx, MatrixCell, Row, Screen, ScreenDef, Series } from "./types";

type Kind = "driver" | "team";
const KINDS: Record<string, [string, string]> = { constructors: ["of", "teams"], teams: ["of", "teams"], drivers: ["of", "drivers"] };
const kindOf = (x: Ctx): Kind => (x.opt("of") === "teams" ? "team" : "driver");
const kindControl = (k: Kind): Control => ({ id: "of", label: "Championship", value: k === "team" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]] });
const share = (v: number | null | undefined) => (v == null ? null : Math.round(v * 1000) / 1000);
const r2 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 100) / 100);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const mainOf = (l: CoreResult[]) => l.filter((r) => r.session === "race");
const starts = (l: CoreResult[]) => l.filter((r) => r.session === "race" && r.status !== "dns");

/** Drivers or constructors of a list, in the order of their points. */
const order = (l: CoreResult[], k: Kind = "driver") => (k === "driver" ? driverStandings(l) : constructorStandings(l)).map((r) => r.key);
const ranHere = (c: Core) => results(c).length > 0;

/** Rounds of a season as the arithmetic of the title needs them. A race counts as run once it has a result by that day. */
export function calendarOf(c: Core, season: number, day = Infinity): CalendarRound[] {
  const run = new Set(until(results(c), day).filter((r) => r.session === "race").map((r) => r.raceId));
  return racesOf(c, season).map((r, i) => ({ round: i + 1, completed: run.has(r), sprint: factOf(c, r, "Sprint weekend") === true || factOf(c, r, "Sprint weekend") === "true" }));
}
export function titleOf(c: Core, season: number, k: Kind, day = Infinity) {
  const list = until(results(c), day).filter((r) => r.seasonId === season);
  const rules = rulesFromResults(list);
  return rules && titleHistory(list, calendarOf(c, season, day), rules, k === "driver" ? "driver" : "constructor", k === "driver" ? driverStandings : constructorStandings);
}

const title: ScreenDef = {
  id: "title", words: ["title race", "title fight", "title"], label: "Title race", about: "Who led, by how much, and the round after which nobody could catch up", group: "Patterns", season: true,
  words2: { ...KINDS, ...SPANS }, views: [["lead", "Lead"], ["rounds", "Round by round"], ["seasons", "Every season"]], has: ranHere,
  build(c, x) {
    const k = kindOf(x);
    const reached = reach(c, x, "season");
    if (reached.all) return everyTitle(c, x, k, reached);
    const h = titleOf(c, x.season, k, x.until);
    if (!h?.rounds.length) return null;
    const races = racesOf(c, x.season);
    const axis = h.rounds.map((r) => ({ label: name(c, races[r.round - 1]), short: `${r.round}`, node: races[r.round - 1] }));
    const last = h.rounds.at(-1)!;
    const over = finished(c, x.season, x.until);
    const list = until(results(c), x.until).filter((r) => r.seasonId === x.season);
    const tables = new Map(h.rounds.map((r) => [r.round, new Map((k === "driver" ? driverStandings : constructorStandings)(list.filter((q) => q.round <= r.round)).map((q) => [q.key, q.points]))]));
    const top = (k === "driver" ? driverStandings : constructorStandings)(list).slice(0, 2).map((r) => r.key);
    const duel = top.length === 2 ? runOf(c, k, [top[0], top[1]], list, null, x.season) : null;
    const gap = (d: number, round: number) => { const t = tables.get(round)!; const own = t.get(d); const rest = [...t].flatMap(([e, p]) => (e === d ? [] : [p])); return own == null || !rest.length ? null : tidy(own - Math.max(...rest)); };
    return {
      title: `Title race ${yearOf(c, x.season)}`, sub: h.clinchRound != null ? `Decided after round ${h.clinchRound} of ${races.length}` : `Open after round ${last.round} of ${races.length}`,
      href: `/seasons/${c.nodes[x.season].id}`, controls: [...reached.controls, kindControl(k)], nodes: top.length === 2 ? top : [...new Set(h.rounds.map((r) => r.leader))],
      refs: list.filter((r) => top.includes(k === "driver" ? r.driverId : r.teamId)).map((r) => r.ref),
      run: duel && { ...duel, decided: h.clinchRound == null ? null : duel.steps.findIndex((q) => q.race === races[h.clinchRound! - 1]) },
      views: [
        { id: "lead", label: "Lead", blocks: [
          { is: "figures", items: [{ label: over ? "Champion" : "Leads", value: brief(c, last.leader), node: last.leader }, { label: "Lead", value: `${fmtCell(last.lead, "points")} points` }, { label: "Changes of the lead", value: String(h.leadChanges), sub: `${h.leaders} ${h.leaders === 1 ? "leader" : "leaders"}` }, { label: h.clinchRound != null ? "Decided" : "Can still win", value: h.clinchRound != null ? `Round ${h.clinchRound}` : String(last.alive), sub: h.clinchRound != null ? `${races.length - h.clinchRound} to go` : `${fmtCell(last.available, "points")} points left` }] },
          { is: "lines", title: "Points ahead of the best of the others", x: axis, y: { label: "Points", f: "points", signed: true }, series: [...new Set(h.rounds.map((r) => r.leader))].map((d): Series => ({ ...thing(c, d, x.season), v: h.rounds.map((r) => gap(d, r.round)) })), note: "Everyone who led at some point. Above zero: in the lead by so many points. Below: so many behind." },
          ...(h.rounds.every((r) => r.alive === h.rounds[0].alive) ? [] : [{ is: "lines" as const, title: "Who could still win", x: axis, y: { label: k === "driver" ? "Drivers" : "Constructors", f: "int" as const }, steps: true, series: [{ name: "Still able to win", v: h.rounds.map((r) => r.alive) }], note: "Everyone whose points, with everything still to be won, reach the leader. It says what is possible, not what is likely." }]),
        ] },
        { id: "rounds", label: "Round by round", blocks: [table([C("", "int", { tip: "Round" }), C("Race", "node"), C("Leader", "node"), C("Lead", "points", { bar: true }), C("Changed", "bool", { tip: "Someone else led after the round before" }), C("Points left", "points", { tip: "Most that one entrant could still score" }), C("Can still win", "int")],
          h.rounds.map((r, i) => ({ node: races[r.round - 1], color: colour(c, r.leader, x.season), mark: h.clinchRound === r.round, v: [r.round, races[r.round - 1], r.leader, r.lead, i ? h.rounds[i - 1].leader !== r.leader : null, r.available, r.alive] })), h.clinchRound != null ? `Marked: round ${h.clinchRound}, after which nobody could catch the leader.` : undefined)] },
      ],
    };
  },
};
/** Every title fight of the career, one behind the other. */
function everyTitle(c: Core, x: Ctx, k: Kind, { controls, seasons, sub }: ReturnType<typeof reach>): Screen | null {
  const fights = seasons.flatMap((s) => { const t = titleOf(c, s, k, x.until); return t?.rounds.length ? [{ s, t, end: t.rounds.at(-1)!, races: racesOf(c, s), over: finished(c, s, x.until) }] : []; });
  if (!fights.length) return null;
  const steps = fights.flatMap((f) => {
    const list = until(results(c), x.until).filter((r) => r.seasonId === f.s);
    return f.t.rounds.map((r) => ({ f, r, race: f.races[r.round - 1], points: new Map((k === "driver" ? driverStandings : constructorStandings)(list.filter((q) => q.round <= r.round)).map((q) => [q.key, q.points])) }));
  });
  const led = new Map(fights.map((f) => [f.s, new Set(f.t.rounds.map((r) => r.leader))]));
  const gap = (d: number, e: (typeof steps)[number]) => { if (!led.get(e.f.s)!.has(d)) return null; const own = e.points.get(d); const rest = [...e.points].flatMap(([i, p]) => (i === d ? [] : [p])); return own == null || !rest.length ? null : tidy(own - Math.max(...rest)); };
  const leaders = [...new Set(steps.map((e) => e.r.leader))];
  const won = Map.groupBy(fights.filter((f) => f.over), (f) => f.end.leader);
  const near = [...fights].filter((f) => f.over).sort((a, b) => a.end.lead - b.end.lead)[0];
  return {
    title: "Title races", sub, controls: [...controls, kindControl(k)], href: "/seasons", nodes: leaders,
    views: [
      { id: "lead", label: "Lead", blocks: [
        { is: "figures", items: [
          ...[...won].sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([d, l]) => ({ label: l.length > 1 ? `${l.length} titles` : "Champion", value: brief(c, d), sub: l.map((f) => yearOf(c, f.s)).join(", "), node: d })),
          ...fights.filter((f) => !f.over).slice(-1).map((f) => ({ label: `Leads ${yearOf(c, f.s)}`, value: brief(c, f.end.leader), sub: `by ${fmtCell(f.end.lead, "points")} points`, node: f.end.leader })),
          ...(near && fights.filter((f) => f.over).length > 1 ? [{ label: "Closest", value: yearOf(c, near.s), sub: `${fmtCell(near.end.lead, "points")} points`, node: near.s }] : []),
        ] },
        { is: "lines", title: "Points ahead of the best of the others", x: roundAxis(c, steps.map((e) => e.race)), y: { label: "Points", f: "points", signed: true }, series: leaders.map((d): Series => ({ ...thing(c, d), v: steps.map((e) => gap(d, e)) })), note: "Everyone who led that season at some point. Above zero: in the lead by so many points. It begins again with every season." },
      ] },
      { id: "rounds", label: "Round by round", blocks: [table([C("Race", "node"), C("Leader", "node"), C("Lead", "points", { bar: true }), C("Changed", "bool", { tip: "Someone else led after the round before" }), C("Points left", "points", { tip: "Most that one entrant could still score" }), C("Can still win", "int")],
        steps.map((e, i) => ({ node: e.race, color: colour(c, e.r.leader, e.f.s), mark: e.f.t.clinchRound === e.r.round, v: [e.race, e.r.leader, e.r.lead, i && steps[i - 1].f === e.f ? steps[i - 1].r.leader !== e.r.leader : null, e.r.available, e.r.alive] })).reverse(), "The newest first. Marked: the race after which nobody could catch the leader.")] },
      { id: "seasons", label: "Every season", blocks: [table([C("Season", "node"), C(k === "driver" ? "Champion" : "Champions", "node", { tip: "Of a season that is not over: the leader" }), C("Lead", "points"), C("Decided", "int", { tip: "Round after which nobody could catch the leader" }), C("Rounds", "int"), C("Changes of the lead", "int"), C("Leaders", "int"), C("Largest lead", "points")],
        fights.map((f) => ({ node: f.s, color: colour(c, f.end.leader, f.s), mark: f.over, v: [f.s, f.end.leader, f.end.lead, f.t.clinchRound, f.races.length, f.t.leadChanges, f.t.leaders, f.t.largestLead?.points ?? null] })), "Marked: seasons that are over.")] },
    ],
  };
}

const elo: ScreenDef = {
  id: "elo", words: ["elo rating", "elo", "strength"], label: "Elo rating", about: "Strength of every driver from finishing orders, against teammates or the whole field", group: "Patterns", season: true, size: "wide",
  takes: { kinds: ["driver"], max: 8 }, words2: { ...SPANS, teammates: ["among", "mates"], field: ["among", "field"] },
  views: [["table", "Table"], ["course", "Course"], ["change", "Change"]], has: (c) => eloOf(c, "mates").steps.length >= ELO_MIN,
  build(c, x) {
    const among = x.opt("among") === "field" ? "field" : "mates";
    const e = x.until === Infinity ? eloOf(c, among) : eloRatings(until(results(c), x.until), among);
    const ranked = eloOrder(e);
    if (!ranked.length) return { title: "Elo rating", sub: `From ${ELO_MIN} compared races of a driver on.`, views: [] };
    const [half, twice] = once(c, `elo swing ${among} ${x.until}`, () => eloSwing(until(results(c), x.until), among));
    const before = new Map<number, number>();
    const inYear = new Set<number>();
    for (const s of e.steps) { const now = s.seasonId === x.season; for (const [d, v] of s.after) if (now) inYear.add(d); else if (yearOf(c, s.seasonId) < yearOf(c, x.season)) before.set(d, v); }
    // The rating always carries the whole career. What can be chosen is the time over which its change is shown.
    const { all: whole, controls } = reach(c, x, "all");
    const change = (d: number) => { if (whole) return Math.round(e.table.get(d)!.rating - ELO_START); if (!inYear.has(d)) return null; const l = e.steps.filter((s) => s.seasonId === x.season && s.after.has(d)); return Math.round(l.at(-1)!.after.get(d)! - (before.get(d) ?? ELO_START)); };
    const during = whole ? "In the career" : `In ${yearOf(c, x.season)}`;
    const chosen = x.nodes.length ? x.nodes : ranked.slice(0, 8).map(([d]) => d);
    const dash = dashes(c, chosen);
    const all = ranked.map(([d]) => d);
    const moved = ranked.flatMap(([d]) => { const v = change(d); return v == null ? [] : [{ d, v }]; }).sort((a, b) => b.v - a.v);
    const left = e.table.size - ranked.length;
    return {
      title: "Elo rating", sub: among === "mates" ? "Teammates compared, so the car is the same on both sides" : "Everyone compared, so the car is part of it",
      controls: [{ id: "among", label: "Compared with", value: among, options: [["mates", "Teammates"], ["field", "The field"]] }, ...controls.map((k) => ({ ...k, label: "Change", only: ["table", "change"] })), { id: "node", label: "Drivers", value: chosen.map((d) => `driver:${c.nodes[d].id}`).join(","), options: all.map((d): [string, string] => [`driver:${c.nodes[d].id}`, c.nodes[d].n]), many: 8, only: ["course"] }],
      nodes: chosen,
      views: [
        { id: "table", label: "Table", blocks: [table([C("#"), C("Driver", "node"), C("Constructor", "node"), C("Rating", "int", { bar: true }), C(during, "int", { signed: true, tip: whole ? `Change since the start of the career, from ${ELO_START}` : "Change of the rating over the season" }), C("Highest", "int"), C("Races", "int", { tip: "Races with someone to compare with" }), C("Ahead", "share", { tip: "Share of the rivals beaten" })],
          ranked.map(([d, v], i): Row => ({ node: d, color: colour(c, d), v: [i + 1, d, teamOf(c, d), Math.round(v.rating), change(d), Math.round(v.peak), v.races, share(v.won / v.compared)] })),
          `Everyone starts at ${ELO_START}. After a race a rating moves by ${ELO_K} × (share of rivals beaten − share expected from the ratings). A model of Fusion, not a value of the game.${half == null || twice == null ? "" : ` The step is a choice: with half of it ${pct(half)} of the pairs in this order change places, with twice of it ${pct(twice)}.`}${left ? ` ${left} drivers with fewer than ${ELO_MIN} compared races are left out.` : ""}`)] },
        { id: "course", label: "Course", blocks: [{ is: "lines", x: roundAxis(c, e.steps.map((s) => s.raceId)), y: { label: "Rating", f: "int" }, series: chosen.map((d, i) => { let now: number | null = null; return { ...thing(c, d), dash: dash[i], v: e.steps.map((s) => { const v = s.after.get(d); if (v != null) now = Math.round(v); return now; }) }; }), note: "A line rests while a driver was not compared." }] },
        ...(moved.length ? [{ id: "change", label: "Change", blocks: [{ is: "bars" as const, f: "int" as const, signed: true, title: whole ? "Change of the rating since the start of the career" : `Change of the rating in ${yearOf(c, x.season)}`, items: moved.map(({ d, v }) => ({ label: brief(c, d), node: d, color: colour(c, d, whole ? -1 : x.season), v: [v] })) }] }] : []),
      ],
    };
  },
};
/** Ratings over the whole career, worked out once. */
export const eloOf = (c: Core, among: "mates" | "field") => once(c, `elo ${among}`, () => eloRatings(results(c), among));

const gridvalue: ScreenDef = {
  id: "gridvalue", words: ["grid value", "grid places", "start value"], label: "Grid value", about: "What each place on the grid was worth: wins, podiums, points and where it ended", group: "Patterns", season: true,
  words2: SPANS, views: [["slots", "By place"], ["matrix", "Grid to finish"], ["points", "Points"]], has: (c) => gridSlots(results(c)).length > 5,
  build(c, x) {
    const r = reach(c, x, "all");
    const slots = gridSlots(r.list);
    if (!slots.length) return null;
    const to = gridToFinish(r.list);
    const last = Math.max(...[...to.values()].flatMap((m) => [...m.keys()]));
    const most = Math.max(...[...to.values()].flatMap((m) => [...m].flatMap(([p, l]) => (p ? [l.length] : []))));
    const cell = (slot: number, p: number): MatrixCell | null => {
      const l = to.get(slot)?.get(p) as CoreResult[] | undefined;
      if (!l) return null;
      return { t: String(l.length), tone: p ? heat(l.length, 0, most) : "ret", tip: `P${slot} to ${p ? `P${p}` : "a retirement"}: ${l.length} ${l.length === 1 ? "time" : "times"}, last ${name(c, l.at(-1)!.driverId)}, ${name(c, l.at(-1)!.raceId)}`, node: l.at(-1)!.raceId };
    };
    return {
      title: `Grid value${r.title}`, sub: r.sub, controls: r.controls,
      views: [
        { id: "slots", label: "By place", blocks: [table([C("Grid"), C("Starts"), C("Finish", "num", { tip: "Average place of those classified", best: "low" }), C("Wins"), C("Podiums", "share", { bar: true }), C("In the points", "share", { bar: true }), C("Points a start", "num", { best: "high" }), C("Retired")], slots.map((s) => ({ v: [s.slot, s.starts, r2(s.finish), s.wins, share(s.podiums / s.starts), share(s.scored / s.starts), r2(s.points), s.retired] })), "It holds the car as well as the place: the fastest cars start in front.")] },
        { id: "matrix", label: "Grid to finish", blocks: [{ is: "matrix", corner: "Grid", cols: [...Array.from({ length: last }, (_, i) => ({ label: `Finished P${i + 1}`, short: `${i + 1}` })), { label: "Retired", short: "Ret" }], rows: slots.map((s) => ({ label: `P${s.slot}` })), cells: slots.map((s) => [...Array.from({ length: last }, (_, i) => cell(s.slot, i + 1)), cell(s.slot, 0)]), note: "How often a start from that row ended in that column." }] },
        { id: "points", label: "Points", blocks: [{ is: "bars", f: "num", title: "Race points for each start", items: slots.map((s) => ({ label: `P${s.slot}`, v: [r2(s.points)!] })) }] },
      ],
    };
  },
};

/** Change of order of every race that has one, by date. */
export const changesOf = (c: Core) => once(c, "order changes", () => [...Map.groupBy(mainOf(results(c)), (r) => r.raceId)].flatMap(([race, l]) => { const v = raceOrderChange(l); return v == null ? [] : [{ race, v, l, day: l[0].day, season: l[0].seasonId }]; }));
const rainAt = (c: Core, r: number) => { const v = factOf(c, r, "Rain in the race"); return typeof v === "boolean" ? v : null; };
const safetyAt = (c: Core, r: number) => { const v = num(factOf(c, r, "Safety cars")); return v == null ? null : v > 0; };
const shuffle: ScreenDef = {
  id: "shuffle", words: ["order changes", "shuffles", "order change"], label: "Order changes", about: "How much the race turned the grid around, by race, circuit and weather", group: "Patterns", season: true,
  words2: SPANS, views: [["races", "Races"], ["circuits", "Circuits"], ["why", "What went with it"]], has: (c) => changesOf(c).length > 2,
  build(c, x) {
    const r = reach(c, x, "all");
    const list = until(changesOf(c), x.until).filter((e) => r.all || e.season === x.season);
    if (!list.length) return null;
    const ranked = [...list].sort((a, b) => b.v - a.v);
    const circuits = [...Map.groupBy(until(changesOf(c), x.until), (e) => circuitOf(c, e.race))].filter(([n]) => n >= 0).map(([n, l]) => ({ n, l, v: mean(l.map((e) => e.v))!, first: l.filter((e) => e.l.some((q) => q.finishPosition === 1 && q.gridPosition === 1)).length })).sort((a, b) => b.v - a.v);
    const kinds: [string, (n: number) => boolean | null][] = [["Rain", (n) => rainAt(c, n)], ["A safety car", (n) => safetyAt(c, n)], ["A sprint weekend", (n) => { const v = factOf(c, n, "Sprint weekend"); return typeof v === "boolean" ? v : null; }]];
    const why = kinds.flatMap(([label, of]) => [true, false].flatMap((yes) => { const l = until(changesOf(c), x.until).filter((e) => of(e.race) === yes); return l.length ? [{ v: [yes ? label : `No ${label.replace(/^A /, "").toLowerCase()}`, l.length, share(mean(l.map((e) => e.v))), r2(mean(l.map((e) => e.l.filter((q) => q.status === "dnf").length))), r2(mean(l.flatMap((e) => e.l.find((q) => q.finishPosition === 1)?.gridPosition ?? [])))] as Cell[] }] : []; }));
    const NOTE = "0% is the order of the grid, 100% its reverse; about 50% is what chance would give. Classified cars only.";
    return {
      title: `Order changes${r.title}`, sub: `${r.sub}, ${pct(mean(list.map((e) => e.v))!)} on average`, controls: r.controls.map((k) => ({ ...k, only: ["races"] })), nodes: ranked.slice(0, 5).map((e) => e.race),
      views: [
        { id: "races", label: "Races", blocks: [{ is: "bars", f: "share", title: "Pairs of cars that changed places between grid and flag", items: ranked.slice(0, 40).map((e) => ({ label: r.all ? name(c, e.race) : raceName(c, e.race), node: e.race, color: colour(c, e.l.find((q) => q.finishPosition === 1)?.driverId ?? -1, e.season), v: [share(e.v)!] })), note: NOTE }] },
        { id: "circuits", label: "Circuits", blocks: [table([C("Circuit", "node"), C("Races"), C("Order changed", "share", { bar: true }), C("Won from first", "text", { tip: "Races won by the car that started first" })], circuits.map((e) => ({ node: e.n, v: [e.n, e.l.length, share(e.v), `${e.first} of ${e.l.length}`] })), `Every season. ${NOTE}`)] },
        ...(why.length ? [{ id: "why", label: "What went with it", blocks: [table([C("Races with", "text"), C("Races"), C("Order changed", "share", { bar: true }), C("Retired a race", "num"), C("Winner's grid", "num", { tip: "Average grid place of the winner" })], why, "Every season. What happened together, not what caused it; few races make a weak comparison.")] }] : []),
      ],
    };
  },
};

const duel: ScreenDef = {
  id: "duels", words: ["head to head", "who beats whom"], label: "Duels", about: "Every driver against every other: races, qualifying and shared podiums", group: "Patterns", season: true, size: "wide",
  words2: SPANS, views: [["race", "Races"], ["qualifying", "Qualifying"], ["podiums", "Shared podiums"]], has: ranHere,
  build(c, x) {
    const r = reach(c, x, "all");
    const field = order(r.list).filter((d) => starts(r.list).some((q) => q.driverId === d)).slice(0, 24);
    if (field.length < 2) return null;
    const matrix = (cells: (a: number, b: number) => MatrixCell | null, note: string, who = field): Block => ({ is: "matrix", corner: "Ahead of", cols: who.map((d) => ({ label: name(c, d), short: brief(c, d).slice(0, 3).toUpperCase(), node: d })), rows: who.map((d) => ({ label: brief(c, d), node: d, color: colour(c, d, r.season) })), cells: who.map((a) => who.map((b) => (a === b ? null : cells(a, b)))), note });
    const count = (m: ReturnType<typeof duels>, what: string) => (a: number, b: number): MatrixCell | null => { const d = m.get(a)?.get(b); return d ? { t: String(d.ahead), tone: heat(d.ahead / d.of, 0, 1), tip: `${name(c, a)} ahead of ${name(c, b)} in ${d.ahead} of ${d.of} ${what}`, node: b, strong: d.ahead * 2 > d.of } : null; };
    const q = until(qualifyingFacts(c), x.until).filter((f) => r.all || f.seasonId === x.season);
    const asRace = q.map((f) => ({ ...f, session: "race" as const, gridPosition: null, finishPosition: f.position, status: "finished" as const, points: 0, fastestLap: false }));
    const pods = sharedPodiums(r.list);
    const onPod = field.filter((d) => pods.has(d));
    const most = Math.max(1, ...[...pods.values()].flatMap((m) => [...m.values()]));
    const HOW = "Read a row to the right: how often that driver was ahead. Bold is more than half; the hotter, the larger the share.";
    return {
      title: `Duels${r.title}`, sub: r.sub, controls: r.controls, href: "/compare/drivers", nodes: field.slice(0, 6),
      views: [
        { id: "race", label: "Races", blocks: [matrix(count(duels(r.list, field), "races"), `${HOW} A classified finish beats a retirement; a race neither finished is left out.`)] },
        ...(q.length ? [{ id: "qualifying", label: "Qualifying", blocks: [matrix(count(duels(asRace, field), "sessions"), `${HOW} The game deletes qualifying of past seasons, so this covers ${new Set(q.map((f) => f.raceId)).size} sessions.`)] }] : []),
        ...(onPod.length > 1 ? [{ id: "podiums", label: "Shared podiums", blocks: [matrix((a, b) => { const n = pods.get(a)?.get(b); return n ? { t: String(n), tone: heat(n, 0, most), tip: `${name(c, a)} and ${name(c, b)} on one podium ${n} ${n === 1 ? "time" : "times"}`, node: b } : null; }, "Races in which both finished in the first three.", onPod)] }] : []),
      ],
    };
  },
};

const scales: ScreenDef = {
  id: "scales", words: ["points systems", "points scales", "other points"], label: "Points systems", about: "The same finishing orders under the points of other eras", group: "Patterns", season: true, size: "wide",
  words2: { ...KINDS, ...SPANS }, views: [["table", "Table"], ["champions", "Champions"]], has: ranHere,
  build(c, x) {
    const k = kindOf(x);
    const r = reach(c, x, "all");
    const { list } = r;
    const now = (k === "driver" ? driverStandings : constructorStandings)(list);
    if (!now.length) return null;
    const under = SCALES.map((s) => ({ s, t: new Map(standingsUnder(list, s, k).map((r) => [r.key, r])) }));
    const seasons = seasonsRun(c).filter((s) => until(results(c), x.until).some((r) => r.seasonId === s));
    const top = (s: number) => { const l = until(results(c), x.until).filter((r) => r.seasonId === s); return [(k === "driver" ? driverStandings : constructorStandings)(l)[0]?.key ?? -1, ...SCALES.map((e) => standingsUnder(l, e, k)[0]?.key ?? -1)]; };
    const others = [...new Set(under.map((u) => [...u.t.values()][0]?.key).filter((d) => d != null && d !== now[0].key))] as number[];
    // Over a career what counts is who would have been champion, season by season.
    const swaps = r.all ? seasons.filter((s) => { const l = top(s); return l.some((d) => d >= 0 && d !== l[0]); }) : [];
    return {
      title: `Points systems${r.title}`, sub: r.all ? (swaps.length ? `Another scale would put someone else first in ${swaps.map((s) => yearOf(c, s)).join(", ")}` : "The same name on top of every season under every scale") : others.length ? `${others.map((d) => brief(c, d)).join(" and ")} would lead under another scale` : `${brief(c, now[0].key)} leads under every scale`,
      controls: [...r.controls.map((q) => ({ ...q, only: ["table"] })), kindControl(k)], nodes: [now[0].key, ...others],
      views: [
        { id: "table", label: "Table", blocks: [table([C("#"), C(k === "driver" ? "Driver" : "Constructor", "node"), C("As stored", "points", { tip: "Points of the career, sprints and bonus points included" }), ...under.flatMap(({ s }) => [C(`${s.short}`, "points", { tip: `${s.label}: ${s.points.join("-")}` }), C("Place", "int", { tip: `Place under ${s.label}` })])],
          now.map((e): Row => ({ node: e.key, color: colour(c, e.key, r.season), v: [e.position, e.key, e.points, ...under.flatMap(({ t }) => [t.get(e.key)?.points ?? 0, t.get(e.key)?.position ?? null])] })),
          `${r.all ? "All seasons together. " : ""}Main races only; sprints and the fastest lap count under none of the older scales here, and all results count, also for the eras that dropped the worst. Teams would have raced differently under other rules, so this compares scales, not seasons that never were.`)] },
        { id: "champions", label: x.until === Infinity ? "Champions" : "Leaders", blocks: [{ is: "matrix", corner: "Season", cols: [{ label: "As stored", short: "Stored" }, ...SCALES.map((s) => ({ label: s.label, short: s.short }))], rows: seasons.map((s) => ({ label: `${yearOf(c, s)}${finished(c, s, x.until) ? "" : ", so far"}`, node: s })), cells: seasons.map((s) => { const l = top(s); return l.map((d, i): MatrixCell | null => (d < 0 ? null : { t: brief(c, d), tone: d === l[0] ? "none" : 4, tip: `${name(c, d)}, ${i ? SCALES[i - 1].label : "as stored"}`, node: d, strong: d !== l[0] })); }), note: "Coloured: someone else than in the stored table." }] },
      ],
    };
  },
};

const conditions: ScreenDef = {
  id: "conditions", words: ["rain and safety cars", "conditions", "weather"], label: "Rain and safety cars", about: "Who gained when it rained or when a safety car came out", group: "Patterns", season: true,
  words2: SPANS, views: [["rain", "Rain"], ["safety", "Safety cars"], ["races", "Races"]], has: (c) => mainOf(results(c)).some((r) => rainAt(c, r.raceId) != null || safetyAt(c, r.raceId) != null),
  build(c, x) {
    const r = reach(c, x, "all");
    const part = (id: string, label: string, yes: string, no: string, of: (n: number) => boolean | null) => {
      const [on, off] = [r.races.filter((n) => of(n) === true).length, r.races.filter((n) => of(n) === false).length];
      const rows = splitBy(r.list, of);
      const note = `${on} races ${yes.toLowerCase()}, ${off} ${no.toLowerCase()}. Drivers with at least ${SPLIT_MIN} starts of each kind. The seats changed between the races too, so a difference is a pattern and no proof.`;
      return on + off === 0 ? [] : [{ id, label, blocks: rows.length ? [
        { is: "bars" as const, f: "num" as const, signed: true, title: `Points per start ${yes.toLowerCase()} minus ${no.toLowerCase()}`, items: rows.map((e) => ({ label: brief(c, e.driverId), node: e.driverId, color: colour(c, e.driverId), v: [r2(e.diff)!] })) },
        table([C("Driver", "node"), C(`Starts ${yes.toLowerCase()}`), C("Points a start", "num", { best: "high" }), C("Finish", "num", { best: "low" }), C(`Starts ${no.toLowerCase()}`), C("Points a start", "num", { best: "high" }), C("Finish", "num", { best: "low" }), C("Difference", "num", { signed: true })], rows.map((e): Row => ({ node: e.driverId, color: colour(c, e.driverId), v: [e.driverId, e.yes.n, r2(e.yes.points), r2(e.yes.finish), e.no.n, r2(e.no.points), r2(e.no.finish), r2(e.diff)] })), note),
      ] : [table([C("Races", "text"), C("Run")], [{ v: [yes, on] }, { v: [no, off] }], note)] }];
    };
    const views = [...part("rain", "Rain", "In the rain", "In the dry", (n) => rainAt(c, n)), ...part("safety", "Safety cars", "With a safety car", "Without", (n) => safetyAt(c, n))];
    if (!views.length) return null;
    const winner = new Map(mainOf(r.list).filter((q) => q.finishPosition === 1).map((q) => [q.raceId, q]));
    return {
      title: `Rain and safety cars${r.title}`, sub: r.sub, controls: r.controls, nodes: r.races.filter((n) => rainAt(c, n)),
      views: [...views, { id: "races", label: "Races", blocks: [table([C("Race", "node"), C("Rain", "bool"), C("Safety cars"), C("Virtual"), C("Air, °C", "num"), C("Winner", "node"), C("From"), C("Retired")], [...r.races].reverse().map((n): Row => ({ node: n, color: colour(c, winner.get(n)?.driverId ?? -1), v: [n, rainAt(c, n), num(factOf(c, n, "Safety cars")), num(factOf(c, n, "Virtual safety cars")), num(factOf(c, n, "Air in the race, °C")), winner.get(n)?.driverId ?? -1, winner.get(n)?.gridPosition ?? null, mainOf(r.list).filter((q) => q.raceId === n && q.status === "dnf").length] })))] }],
    };
  },
};

const tracks: ScreenDef = {
  id: "tracks", words: ["circuit form", "driver and circuit", "favourite circuits"], label: "Circuit form", about: "Which circuits suit whom: average finish and points of everyone everywhere", group: "Patterns", season: true, size: "wide",
  words2: { ...SPANS, ...KINDS }, views: [["finish", "Average finish"], ["points", "Points"]], has: ranHere,
  build(c, x) {
    const r = reach(c, x, "all");
    const k = kindOf(x);
    const id = (q: CoreResult) => (k === "driver" ? q.driverId : q.teamId);
    // Those who still raced at the end, by points: the rows that say something about the next visit.
    const newest = r.list.at(-1)?.seasonId;
    const now = new Set(r.list.filter((q) => q.seasonId === newest).map(id));
    const who = order(r.list, k).filter((d) => now.has(d)).slice(0, 24);
    const circuits = [...new Set(r.races.map((n) => circuitOf(c, n)))].filter((n) => n >= 0).sort((a, b) => name(c, a).localeCompare(name(c, b)));
    if (!who.length || !circuits.length) return null;
    const by = Map.groupBy(starts(r.list), (q) => `${id(q)} ${circuitOf(c, q.raceId)}`);
    const code = (n: number) => { const l = r.races.filter((q) => circuitOf(c, q) === n); return l.length ? roundAxis(c, [l.at(-1)!])[0].code : name(c, n).slice(0, 3).toUpperCase(); };
    const cells = (value: (l: CoreResult[]) => number | null, text: (v: number) => string, hot: (v: number) => number) => who.map((d) => circuits.map((n): MatrixCell | null => { const l = by.get(`${d} ${n}`); const v = l && value(l); if (v == null) return null; return { t: text(v), tone: heat(hot(v), 0, 1), tip: `${name(c, d)}, ${name(c, n)}: ${text(v)} over ${l!.length} ${l!.length === 1 ? "start" : "starts"} (${l!.map((q) => (q.finishPosition ?? "Ret")).join(", ")})`, node: n }; }));
    const field = Math.max(...r.list.flatMap((q) => q.finishPosition ?? []));
    const best = Math.max(1, ...mainOf(r.list).map((q) => q.points));
    const [rows, cols] = [who.map((d) => ({ label: brief(c, d), node: d, color: colour(c, d) })), circuits.map((n) => ({ label: name(c, n), short: code(n), node: n }))];
    return {
      title: `Circuit form${r.title}`, sub: `${r.sub} at ${circuits.length} circuits`, controls: [...r.controls, kindControl(k)], nodes: circuits,
      views: [
        { id: "finish", label: "Average finish", blocks: [{ is: "matrix", corner: k === "driver" ? "Driver" : "Constructor", cols, rows, cells: cells((l) => mean(l.filter(classified).map((q) => q.finishPosition!)), (v) => fmtCell(tidy(v), "num"), (v) => 1 - (v - 1) / field), note: "Classified finishes only. Two or three visits are a memory, not a law: point at a cell for its races." }] },
        { id: "points", label: "Points", blocks: [{ is: "matrix", corner: k === "driver" ? "Driver" : "Constructor", cols, rows, cells: cells((l) => sum(l.map((q) => q.points)) / l.length, (v) => fmtCell(tidy(v), "num"), (v) => v / best), note: "Race points for each start; a retirement counts as 0." }] },
      ],
    };
  },
};

const streaks: ScreenDef = {
  id: "streaks", words: ["streaks", "runs"], label: "Streaks", about: "Longest and running series: points, podiums, wins, finishes, ahead of the teammate", group: "Patterns", season: false,
  words2: REACH, views: [["longest", "Longest"], ["now", "Still running"]], has: ranHere,
  build(c, x) {
    const list = starts(until(results(c), x.until));
    if (!list.length) return null;
    const mate = Map.groupBy(list, (r) => `${r.raceId} ${r.teamId}`);
    const beat = ({ r }: Start) => { const o = r ? mate.get(`${r.raceId} ${r.teamId}`)!.filter((q) => q.driverId !== r.driverId) : []; return !!r && classified(r) && o.length > 0 && o.every((q) => !classified(q) || q.finishPosition! > r.finishPosition!); };
    const by = [...Map.groupBy(list, (r) => r.driverId)];
    const past = by.some(([d]) => pastStarts(c, d).length > 0);
    const whole = past && ["all", "since"].includes(x.opt("reach") ?? "");
    const tests = ([["Points", "Starts in the points", (s) => s.scored], ["Podiums", "Finishes in the first three", (s) => s.place != null && s.place <= 3], ["Wins", "Wins in a row", (s) => s.place === 1], ["Finishes", "Starts without a retirement", (s) => s.place != null], ["Ahead of teammate", "Races finished ahead of every teammate", beat], ["Without points", "Starts without a point", (s) => !s.scored]] as [string, string, (s: Start) => boolean][]).filter(([l]) => !whole || l !== "Ahead of teammate");
    const people = by.map(([d, l]) => ({ d, l, r: tests.map(([, , ok]) => runs(startsOf(c, d, l, whole), (s) => s != null && ok(s))) }));
    const last = list.at(-1)!.seasonId;
    const cols = [C("Driver", "node"), ...tests.map(([l, tip]) => C(l, "int", { tip, ...(l === "Without points" ? {} : { best: "high" as const }) }))];
    const most = (n: number) => [...people].sort((a, b) => b.r[n].longest.length - a.r[n].longest.length)[0];
    const best = tests.flatMap((t, n) => (t[0] === "Without points" ? [] : [{ t, top: most(n), run: most(n).r[n].longest as Start[], more: people.filter((p) => p.r[n].longest.length === most(n).r[n].longest.length).length - 1 }])).filter((b) => b.run.length > 1);
    // Beside the longest of the career: who of its drivers had a longer one in their life.
    const ever = past && !whole ? new Map(tests.filter(([l]) => l !== "Ahead of teammate").map(([l, , ok]) => [l, by.map(([d, q]) => ({ d, n: runs(startsOf(c, d, q, true), (s) => s != null && ok(s)).longest })).sort((p, q) => q.n.length - p.n.length)[0]])) : null;
    const at = (s: Start) => s.race.replace(/ Grand Prix$/, "");
    const life = (l: string, n: number) => { const e = ever?.get(l); return e && e.n.length > n ? `. In a lifetime ${e.n.length}: ${brief(c, e.d)}, from ${at(e.n[0]!)}` : ""; };
    const running = people.filter((p) => p.l.at(-1)!.seasonId === last);
    return {
      title: "Streaks", sub: whole ? "Whole lives in Formula 1, with the real races before the career" : `Over ${new Set(list.map((r) => r.raceId)).size} races of the career`, nodes: [...new Set(best.map((b) => b.top.d))], refs: best.flatMap((b) => b.run.flatMap((s) => (s.r ? [s.r.ref] : []))),
      controls: past ? [{ id: "reach", label: "Reaches", value: whole ? "all" : "career", options: [["career", "Career"], ["all", "Whole lives"]] }] : [],
      views: [
        { id: "longest", label: "Longest", blocks: [
          { is: "figures", items: best.map(({ t, top, run, more }) => ({ label: t[1], value: String(run.length), sub: `${brief(c, top.d)}, ${at(run[0])} to ${at(run.at(-1)!)}${more ? `; ${more} more ${more === 1 ? "has" : "have"} as many` : ""}${life(t[0], run.length)}`, node: top.d })) },
          table(cols, [...people].sort((a, b) => b.r[0].longest.length - a.r[0].longest.length || b.r[3].longest.length - a.r[3].longest.length).map((p): Row => ({ node: p.d, color: colour(c, p.d), v: [p.d, ...p.r.map((r) => r.longest.length)] })), `Main races in the order a driver started them. A race missed in between does not end a run.${whole ? ` ${sourceOf(c)}` : ""}`),
        ] },
        { id: "now", label: "Still running", blocks: [table(cols, running.sort((a, b) => b.r[0].now.length - a.r[0].now.length || b.r[3].now.length - a.r[3].now.length).map((p): Row => ({ node: p.d, color: colour(c, p.d), v: [p.d, ...p.r.map((r) => r.now.length)] })), `Drivers of ${yearOf(c, last)}, up to ${name(c, list.at(-1)!.raceId)}.`)] },
      ],
    };
  },
};

const say = (a: { years: number; days: number }) => `${a.years} years, ${a.days} ${a.days === 1 ? "day" : "days"}`;
const bornOn = (c: Core, d: number) => { const v = factOf(c, d, "Born"); return typeof v === "string" ? v : null; };
/** Age at a first or last time; one of two years where only the season is known. */
const aged = (c: Core, d: number, t: Time | null) => {
  if (!t) return null;
  const day = ageOn(bornOn(c, d), t.date);
  if (day) return { d, t, exact: day.exact, text: say(day) };
  const year = ageInYear(bornOn(c, d), t.year);
  return year && { d, t, exact: year.exact, text: `${year.years[0]} or ${year.years[1]} years` };
};
export type AgeRecord = { id: string; label: string; young: NonNullable<ReturnType<typeof aged>>; old: NonNullable<ReturnType<typeof aged>>; /** Drivers whose first time nobody knows. */ unknown: number[] };
/** Who was youngest and oldest at what. Over whole lives, so a driver who won at 18 is never the winner of 28 that the save shows. */
export const ageRecords = (c: Core, day = Infinity, whole = true): AgeRecord[] => once(c, `ages ${day} ${whole}`, () => ([["titles", "champion"], ["wins", "winner"], ["podiums", "on the podium"], ["points", "in the points"], ["starts", "at the start"]] as const).flatMap(([k, label]) => {
  const l = lives(c, k, day, whole);
  const first = l.flatMap((p) => aged(c, p.d, p.first) ?? []).sort((p, q) => p.exact - q.exact);
  const last = l.flatMap((p) => aged(c, p.d, p.last) ?? []).sort((p, q) => q.exact - p.exact);
  return first.length && last.length ? [{ id: k, label, young: first[0], old: last[0], unknown: l.filter((p) => !p.first && (p.n > 0 || !p.exact)).map((p) => p.d) }] : [];
}));

const ages: ScreenDef = {
  id: "ages", words: ["ages", "age records"], label: "Ages", about: "Youngest and oldest champions, winners and starters over whole careers, and points against age", group: "Patterns", season: true,
  words2: { ...SPANS, "all time": ["reach", "all"], lifetime: ["reach", "all"], "this career": ["reach", "career"] },
  views: [["firsts", "Records"], ["points", "Points by age"], ["drivers", "Drivers"]], has: (c) => results(c).some((r) => factOf(c, r.driverId, "Born")),
  build(c, x) {
    const r = reach(c, x, "season");
    const whole = x.opt("reach") !== "career";
    const all = starts(until(results(c), x.until));
    if (!all.some((q) => bornOn(c, q.driverId))) return null;
    const records = ageRecords(c, x.until, whole);
    const year = r.all ? all : all.filter((q) => q.seasonId === x.season);
    const people = [...Map.groupBy(year, (q) => q.driverId)].flatMap(([d, l]) => { const a = ageOn(bornOn(c, d), isoDay(l.at(-1)!.day)); return a ? [{ d, l, a, p: sum(l.map((q) => q.points)) / l.length }] : []; });
    const seasons = r.all ? r.seasons : [x.season];
    const dots = seasons.flatMap((s) => [...Map.groupBy(all.filter((q) => q.seasonId === s), (q) => q.driverId)].flatMap(([d, l]) => { const a = ageOn(bornOn(c, d), isoDay(l.at(-1)!.day)); return a ? [{ d, s, a, p: sum(l.map((q) => q.points)) / l.length }] : []; }));
    const at = (k: "starts" | "wins", end: "first" | "last") => new Map(lives(c, k, x.until).map((l) => [l.d, aged(c, l.d, l[end])]));
    const [begun, won, latest] = [at("starts", "first"), at("wins", "first"), at("wins", "last")];
    const lost = [...new Set(records.flatMap((q) => q.unknown))];
    const line = (what: string, q: AgeRecord["young"]): Row => ({ node: q.d, color: colour(c, q.d), ...(q.t.r ? { ref: q.t.r.ref } : {}), v: [what, q.d, q.text, q.t.r ? q.t.r.raceId : timeText(q.t)] });
    return {
      title: "Ages", sub: whole ? "Whole careers, with the races before this save" : "Races of this career only", nodes: [...new Set(records.flatMap((q) => [q.young.d, q.old.d]))],
      controls: [{ id: "reach", label: "Reaches", value: whole ? "all" : "career", options: [["all", "All time"], ["career", "This career"]], only: ["firsts"] }, ...r.controls.map((k) => ({ ...k, only: ["points", "drivers"] }))],
      views: [
        { id: "firsts", label: "Records", blocks: [table([C("Record", "text"), C("Driver", "node"), C("Age", "text"), C("Race", "node")], records.flatMap((q) => [line(`Youngest ${q.label}`, q.young), line(`Oldest ${q.label}`, q.old)]),
          whole ? `Among the drivers of this career, over their whole lives: a first win counts where it was won, also years before the save. ${sourceOf(c)}${lost.length ? ` Not known for ${lost.length > 4 ? `${lost.length} drivers` : lost.map((d) => brief(c, d)).join(", ")}.` : ""} A title counts on the day of the last race of its season.` : "Ages on the day of a race of this career. Nothing before it is looked at, so a first win here need not be the first of a life.")] },
        ...(people.length > 2 ? [{ id: "points", label: "Points by age", blocks: [{ is: "scatter" as const, title: r.all ? "Every driver in every season" : `Season ${yearOf(c, x.season)}`, x: { label: "Age", f: "num" as const, unit: "years" }, y: { label: "Race points for each start", f: "num" as const }, points: dots.map((p) => ({ label: `${brief(c, p.d)}${r.all ? ` ${yearOf(c, p.s)}` : ""}`, node: p.d, color: colour(c, p.d, p.s), x: tidy(p.a.exact), y: r2(p.p)! })) }] },
        { id: "drivers", label: "Drivers", blocks: [table([C("Driver", "node"), C("Born", "date"), C("Age", "num", { tip: "On the day of the last start counted here" }), C("Points a start", "num", { best: "high" }), C("First start at", "text"), C("First win at", "text"), C("Latest win at", "text")], people.sort((p, q) => p.a.exact - q.a.exact).map((p): Row => ({ node: p.d, color: colour(c, p.d, r.season), v: [p.d, bornOn(c, p.d), tidy(p.a.exact), r2(p.p), begun.get(p.d)?.text ?? null, won.get(p.d)?.text ?? null, latest.get(p.d)?.text ?? null] })), `First start and first win of a life. ${sourceOf(c)}`)] }] : []),
      ],
    };
  },
};

const form: ScreenDef = {
  id: "form", words: ["form", "rolling form"], label: "Form", about: "Points of the last races, moving through the career or a season", group: "Patterns", season: true, size: "wide",
  takes: { kinds: ["driver", "team"], max: 8 }, words2: { ...KINDS, ...SPANS }, views: [["course", "Course"], ["table", "Now"]], has: ranHere,
  build(c, x) {
    const r = reach(c, x, "all");
    const k: Kind = x.nodes.length ? (c.nodes[x.nodes[0]].k === "team" ? "team" : "driver") : kindOf(x);
    const n = Math.min(10, Math.max(2, Number(x.opt("races")) || 5));
    const id = (q: CoreResult) => (k === "driver" ? q.driverId : q.teamId);
    const who = order(r.list, k);
    if (!who.length) return null;
    // A constructor is counted by race: the points of its cars together.
    const own = (d: number) => { const l = starts(r.list).filter((q) => id(q) === d); return k === "driver" ? l : [...Map.groupBy(l, (q) => q.raceId).values()].map((g) => ({ ...g[0], points: sum(g.map((q) => q.points)) })); };
    // Over a career only those who still raced at its end have a form to speak of.
    const last = r.list.at(-1)?.seasonId;
    const here = new Set(r.list.filter((q) => q.seasonId === last).map(id));
    const now = who.filter((d) => here.has(d)).flatMap((d) => { const l = own(d); const v = rollingPoints(l, n).at(-1); return v == null ? [] : [{ d, l, v, all: sum(l.map((q) => q.points)) / l.length }]; }).sort((a, b) => b.v - a.v);
    const chosen = x.nodes.length ? x.nodes.filter((d) => c.nodes[d].k === k) : now.slice(0, 6).map((e) => e.d);
    const dash = dashes(c, chosen, r.season);
    return {
      title: `Form${r.title}`, sub: `Mean race points of the last ${n} starts`, href: "/analysis",
      controls: [...r.controls, kindControl(k), { id: "races", label: "Starts", value: String(n), options: [["3", "Last 3"], ["5", "Last 5"], ["8", "Last 8"]] }, { id: "node", label: k === "driver" ? "Drivers" : "Constructors", value: chosen.map((d) => `${k}:${c.nodes[d].id}`).join(","), options: who.map((d): [string, string] => [`${k}:${c.nodes[d].id}`, c.nodes[d].n]), many: 8, only: ["course"] }], nodes: chosen,
      views: [
        { id: "course", label: "Course", blocks: [{ is: "lines", x: roundAxis(c, r.races), y: { label: "Points a start", f: "num" }, series: chosen.map((d, i) => { const l = own(d); const v = rollingPoints(l, n); const at = new Map(l.map((q, j) => [q.raceId, v[j]])); return { ...thing(c, d, r.season), dash: dash[i], v: r.races.map((q) => r2(at.get(q) ?? null)) }; }), note: `Nothing before the start number ${n}. It says how the last races went and predicts nothing.` }] },
        ...(now.length ? [{ id: "table", label: "Now", blocks: [table([C(k === "driver" ? "Driver" : "Constructor", "node"), C(`Last ${n}`, "num", { bar: true, best: "high" }), C("All of them", "num"), C("Difference", "num", { signed: true }), C("Last results", "text")], now.map((e): Row => ({ node: e.d, color: colour(c, e.d, r.season), v: [e.d, r2(e.v), r2(e.all), r2(e.v - e.all), k === "driver" ? e.l.slice(-n).map((q) => (classified(q) ? q.finishPosition : "Ret")).join(" ") : e.l.slice(-n).map((q) => fmtCell(q.points, "points")).join(" ")] })), k === "driver" ? "Last results: finishing places, the newest on the right." : "Last results: points of both cars, the newest on the right.")] }] : []),
      ],
    };
  },
};

const power: ScreenDef = {
  id: "power", words: ["balance of power", "dominance"], label: "Balance of power", about: "How the points and wins are shared out, and between how many", group: "Patterns", season: true,
  words2: SPANS, views: [["share", "Share of points"], ["wins", "Wins"], ["seasons", "Every season"]], has: ranHere,
  build(c, x) {
    const reached = reach(c, x, "all");
    const { list, races } = reached;
    if (!races.length) return null;
    const teams = order(list, "team");
    const at = new Map(races.map((r, i) => [r, i]));
    const starts = new Set(races.filter((r, i) => !i || seasonOfRace(c, r) !== seasonOfRace(c, races[i - 1])));
    // Added up from the first race of each season on, so that a year does not carry the years before it.
    const running = (l: CoreResult[]) => { const v = races.map(() => 0); for (const r of l) v[at.get(r.raceId) ?? 0] += r.points; let n = 0; return v.map((p, i) => (n = starts.has(races[i]) ? p : n + p)); };
    const total = running(list.filter((r) => at.has(r.raceId)));
    const wins = [...Map.groupBy(mainOf(list).filter((r) => r.finishPosition === 1), (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length);
    const seasons = seasonsRun(c).flatMap((s) => { const l = until(results(c), x.until).filter((r) => r.seasonId === s); if (!l.length) return []; const t = constructorStandings(l); const w = [...Map.groupBy(mainOf(l).filter((r) => r.finishPosition === 1), (r) => r.driverId).values()].map((g) => g.length); const all = sum(t.map((r) => r.points)); return [{ s, t, w, all, n: new Set(mainOf(l).map((r) => r.raceId)).size }]; });
    const [en, ew] = [effectiveNumber(constructorStandings(list).map((t) => t.points)), effectiveNumber(wins.map(([, l]) => l.length))];
    const points = sum(list.map((r) => r.points));
    const NOTE = "Like so many equal ones: 1 ÷ the sum of the squared shares. Seven, three and one wins count as 2.1.";
    return {
      title: `Balance of power${reached.title}`, sub: reached.sub, controls: reached.controls.map((k) => ({ ...k, only: ["share", "wins"] })), nodes: teams.slice(0, 3),
      views: [
        { id: "share", label: "Share of points", blocks: [
          { is: "figures", items: [{ label: "Strongest", value: brief(c, teams[0]), sub: `${pct(points ? sum(list.filter((r) => r.teamId === teams[0]).map((r) => r.points)) / points : 0)} of all points`, node: teams[0] }, ...(en ? [{ label: "Constructors, as if equal", value: fmtCell(tidy(en), "num") }] : []), ...(ew ? [{ label: "Winners, as if equal", value: fmtCell(tidy(ew), "num"), sub: `${wins.length} different` }] : [])] },
          { is: "lines", title: reached.all ? "Share of the points of each season so far" : "Share of all points awarded so far", x: roundAxis(c, races), y: { label: "Share", f: "share" }, series: teams.map((t): Series => ({ ...thing(c, t), v: running(list.filter((r) => r.teamId === t && at.has(r.raceId))).map((v, i) => (total[i] ? share(v / total[i]) : null)) })), note: NOTE },
        ] },
        ...(wins.length ? [{ id: "wins", label: "Wins", blocks: [{ is: "bars" as const, f: "int" as const, title: "Wins in main races", ...(reached.all ? { keys: reached.seasons.map((s) => ({ name: yearOf(c, s) })) } : {}), items: wins.map(([d, l]) => ({ label: brief(c, d), node: d, color: colour(c, d, reached.season), v: reached.all ? reached.seasons.map((s) => l.filter((r) => r.seasonId === s).length) : [l.length] })) }] }] : []),
        ...(seasons.length > 1 ? [{ id: "seasons", label: "Every season", blocks: [table([C("Season", "node"), C("Races"), C("Strongest constructor", "node"), C("Its share", "share", { bar: true }), C("Constructors, as if equal", "num", { best: "high" }), C("Different winners"), C("Winners, as if equal", "num", { best: "high" })], seasons.map((e): Row => ({ node: e.s, color: colour(c, e.t[0].key), v: [e.s, e.n, e.t[0].key, e.all ? share(e.t[0].points / e.all) : null, r2(effectiveNumber(e.t.map((t) => t.points))), e.w.length, r2(effectiveNumber(e.w))] })), NOTE)] }] : []),
      ],
    };
  },
};

export const PATTERNS: ScreenDef[] = [title, elo, form, duel, gridvalue, shuffle, scales, power, conditions, tracks, streaks, ages];
