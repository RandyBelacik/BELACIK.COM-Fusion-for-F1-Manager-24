import { fmtDate } from "@/lib/format";
import { results, standings } from "../facts";
import { isoDay, ofKind } from "../model";
import { marksAhead } from "../news";
import { brief, C, colour, name, raced, seasonsRun, table, until, yearOf } from "./base";
import { reached, reachedText } from "./life";
import type { Ctx, ScreenDef, View } from "./types";

const KINDS: Record<string, [string, string]> = { constructors: ["of", "teams"], teams: ["of", "teams"], drivers: ["of", "drivers"] };
const wanted = (x: Ctx) => (x.opt("of") === "teams" ? "team" : "driver") as "team" | "driver";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Days that still belong together: a race and the one of the week before or after it. */
const NEAR = 7;
/** Place of a day in the year, on a year of 366 days, so that the same date meets itself. */
const inYear = (iso: string) => (Date.UTC(2000, Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) - Date.UTC(2000, 0, 1)) / 86_400_000;
const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 366 - Math.abs(a - b));

/** Round numbers ahead of everybody who runs in the newest season, and the ones reached last. */
const ahead: ScreenDef = {
  id: "ahead", words: ["within reach", "milestones ahead", "next milestones"], label: "Within reach", about: "The next round number of every driver or constructor and what is missing to it, and the ones reached last", group: "Records", words2: KINDS,
  views: [["ahead", "Within reach"], ["reached", "Reached last"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const kind = wanted(x);
    const l = until(results(c), x.until);
    const season = l.at(-1)?.seasonId;
    if (season == null) return null;
    const now = [...new Set(l.filter((r) => r.seasonId === season).map((r) => (kind === "team" ? r.teamId : r.driverId)))];
    const next = now.flatMap((i) => marksAhead(c, i, x.until)).sort((a, b) => a.missing / a.mark - b.missing / b.mark || a.missing - b.missing);
    const order = new Map(ofKind(c, "race").map((r) => [r, 0]));
    for (const r of l) order.set(r.raceId, r.day);
    const got = raced(c, kind).flatMap((i) => { const g = reached(c, i, x.until); return g.list.map((m) => ({ ...m, who: i, text: reachedText(m, g.within) })); }).sort((a, b) => (order.get(b.raceId) ?? 0) - (order.get(a.raceId) ?? 0)).slice(0, 60);
    const views: View[] = [
      { id: "ahead", label: "Within reach", blocks: [table([C(kind === "team" ? "Constructor" : "Driver", "node"), C("Next", "text"), C("Now", "points"), C("Missing", "points")], next.map((n) => ({ v: [n.who, n.text, n.now, n.missing], node: n.who, color: colour(c, n.who, season) })), "Those who ran in the newest season. The nearest first: the smallest part of the number still missing. Not a forecast of when.")] },
      ...(got.length ? [{ id: "reached", label: "Reached last", blocks: [table([C("Race", "node"), C(kind === "team" ? "Constructor" : "Driver", "node"), C("Reached", "text")], got.map((m) => ({ v: [m.raceId, m.who, m.text], node: m.who, color: colour(c, m.who) })), "The newest 60, the last first.")] }] : []),
    ];
    return {
      title: kind === "team" ? "Within reach of the constructors" : "Within reach of the drivers", sub: next[0] ? `${name(c, next[0].who)} is nearest: ${next[0].text}` : undefined,
      controls: [{ id: "of", label: "Counted for", value: kind === "team" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]] }],
      nodes: [...new Set(next.slice(0, 8).map((n) => n.who))], views,
    };
  },
};

/** The same days of the year in every season of the career. */
const dates: ScreenDef = {
  id: "dates", words: ["on this day", "same week", "this time of the year"], label: "On this day", about: "What was raced around the same date in every season, who won and who led the championship after it", group: "Records",
  views: [["races", "Races"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const l = until(results(c), x.until).filter((r) => r.session === "race" && r.finishPosition != null);
    if (!l.length) return null;
    const month = Number(x.opt("month") ?? 0);
    const asOf = c.career.asOf;
    const today = x.until === Infinity && asOf ? asOf : isoDay(x.until === Infinity ? l.at(-1)!.day : x.until);
    const all = [...Map.groupBy(l, (r) => r.raceId)].map(([race, g]) => ({ race, day: g[0].day, season: g[0].seasonId, won: g.find((r) => r.finishPosition === 1) }));
    const near = (day: number) => (month ? Number(isoDay(day).slice(5, 7)) === month : apart(inYear(isoDay(day)), inYear(today)) <= NEAR);
    const own = all.filter((r) => near(r.day)).sort((a, b) => b.day - a.day);
    const rows = own.map((r) => { const first = standings(c, r.season, "driver", r.day)[0]; return { v: [fmtDate(isoDay(r.day)), r.race, r.won?.driverId ?? -1, r.won?.teamId ?? -1, first?.key ?? -1], node: r.race, color: r.won ? (c.nodes[r.won.teamId]?.c ?? null) : null }; });
    const wins = [...Map.groupBy(own.flatMap((r) => (r.won ? [r.won.driverId] : [])), (d) => d)].sort((a, b) => b[1].length - a[1].length);
    const when = month ? MONTHS[month - 1] : `The week before and after ${Number(today.slice(8, 10))} ${MONTHS[Number(today.slice(5, 7)) - 1]}`;
    return {
      title: "On this day", sub: `${when}, ${seasonsRun(c).length === 1 ? yearOf(c, seasonsRun(c)[0]) : "every season"}`,
      controls: [{ id: "month", label: "When", value: String(month), options: [["0", "Around the date of the save"], ...MONTHS.map((m, i): [string, string] => [String(i + 1), m])] }],
      nodes: own.map((r) => r.race),
      views: [{ id: "races", label: "Races", blocks: rows.length ? [
        { is: "figures", items: [{ label: "Races", value: String(rows.length) }, ...(wins[0] ? [{ label: "Won most often", value: brief(c, wins[0][0]), sub: `${wins[0][1].length} of ${rows.length}`, node: wins[0][0] }] : [])] },
        table([C("Date", "text"), C("Race", "node"), C("Winner", "node"), C("Constructor", "node"), C("Led after it", "node")], rows, "By the date in the calendar of the career, not by the round."),
      ] : [table([C("Date", "text")], [], "No race was run at this time of the year.")] }],
    };
  },
};
export const SOON: ScreenDef[] = [ahead, dates];
