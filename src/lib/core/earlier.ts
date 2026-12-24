import { readLetters, withReal } from "@/lib/analytics/real";
import { COUNTS, earlierSeasons, NONE, shownCount, polesFromRecord, priorOf, reachBack, polesOver, type CareerCounts, type Marked, type Moment, type Prior, type Count, type Earlier, type RecordRow, type Span, type TableRow, type Tally } from "@/lib/analytics/earlier";
import { classified } from "@/lib/analytics/patterns";
import { finished, once, qualifyingFacts, results, standings, type CoreResult } from "./facts";
import { isoDay, type Core } from "./model";
import { num, rowsOf, seasonsRun, sum, tidy, yearOf, type SetRow } from "./screens/base";
import type { Control, Ctx } from "./screens/types";
import type { Cell } from "./types";

/** Year of a season before the career. */
export const pastYear = (c: Core, i: number) => Number(c.nodes[i]?.id);

/**
 * What the save holds from before the career, for each driver, each constructor and each person who raced before it only.
 * The same rules as on the pages (`services/before.ts`), read from the records of the Core.
 */
export const earlier = (c: Core) => once(c, "earlier", () => {
  const run = seasonsRun(c);
  const began = run.length ? Number(yearOf(c, run[0])) : 9999;
  const f1 = rowsOf(c, "careers").filter((r) => r.at("series") === "Formula 1");
  const finals = rowsOf(c, "finals");
  const raced = rowsOf(c, "pastresults");
  const out = new Map<number, Earlier>();
  const row = (r: SetRow): RecordRow => ({ season: num(r.at("season"))!, starts: num(r.at("starts")), wins: num(r.at("wins")), podiums: num(r.at("podiums")), poles: num(r.at("poles")), fastestLaps: num(r.at("fastest")), points: num(r.at("points")), titles: num(r.at("titles")) });
  // Only some races of a season may be stored, so what is counted from them is a lower limit.
  const counted = (l: SetRow[]): RecordRow[] => [...Map.groupBy(l, (r) => pastYear(c, r.link("past")))].map(([season, own]) => ({ season, wins: own.filter((r) => r.at("position") === 1).length, podiums: own.filter((r) => (num(r.at("position")) ?? 99) <= 3 && r.at("retired") !== true).length, partial: ["wins", "podiums"] }));
  const table = (r: SetRow): TableRow => ({ season: pastYear(c, r.link("past")), place: num(r.at("position")), points: num(r.at("points")) });
  const person = (r: SetRow) => (r.link("driver") >= 0 ? r.link("driver") : r.link("former"));
  const drivers = new Set([...f1.map((r) => r.link("driver")), ...finals.filter((r) => r.at("table") === "Drivers").map(person)]);
  for (const d of drivers) {
    if (d < 0) continue;
    const own = f1.filter((r) => r.link("driver") === d);
    const seasons = own.filter((r) => num(r.at("season")) != null).map(row);
    const kept = new Set(seasons.map((r) => r.season));
    const all = own.find((r) => r.at("season") == null);
    out.set(d, {
      seasons: earlierSeasons([...seasons, ...counted(raced.filter((r) => person(r) === d && !kept.has(pastYear(c, r.link("past")))))], finals.filter((r) => r.at("table") === "Drivers" && person(r) === d).map(table), began),
      total: all ? { ...row({ ...all, at: (k) => (k === "season" ? 0 : all.at(k)) }), first: num(all.at("first")), firstWin: num(all.at("firstwin")) } : null,
    });
  }
  const totals = rowsOf(c, "pasttotals");
  for (const t of new Set([...finals.filter((r) => r.at("table") === "Constructors").map((r) => r.link("team")), ...totals.map((r) => r.link("team"))])) {
    if (t < 0) continue;
    const all = totals.find((r) => r.link("team") === t && r.at("wins") != null);
    out.set(t, {
      seasons: earlierSeasons(counted(raced.filter((r) => r.link("team") === t)), finals.filter((r) => r.at("table") === "Constructors" && r.link("team") === t).map(table), began),
      total: all ? { ...NONE, starts: num(all.at("starts")), wins: num(all.at("wins")), podiums: num(all.at("podiums")), poles: num(all.at("poles")), fastestLaps: num(all.at("fastest")), points: num(all.at("points")), titles: num(all.at("teamtitles")), first: num(all.at("first")), firstWin: num(all.at("firstwin")) } : null,
    });
  }
  if (!c.real) return out;
  // Somebody listed twice counts once, under the entry with a birthday.
  for (const [named] of c.real.same) out.delete(named);
  const since = Math.min(...[...out.values()].flatMap((e) => e.seasons.map((s) => s.season)));
  const ok = new Set(c.real.years);
  for (const [i, life] of [...c.real.drivers, ...c.real.teams]) out.set(i, withReal(out.get(i), life, ok, since, began)!);
  return out;
});
/** How often somebody had done something before the career, and when for the first time. */
export const prior = (c: Core, i: number, k: Marked): Prior => priorOf(earlier(c).get(i), k, once(c, "records kept", () => rowsOf(c, "careers").length > 0 || c.real != null));
/** First season the save holds one by one, and whether it keeps totals from before the career. */
export const earlierReach = (c: Core) => once(c, "earlier reach", () => {
  const l = [...earlier(c).values()];
  return { since: Math.min(...l.flatMap((e) => e.seasons.flatMap((s) => (s.old ? [] : [s.season])))), totals: l.some((e) => e.total || e.seasons.some((s) => s.old)) };
});

/** A first or last time: in a race of the career, or before it with the day or only the year. */
export type Time = Moment & { r?: CoreResult };
export type Life = { d: number; n: number; exact: boolean; first: Time | null; last: Time | null };
const DID: Record<Marked, (r: CoreResult) => boolean> = {
  starts: () => true, wins: (r) => classified(r) && r.finishPosition === 1, podiums: (r) => classified(r) && r.finishPosition! <= 3, points: (r) => r.points > 0, poles: () => false, titles: () => false,
};
/**
 * When each driver of the career did something for the first and the last time in their life, not in this career: whoever had
 * won before it keeps that win as the first. Null where nobody can say. `whole` off: within the career only.
 */
export function lives(c: Core, k: Marked, until = Infinity, whole = true): Life[] {
  const time = (r: CoreResult | undefined): Time | null => (r ? { r, year: Number(yearOf(c, r.seasonId)), date: isoDay(r.day), race: c.nodes[r.raceId].n } : null);
  const own = Map.groupBy(results(c).filter((r) => r.day <= until && r.status !== "dns" && (k === "points" || r.session === "race")), (r) => r.driverId);
  return [...own].map(([d, l]) => {
    // A title counts from the last race of its season.
    const did = k === "titles" ? (titleSeasons(c, "driver", until).get(d) ?? []).flatMap((s) => l.filter((r) => r.seasonId === s).at(-1) ?? []) : l.filter(DID[k]);
    const p = whole ? prior(c, d, k) : { n: 0, exact: true, first: null, last: null };
    return { d, n: p.n + did.length, exact: p.exact, first: p.n ? p.first : p.exact ? time(did[0]) : null, last: time(did.at(-1)) ?? (p.n ? p.last : null) };
  });
}
/** One start in the main race of a weekend, of the career (`r`) or a real one before it. */
export type Start = { r?: CoreResult; year: number; race: string; place: number | null; scored: boolean };
/** Every real start before the career in its order; null is a season nobody knows race by race, so no run goes over it. */
export const pastStarts = (c: Core, i: number): (Start | null)[] => once(c, `past starts ${i}`, () => {
  const life = c.real && [...c.real.drivers, ...c.real.teams].find(([k]) => k === i)?.[1];
  if (!life || !seasonsRun(c).length) return [];
  const known = new Set(c.real!.years);
  // Years away end the run of a constructor. A driver goes on where they stopped, as in the official lists.
  const away = (year: number): null[] => (kindOf(c, i) === "team" && !life.letters[year] ? [null] : []);
  const first = Math.min(...Object.keys(life.letters).map(Number));
  return Array.from({ length: Math.max(0, Number(yearOf(c, seasonsRun(c)[0])) - first) }, (_, n) => first + n).flatMap((year): (Start | null)[] =>
    !known.has(year) ? [null] : [...away(year), ...readLetters(life.letters[year] ?? "").flatMap((q) => (q ? [{ year, race: `${year} ${c.real!.calendar[year]?.[q.round - 1] ?? `round ${q.round}`} Grand Prix`, place: q.place, scored: q.scored }] : []))]);
});
/** The starts of a career, after those before it when they are asked for. */
export const startsOf = (c: Core, i: number, own: CoreResult[], whole: boolean): (Start | null)[] => [...(whole ? pastStarts(c, i) : []), ...own.map((r) => ({ r, year: Number(yearOf(c, r.seasonId)), race: c.nodes[r.raceId].n, place: classified(r) ? r.finishPosition : null, scored: r.points > 0 }))];
export const timeText = (t: Time) => (t.r ? t.race! : t.race ? `${t.year} ${t.race}` : `${t.year} season`);

export type Kind = "driver" | "team";
export const kindOf = (c: Core, i: number): Kind => (c.nodes[i].k === "team" ? "team" : "driver");
const mine = (kind: Kind, i: number) => (r: { driverId: number; teamId: number }) => (kind === "team" ? r.teamId : r.driverId) === i;

/** Seasons won by each entrant. Only a season whose last race is over by that day has a champion. */
export const titleSeasons = (c: Core, kind: Kind, until = Infinity) => once(c, `titles ${kind} ${until}`, () => {
  const out = new Map<number, number[]>();
  for (const s of seasonsRun(c)) { const top = finished(c, s, until) ? standings(c, s, kind)[0]?.key : undefined; if (top != null) out.set(top, [...(out.get(top) ?? []), s]); }
  return out;
});
/** Poles of one entrant in a season: from stored qualifying if every race has it, else from the season record of the game. */
export function polesIn(c: Core, i: number, season: number, until = Infinity): number | null {
  const kind = kindOf(c, i);
  const own = results(c).filter((r) => r.seasonId === season && r.session === "race" && r.day <= until && mine(kind, i)(r));
  if (!own.length) return 0;
  const stored = once(c, "qualifying by race", () => Map.groupBy(qualifyingFacts(c), (q) => q.raceId));
  const races = new Set(own.map((r) => r.raceId));
  if ([...races].every((r) => stored.get(r)?.some((q) => q.position === 1))) return [...races].filter((r) => stored.get(r)!.some((q) => q.position === 1 && mine(kind, i)(q))).length;
  const records = rowsOf(c, "careers").filter((r) => r.at("series") === "Formula 1" && String(r.at("season")) === yearOf(c, season) && (kind === "driver" ? r.link("driver") : r.link("team")) === i);
  return polesFromRecord(own.filter((r) => r.status !== "dns").length, records.map((r) => ({ starts: num(r.at("starts")), poles: num(r.at("poles")) })));
}
/** What one entrant has in the results of the career. A constructor starts once in a race, whatever its number of cars. */
export const careerCounts = (c: Core, i: number, until = Infinity): CareerCounts => once(c, `counts ${i} ${until}`, () => {
  const kind = kindOf(c, i);
  const own = results(c).filter((r) => r.day <= until && mine(kind, i)(r));
  // Whoever has no result here has done nothing in this career: that is known, not missing.
  if (!own.length) return { starts: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, points: 0, titles: 0 };
  const main = own.filter((r) => r.session === "race" && r.status !== "dns");
  const poles = seasonsRun(c).filter((s) => own.some((r) => r.seasonId === s)).map((s) => polesIn(c, i, s, until));
  const top = (n: number) => main.filter((r) => r.status === "finished" && r.finishPosition != null && r.finishPosition <= n).length;
  return {
    starts: kind === "team" ? new Set(main.map((r) => r.raceId)).size : main.length, wins: top(1), podiums: top(3), ...polesOver(poles),
    fastestLaps: main.filter((r) => r.fastestLap).length, points: tidy(sum(own.map((r) => r.points))), titles: titleSeasons(c, kind, until).get(i)?.length ?? 0,
  };
});
export const tallyOf = (c: Core, i: number, span: Span, until = Infinity): Tally => reachBack(careerCounts(c, i, until), earlier(c).get(i), span);

/** Words and the choice of how far back a window counts. */
export const REACH: Record<string, [string, string]> = { "earlier seasons": ["reach", "since"], "all time": ["reach", "all"], lifetime: ["reach", "all"], "this career": ["reach", "career"] };
export function reachOf(c: Core, x: Ctx, only?: string[]): { span: Span; controls: Control[] } {
  const r = earlierReach(c);
  const options: [string, string][] = [["career", "Career"], ...(Number.isFinite(r.since) ? [["since", `Since ${r.since}`] as [string, string]] : []), ...(r.totals ? [["all", "All time"] as [string, string]] : [])];
  const said = x.opt("reach");
  const span = (options.some(([v]) => v === said) ? said : "career") as Span;
  return { span, controls: options.length > 1 ? [{ id: "reach", label: "Reaches", value: span, options, ...(only ? { only } : {}) }] : [] };
}
const COLUMNS: [Count, number][] = COUNTS.map((k, i) => [k, i]);
/** Cells of a tally in a table, with the reasons where a count is a lower limit. `at`: the column of the first. */
export function tallyCells(t: Tally, at: number, keys: readonly Count[] = COUNTS): { v: Cell[]; least?: Record<number, string> } {
  const least = Object.fromEntries(COLUMNS.filter(([k]) => keys.includes(k) && t.least[k] && t.v[k]).map(([k]) => [at + keys.indexOf(k), t.least[k]!]));
  return { v: keys.map((k) => shownCount(t, k)), ...(Object.keys(least).length ? { least } : {}) };
}
export const reachWords = (c: Core, span: Span) => (span === "career" ? "this career" : span === "since" ? `with the seasons from ${earlierReach(c).since} on` : c.real ? "whole lives, with the real results before the career" : "with the totals the save keeps from before the career");
/** Where the time before the career comes from. */
export const sourceOf = (c: Core) => (c.real ? `Before the career: real results from ${c.real.source.split(",")[0]}.` : "Before the career: the records of the game, which are not complete.");
export const PLUS = "A plus marks a lower limit: not every season is stored in full.";
