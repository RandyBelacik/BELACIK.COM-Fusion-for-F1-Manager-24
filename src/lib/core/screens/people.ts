import { reachBack, type Count } from "@/lib/analytics/earlier";
import { mean } from "@/lib/analytics/statistics";
import { fmtNumber } from "@/lib/format";
import { careerCounts, earlier, earlierReach, lives, PLUS, sourceOf, tallyCells, timeText, type Time } from "../earlier";
import { finished, qualifyingFacts, results, sprintQualifyingFacts, standings } from "../facts";
import { day, fmtCell, isoDay, ofKind, type Core } from "../model";
import type { Cell } from "../types";
import { brief, C, colour, dashes, factOf, heat, name, num, pickControl, placeText, raceName, raced, reach, roundAxis, rowsOf, seasonsRun, SPANS, sum, table, teamOf, thing, tidy, until, yearOf } from "./base";
import { statsOf } from "./track";
import type { Block, Control, MatrixCell, ScreenDef, Tone } from "./types";

/** Whole years between a birthday and the date of the save. */
export function ageOf(c: Core, i: number): number | null {
  const born = factOf(c, i, "Born");
  const on = c.career.asOf ?? (c.span[1] > 366 ? isoDay(c.span[1]) : null);
  if (typeof born !== "string" || !on) return null;
  return Number(on.slice(0, 4)) - Number(born.slice(0, 4)) - (on.slice(5) < born.slice(5, 10) ? 1 : 0);
}
export const ratingMean = (c: Core, i: number, set = "ratings", kind: "driver" | "staff" = "driver") => mean(rowsOf(c, set).filter((r) => r.link(kind) === i).flatMap((r) => num(r.at("value")) ?? []));
const seatRank = (s: string) => (/race seat/i.test(s) ? 0 : /reserve/i.test(s) ? 1 : 2);

/** Ratings of up to four people on one figure. */
export function ratingRadar(c: Core, list: number[], season = -1): Block | null {
  const rows = rowsOf(c, "ratings").filter((r) => list.includes(r.link("driver")));
  const axes = [...new Set(rows.map((r) => String(r.at("rating"))))];
  if (axes.length < 3) return null;
  const dash = dashes(c, list, season);
  return { is: "radar", title: "Ratings, 0 to 100", axes: axes.map((a) => ({ label: a, max: 100 })), series: list.map((d, i) => ({ ...thing(c, d, season), dash: dash[i], v: axes.map((a) => num(rows.find((r) => r.link("driver") === d && r.at("rating") === a)?.at("value"))) })) };
}

const driver: ScreenDef = {
  id: "driver", words: ["driver profile", "driver"], label: "Driver", about: "The career or a season race by race, ratings and contract of one driver", group: "Championship", season: true, takes: { kinds: ["driver"], max: 1, needs: true }, words2: SPANS,
  views: [["season", "Overview"], ["races", "Races"], ["ratings", "Ratings"], ["career", "Career"], ["states", "States"]],
  has: (c) => raced(c, "driver").length > 0,
  build(c, x) {
    const d = x.nodes[0] ?? standings(c, x.season)[0]?.key ?? raced(c, "driver")[0];
    if (d == null) return null;
    const own = until(results(c), x.until).filter((r) => r.driverId === d);
    const known = seasonsRun(c).filter((s) => own.some((r) => r.seasonId === s));
    const newest = known.includes(x.season) ? x.season : (known.at(-1) ?? x.season);
    const { all, season, controls } = reach(c, { ...x, season: newest }, "all", known);
    const list = all ? own : own.filter((r) => r.seasonId === season);
    const main = list.filter((r) => r.session === "race");
    const q = new Map(qualifyingFacts(c).filter((r) => r.driverId === d).map((r) => [r.raceId, r.position]));
    const sq = new Map(sprintQualifyingFacts(c).filter((r) => r.driverId === d).map((r) => [r.raceId, r.position]));
    const s = statsOf(c, d, season, x.until);
    const place = all ? null : standings(c, season, "driver", x.until).find((r) => r.key === d);
    const team = teamOf(c, d, season);
    const table0 = known.map((k) => { const st = statsOf(c, d, k, x.until); const p = standings(c, k, "driver", x.until).find((r) => r.key === d); return { k, st, p }; });
    const high = Math.min(...table0.flatMap((r) => r.p?.position ?? []));
    const top = table0.filter((r) => r.p?.position === high);
    const seat = rowsOf(c, "contracts").filter((r) => r.link("driver") === d).sort((a, b) => seatRank(String(a.at("seat"))) - seatRank(String(b.at("seat"))));
    const states = rowsOf(c, "states").filter((r) => r.link("driver") === d && r.day != null).sort((a, b) => a.day! - b.day!);
    // Of Formula 1 the save keeps shortened totals; where the real seasons are known they stand in their place.
    const real = (earlier(c).get(d)?.seasons ?? []).filter((s) => s.real);
    const past = rowsOf(c, "careers").filter((r) => r.link("driver") === d && (!earlier(c).get(d)?.real || r.at("series") !== "Formula 1"));
    const radar = ratingRadar(c, [d], season);
    const lines = main.length > 1;
    return {
      title: name(c, d), sub: [name(c, team), c.nodes[d].d, ageOf(c, d) != null ? `${ageOf(c, d)} years old` : null].filter(Boolean).join(", "), href: c.nodes[d].href, nodes: [d], refs: c.touching[d],
      controls: [...controls, pickControl(c, "node", "Driver", raced(c, "driver").includes(d) ? raced(c, "driver") : [d, ...raced(c, "driver")], [d])],
      views: [
        ...(main.length ? [{ id: "season", label: "Overview", blocks: [
          { is: "figures" as const, items: [all ? { label: "Best championship", value: top.length ? `P${top[0].p!.position}` : "—", sub: top.map((r) => `${yearOf(c, r.k)}${finished(c, r.k, x.until) ? "" : " so far"}`).join(", ") } : { label: "Championship", value: place ? `P${place.position}` : "—" }, { label: "Points", value: fmtCell(s.points, "points") }, { label: "Wins", value: String(s.wins) }, { label: "Podiums", value: String(s.podiums) }, { label: "Average finish", value: fmtNumber(s.avgFinish, 1) }, { label: "Retired", value: String(s.dnfs) }] },
          ...(lines ? [{ is: "lines" as const, title: all ? "Places in every race" : "Places in every round", x: roundAxis(c, main.map((r) => r.raceId)), y: { label: "Place", f: "int" as const, places: true }, series: [{ name: "Finish", color: colour(c, d, season), v: main.map((r) => r.finishPosition) }, { name: "Grid", dash: true, color: null, v: main.map((r) => r.gridPosition) }] },
            all ? { is: "bars" as const, f: "points" as const, title: "Points by season, sprints included", items: table0.map(({ k, st, p }) => ({ label: yearOf(c, k), node: k, color: colour(c, d, k), v: [st.points], text: `${fmtCell(st.points, "points")}${p ? `, P${p.position}` : ""}` })) } : { is: "bars" as const, f: "points" as const, title: "Points in every round, sprints included", items: main.map((r) => ({ label: raceName(c, r.raceId), node: r.raceId, color: colour(c, d, season), v: [tidy(sum(list.filter((k) => k.raceId === r.raceId).map((k) => k.points)))] })) }] : []),
        ] }, { id: "races", label: "Races", blocks: [table([C("Race", "node"), C("Session", "text"), C("Constructor", "node"), C("Qualifying"), C("Grid"), C("Finish", "text"), C("Gained", "int", { signed: true, best: "high" }), C("Points", "points", { bar: true }), C("Overtakes"), C("Fastest lap", "bool")], list.map((r) => ({ node: r.raceId, color: c.nodes[r.teamId]?.c, ref: r.ref, v: [r.raceId, r.session === "sprint" ? "Sprint" : "Race", r.teamId, (r.session === "race" ? q : sq).get(r.raceId) ?? null, r.gridPosition, placeText(r), r.finishPosition != null && r.gridPosition != null ? r.gridPosition - r.finishPosition : null, r.points, r.overtakes, r.fastestLap] as Cell[] })).reverse())] }] : []),
        ...(radar ? [{ id: "ratings", label: "Ratings", blocks: [radar] }] : []),
        ...(table0.length || past.length || real.length ? [{ id: "career", label: "Career", blocks: [
          ...(table0.length ? [table([C("Season", "node"), C("Constructor", "node"), C("Place"), C("Points", "points", { bar: true }), C("Starts"), C("Wins"), C("Podiums"), C("Average finish", "num", { best: "low" }), C("Retired")], table0.map(({ k, st, p }) => ({ node: k, color: colour(c, d, k), v: [k, teamOf(c, d, k), p?.position ?? null, st.points, st.starts, st.wins, st.podiums, st.avgFinish, st.dnfs] })), undefined, "In this career")] : []),
          ...(real.length ? [table([C("Season", "text"), C("Constructor", "text"), C("Place", "int", { best: "low" }), C("Points", "points", { bar: true }), C("Starts"), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Poles", "int", { best: "high" }), C("Fastest laps", "int", { best: "high" })], real.toReversed().map((s) => ({ mark: s.place === 1, v: [String(s.season), s.team ?? null, s.place, s.points, s.starts, s.wins, s.podiums, s.poles, s.fastestLaps] })), sourceOf(c), "Before this career")] : []),
          ...(past.length ? [table([C("Series", "text"), C("Season", "code"), C("Starts"), C("Wins"), C("Podiums"), C("Poles"), C("Points", "points"), C("Titles"), C("Best place")], past.map((r) => ({ ref: r.ref, v: ["series", "season", "starts", "wins", "podiums", "poles", "points", "titles", "rank"].map(r.at) })), "As the game keeps them. A row without a season is the total before the career.", "Records of the game")] : []),
        ] }] : []),
        ...(seat.length || states.length ? [{ id: "states", label: "States", blocks: [
          ...(seat.length ? [table([C("Constructor", "node"), C("Seat", "text"), C("Ends after", "code"), C("Salary a year", "money"), C("Race bonus", "money"), C("From place")], seat.map((r) => ({ ref: r.ref, color: c.nodes[r.link("team")]?.c, v: [r.link("team"), r.at("seat"), r.at("end"), r.at("salary"), r.at("bonus"), r.at("bonusfor")] })), undefined, "Contract")] : []),
          ...(states.length > 1 ? [{ is: "lines" as const, title: "On the dates of the saves", x: states.map((r) => ({ label: fmtCell(r.at("date"), "date"), short: String(r.at("date")).slice(0, 7) })), y: { label: "0 to 100", f: "int" as const }, series: ["mentality", "marketability", "aggression", "improvability"].map((k) => ({ name: k.replace(/^\w/, (w) => w.toUpperCase()), v: states.map((r) => num(r.at(k))) })) }] : states.length ? [{ is: "figures" as const, items: ["mentality", "marketability", "aggression", "improvability", "retires"].map((k) => ({ label: k === "retires" ? "Retirement age" : k.replace(/^\w/, (w) => w.toUpperCase()), value: fmtCell(states[0].at(k), "int") })) }] : []),
        ] }] : []),
      ],
    };
  },
};

const market: ScreenDef = {
  id: "market", words: ["market", "driver market"], label: "Contracts and market", about: "Every driver contract, what it costs and when it ends", group: "People", size: "wide",
  views: [["table", "Table"], ["salary", "Salaries"], ["value", "Pay and points"], ["ends", "Endings"]],
  has: (c) => rowsOf(c, "contracts").some((r) => r.link("driver") >= 0),
  build(c, x) {
    const list = rowsOf(c, "contracts").filter((r) => r.link("driver") >= 0);
    const season = seasonsRun(c).at(-1) ?? -1;
    const points = new Map(standings(c, season, "driver", x.until).map((r) => [r.key, r.points]));
    const seats = [...list].sort((a, b) => seatRank(String(a.at("seat"))) - seatRank(String(b.at("seat"))) || (num(b.at("salary")) ?? 0) - (num(a.at("salary")) ?? 0));
    const paid = [...list].filter((r) => num(r.at("salary")) != null).sort((a, b) => num(b.at("salary"))! - num(a.at("salary"))!);
    const ends = [...new Set(list.map((r) => String(r.at("end"))))].filter((e) => e !== "null").sort();
    const teams = [...new Set(list.map((r) => r.link("team")))].filter((t) => t >= 0).sort((a, b) => name(c, a).localeCompare(name(c, b)));
    const xy = paid.filter((r) => points.has(r.link("driver")));
    return {
      title: "Contracts and market", sub: `${list.length} driver contracts at the date of the save`, href: "/paddock/market", nodes: list.map((r) => r.link("driver")), refs: list.map((r) => r.ref),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Driver", "node"), C("Constructor", "node"), C("Seat", "text"), C("Age"), C("Rating", "num", { best: "high", tip: "Mean of the stored ratings" }), C("Salary a year", "money", { bar: true }), C("Ends after", "code"), C("Race bonus", "money"), C(`Points ${yearOf(c, season)}`, "points"), C("Pay for a point", "money", { best: "low", tip: "Salary a year for each point of the season" })], seats.map((r) => { const d = r.link("driver"); const p = points.get(d) ?? null; const pay = num(r.at("salary")); return { node: d, color: c.nodes[r.link("team")]?.c, ref: r.ref, v: [d, r.link("team"), r.at("seat"), ageOf(c, d), ratingMean(c, d), pay, r.at("end"), r.at("bonus"), p, p && p >= 10 && pay ? pay / p : null] }; }))] },
        { id: "salary", label: "Salaries", blocks: [{ is: "bars", f: "money", title: "Salary a year", items: paid.map((r) => ({ label: brief(c, r.link("driver")), node: r.link("driver"), color: c.nodes[r.link("team")]?.c, v: [num(r.at("salary"))!] })) }] },
        ...(xy.length > 2 ? [{ id: "value", label: "Pay and points", blocks: [{ is: "scatter" as const, x: { label: "Salary a year", f: "money" as const }, y: { label: `Points ${yearOf(c, season)}`, f: "points" as const }, points: xy.map((r) => ({ label: brief(c, r.link("driver")), node: r.link("driver"), color: c.nodes[r.link("team")]?.c, x: num(r.at("salary"))!, y: points.get(r.link("driver"))! })) }] }] : []),
        ...(ends.length ? [{ id: "ends", label: "Endings", blocks: [{ is: "matrix" as const, corner: "Constructor", cols: ends.map((e) => ({ label: `Ends after ${e}`, short: e })), rows: teams.map((t) => ({ label: name(c, t), node: t, color: c.nodes[t].c })), cells: teams.map((t) => ends.map((e): MatrixCell | null => { const l = list.filter((r) => r.link("team") === t && String(r.at("end")) === e && seatRank(String(r.at("seat"))) < 2); return l.length ? { t: l.map((r) => brief(c, r.link("driver"))).join(", "), tone: "none", tip: l.map((r) => `${name(c, r.link("driver"))}, ${r.at("seat")}`).join("; "), node: l[0].link("driver") } : null; })), note: "Race seats and reserve drivers." }] }] : []),
      ],
    };
  },
};

const ratings: ScreenDef = {
  id: "ratings", words: ["driver ratings", "ratings table"], label: "Driver ratings", about: "Every stored rating of every driver, and up to four of them on one figure", group: "People", size: "wide", takes: { kinds: ["driver"], max: 4 },
  views: [["table", "All"], ["radar", "Radar"], ["growth", "Room to grow"]],
  has: (c) => rowsOf(c, "ratings").length > 0,
  build(c, x) {
    const rows = rowsOf(c, "ratings");
    const kinds = [...new Set(rows.map((r) => String(r.at("rating"))))];
    const have = [...new Set(rows.map((r) => r.link("driver")))].map((d) => ({ d, m: ratingMean(c, d)! })).sort((a, b) => b.m - a.m);
    const at = new Map(rows.map((r) => [`${r.link("driver")} ${r.at("rating")}`, r]));
    const now = new Set(rowsOf(c, "contracts").filter((r) => /race seat/i.test(String(r.at("seat")))).map((r) => r.link("driver")));
    const list = have.filter((r) => now.has(r.d)).concat(have.filter((r) => !now.has(r.d)));
    const chosen = x.nodes.length ? x.nodes : list.slice(0, 3).map((r) => r.d);
    const radar = ratingRadar(c, chosen);
    const grow = list.map((r) => ({ d: r.d, v: sum(kinds.map((k) => { const a = at.get(`${r.d} ${k}`); const [v, m] = [num(a?.at("value")), num(a?.at("max"))]; return v != null && m != null ? m - v : 0; })) / kinds.length })).filter((r) => r.v > 0 && now.has(r.d)).sort((a, b) => b.v - a.v);
    const same = new Set(rows.map((r) => r.at("max"))).size < 2;
    return {
      title: "Driver ratings", sub: "As stored at the date of the save. Race drivers first", href: "/drivers", nodes: chosen, controls: [pickControl(c, "node", "On the radar", list.map((r) => r.d), chosen, 4)],
      views: [
        { id: "table", label: "All", blocks: [table([C("Driver", "node"), C("Constructor", "node"), C("Mean", "num", { best: "high", bar: true }), ...kinds.map((k) => C(k, "int", { best: "high" }))], list.map((r) => ({ node: r.d, color: colour(c, r.d), v: [r.d, teamOf(c, r.d), r.m, ...kinds.map((k) => num(at.get(`${r.d} ${k}`)?.at("value")))] })))] },
        ...(radar ? [{ id: "radar", label: "Radar", blocks: [radar] }] : []),
        ...(grow.length && !same ? [{ id: "growth", label: "Room to grow", blocks: [{ is: "bars" as const, f: "num" as const, title: "Mean distance from the stored ceiling", items: grow.map((r) => ({ label: brief(c, r.d), node: r.d, color: colour(c, r.d), v: [r.v] })) }] }] : []),
      ],
    };
  },
};

const staff: ScreenDef = {
  id: "staff", words: ["staff list", "crew list", "engineers"], label: "Staff", about: "Everyone who works for a constructor, by role and rating", group: "People",
  views: [["table", "Table"], ["roles", "By role"]],
  has: (c) => ofKind(c, "staff").length > 0,
  build(c, x) {
    const seat = new Map(rowsOf(c, "contracts").filter((r) => r.link("staff") >= 0).map((r) => [r.link("staff"), r]));
    const all = ofKind(c, "staff").map((s) => ({ s, role: c.nodes[s].d ?? "", team: seat.get(s)?.link("team") ?? -1, r: seat.get(s), m: ratingMean(c, s, "staffratings", "staff") }));
    const roles = [...new Set(all.map((r) => r.role))].sort();
    const role = roles.includes(x.opt("role") ?? "") ? x.opt("role")! : "";
    const list = all.filter((r) => !role || r.role === role).sort((a, b) => (b.m ?? 0) - (a.m ?? 0));
    const teams = [...new Set(all.map((r) => r.team))].filter((t) => t >= 0).sort((a, b) => name(c, a).localeCompare(name(c, b)));
    const best = new Map(roles.map((r) => { const v = all.filter((q) => q.role === r && q.team >= 0 && q.m != null).map((q) => q.m!); return [r, [Math.min(...v), Math.max(...v)]]; }));
    return {
      title: "Staff", sub: `${all.length} people, ratings at the date of the save`, href: "/paddock/market?tab=staff", nodes: list.map((r) => r.s), controls: [{ id: "role", label: "Role", value: role, options: [["", "Every role"], ...roles.map((r): [string, string] => [r, r])] }],
      views: [
        { id: "table", label: "Table", blocks: [table([C("Name", "node"), C("Role", "text"), C("Constructor", "node"), C("Mean rating", "num", { best: "high", bar: true }), C("Age"), C("Salary a year", "money"), C("Ends after", "code")], list.map((r) => ({ node: r.s, color: c.nodes[r.team]?.c, v: [r.s, r.role, r.team, r.m, ageOf(c, r.s), r.r?.at("salary") ?? null, r.r?.at("end") ?? null] })))] },
        { id: "roles", label: "By role", blocks: [{ is: "matrix", corner: "Constructor", cols: roles.map((r) => ({ label: r, short: r })), rows: teams.map((t) => ({ label: name(c, t), node: t, color: c.nodes[t].c })), cells: teams.map((t) => roles.map((r): MatrixCell | null => { const l = all.filter((q) => q.team === t && q.role === r && q.m != null); const v = mean(l.map((q) => q.m!)); return v == null ? null : { t: fmtNumber(v, 0), tone: heat(v, ...(best.get(r) as [number, number])), tip: l.map((q) => `${name(c, q.s)} ${fmtNumber(q.m, 1)}`).join(", "), node: l[0].s }; })), legend: [[1, "Lowest"], [5, "Highest"]] as [Tone, string][], note: "Mean rating of the people in the role. Shade: within the column." }] },
      ],
    };
  },
};

const states: ScreenDef = {
  id: "states", words: ["career states", "changes"], label: "Career states", about: "What changed for drivers and constructors between two dates of the career", group: "People", size: "wide",
  views: [["drivers", "Drivers"], ["teams", "Constructors"], ["mood", "Mentality"]],
  has: (c) => new Set(rowsOf(c, "states").map((r) => r.day)).size > 1,
  build(c, x) {
    const s = rowsOf(c, "states");
    const b = rowsOf(c, "balances");
    const days = [...new Set(s.map((r) => String(r.at("date")).slice(0, 10)))].sort();
    const from = days.includes(x.opt("from") ?? "") ? x.opt("from")! : days[0];
    const to = days.includes(x.opt("to") ?? "") ? x.opt("to")! : days.at(-1)!;
    const on = (l: typeof s, d: string, k: "driver" | "team") => new Map(l.filter((r) => r.day === day(d)).map((r) => [r.link(k), r]));
    const [a, z] = [on(s, from, "driver"), on(s, to, "driver")];
    const diff = (d: number, k: string) => { const [v, w] = [num(a.get(d)?.at(k)), num(z.get(d)?.at(k))]; return v != null && w != null ? w - v : null; };
    const people = [...z.keys()].filter((d) => a.has(d) && d >= 0);
    const moved = (d: number) => Math.abs(diff(d, "mentality") ?? 0) + Math.abs(diff(d, "marketability") ?? 0) + (a.get(d)!.link("team") !== z.get(d)!.link("team") ? 500 : 0) + (diff(d, "salary") ? 100 : 0);
    const [ba, bz] = [on(b, from, "team"), on(b, to, "team")];
    const main = people.filter((d) => raced(c, "driver").includes(d) && z.get(d)!.link("team") >= 0);
    const control = (id: string, label: string, value: string): Control => ({ id, label, value, options: days.map((d): [string, string] => [d, fmtCell(d, "date")]) });
    return {
      title: "Career states", sub: `${fmtCell(from, "date")} against ${fmtCell(to, "date")}`, href: "/career", controls: [control("from", "From", from), control("to", "To", to)], refs: [...a.values(), ...z.values()].map((r) => r.ref),
      views: [
        { id: "drivers", label: "Drivers", blocks: [table([C("Driver", "node"), C("Then", "node"), C("Now", "node"), C("Salary", "money"), C("Change", "money", { signed: true }), C("Contract ends", "code"), C("Mentality"), C("Change", "int", { signed: true }), C("Marketability"), C("Change", "int", { signed: true })], people.sort((p, q) => moved(q) - moved(p)).map((d) => ({ node: d, color: c.nodes[z.get(d)!.link("team")]?.c, ref: z.get(d)!.ref, v: [d, a.get(d)!.link("team"), z.get(d)!.link("team"), z.get(d)!.at("salary"), diff(d, "salary") || null, z.get(d)!.at("end"), z.get(d)!.at("mentality"), diff(d, "mentality") || null, z.get(d)!.at("marketability"), diff(d, "marketability") || null] })), "The largest changes first.")] },
        ...(bz.size ? [{ id: "teams", label: "Constructors", blocks: [table([C("Constructor", "node"), C("Balance then", "money"), C("Balance now", "money"), C("Change", "money", { signed: true, best: "high" })], [...bz].map(([t, r]) => ({ t, r, v: num(r.at("balance")), w: num(ba.get(t)?.at("balance")) })).sort((p, q) => (q.v ?? 0) - (q.w ?? 0) - ((p.v ?? 0) - (p.w ?? 0))).map((r) => ({ node: r.t, color: c.nodes[r.t]?.c, ref: r.r.ref, v: [r.t, r.w, r.v, r.v != null && r.w != null ? r.v - r.w : null] })))] }] : []),
        ...(days.length > 1 && main.length ? [{ id: "mood", label: "Mentality", blocks: [{ is: "lines" as const, x: days.map((d) => ({ label: fmtCell(d, "date"), short: d.slice(0, 7) })), y: { label: "Mentality", f: "int" as const }, series: main.map((d, i) => ({ ...thing(c, d), quiet: i >= 6, v: days.map((k) => num(s.find((r) => r.link("driver") === d && r.day === day(k))?.at("mentality"))) })) }] }] : []),
      ],
    };
  },
};

const records: ScreenDef = {
  id: "alltime", words: ["lifetime records", "career records", "all time", "all-time"], label: "Lifetime records", about: "Everything the drivers of the save have won in their lives: real results before the career and those of the save together", group: "People",
  views: [["table", "Table"], ["wins", "Wins"], ["firsts", "First and last"]],
  has: (c) => earlierReach(c).totals && results(c).length > 0,
  build(c, x) {
    const people = raced(c, "driver").map((d) => ({ d, t: reachBack(careerCounts(c, d, x.until), earlier(c).get(d), "all"), n: careerCounts(c, d, x.until) }));
    const v = (p: (typeof people)[number], k: Count) => p.t.v[k] ?? 0;
    const list = people.sort((a, b) => v(b, "wins") - v(a, "wins") || v(b, "podiums") - v(a, "podiums") || v(b, "points") - v(a, "points"));
    const KEYS: Count[] = ["titles", "starts", "wins", "podiums", "poles", "fastestLaps", "points"];
    const plus = list.some((p) => Object.keys(p.t.least).length);
    const times = new Map((["starts", "wins", "titles"] as const).map((k) => [k, new Map(lives(c, k, x.until).map((l) => [l.d, l]))]));
    const say = (t: Time | null | undefined) => (t ? (t.r ? t.r.raceId : timeText(t)) : null);
    return {
      title: "Lifetime records", sub: "Everything before the career and in it, added up", href: "/drivers?scope=ever", nodes: list.slice(0, 5).map((p) => p.d), refs: results(c).filter((r) => r.day <= x.until && r.finishPosition === 1 && r.session === "race").map((r) => r.ref),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Driver", "node"), C("Titles", "int", { best: "high" }), C("Starts", "int", { best: "high" }), C("Wins", "int", { best: "high", bar: true }), C("Podiums", "int", { best: "high" }), C("Poles", "int", { best: "high" }), C("Fastest laps", "int", { best: "high" }), C("Points", "points", { best: "high" }), C("Wins in this save")], list.map((p) => { const cells = tallyCells(p.t, 1, KEYS); return { node: p.d, color: colour(c, p.d), ...(cells.least ? { least: cells.least } : {}), v: [p.d, ...cells.v, p.n.wins] }; }), `${sourceOf(c)}${plus ? ` ${PLUS}` : ""} Points as they were given in their day.`)] },
        { id: "wins", label: "Wins", blocks: [{ is: "bars", f: "int", title: "Wins before the career and in it", keys: [{ name: "Before" }, { name: "In this career" }], items: list.filter((p) => v(p, "wins")).map((p) => ({ label: brief(c, p.d), node: p.d, color: colour(c, p.d), v: [v(p, "wins") - (p.n.wins ?? 0), p.n.wins ?? 0] })) }] },
        { id: "firsts", label: "First and last", blocks: [table([C("Driver", "node"), C("First start", "node"), C("First win", "node"), C("Latest win", "node"), C("First title", "text")], list.map((p) => { const [s, w, t] = (["starts", "wins", "titles"] as const).map((k) => times.get(k)!.get(p.d)); return { node: p.d, color: colour(c, p.d), v: [p.d, say(s?.first), say(w?.first), say(w?.last), t?.first ? String(t.first.year) : null] }; }), sourceOf(c))] },
      ],
    };
  },
};
export const PEOPLE: ScreenDef[] = [driver, market, ratings, staff, states, records];
