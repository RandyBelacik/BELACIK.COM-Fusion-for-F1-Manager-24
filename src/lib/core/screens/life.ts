import { reachBack, shownCount } from "@/lib/analytics/earlier";
import { headToHead, mean } from "@/lib/analytics";
import { readLetters } from "@/lib/analytics/real";
import { classified, runs } from "@/lib/analytics/patterns";
import { milestones, nextMark, type MarkKind } from "@/lib/analytics/records";
import { fmtNumber } from "@/lib/format";
import { careerCounts, earlier, earlierReach, kindOf, pastStarts, PLUS, polesIn, prior, REACH, reachOf, sourceOf, startsOf, type Start } from "../earlier";
import { circuitOf, finished, once, qualifyingFacts, results, standings, type CoreResult } from "../facts";
import { findNode, fmtCell, ofKind, type Core } from "../model";
import { brief, C, colour, name, pickControl, placeText, raced, racesOf, rowsOf, seasonsRun, sum, table, tidy, until, yearOf } from "./base";
import type { Block, MatrixCell, Row, ScreenDef, Tone, View } from "./types";

const main = (l: CoreResult[]) => l.filter((r) => r.session === "race");
const NOUN: Record<MarkKind, [string, string]> = { starts: ["start", "Starts"], wins: ["win", "Wins"], podiums: ["podium", "Podiums"], poles: ["pole", "Poles"], points: ["points", "Points"] };
export const markText = (kind: MarkKind, n: number) => (n === 1 ? `First ${kind === "points" ? "points" : NOUN[kind][0]}` : kind === "points" ? `${fmtNumber(n)} points` : `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : "th"} ${NOUN[kind][0]}`);
const toneOf = (r: CoreResult): Tone => (r.status === "dnf" || r.status === "dsq" ? "ret" : r.finishPosition == null ? "none" : r.finishPosition <= 3 ? (`p${r.finishPosition}` as Tone) : r.points > 0 ? "pts" : "none");

/** Races in which an entrant stood first in stored qualifying. Null when one of its races lacks it: the first of those left would not be the first. */
export const polesOf = (c: Core, i: number) => {
  const own = (q: { driverId: number; teamId: number }) => (kindOf(c, i) === "team" ? q.teamId : q.driverId) === i;
  const first = qualifyingFacts(c).filter((q) => q.position === 1);
  const stored = new Set(first.map((q) => q.raceId));
  return main(results(c)).filter(own).every((r) => stored.has(r.raceId)) ? new Set(first.filter(own).map((q) => q.raceId)) : null;
};
const KINDS_OF: MarkKind[] = ["starts", "wins", "podiums", "poles", "points"];
/**
 * What one entrant reached, race by race. The count begins with what they had before the career where that is known exactly;
 * otherwise it is one of this career alone (`within`), and says so.
 */
export const reached = (c: Core, i: number, day = Infinity) => once(c, `reached ${i} ${day}`, () => {
  const team = kindOf(c, i) === "team";
  const poles = polesOf(c, i);
  const kinds = KINDS_OF.filter((k) => k !== "poles" || poles != null);
  const had = kinds.map((k) => [k, prior(c, i, k)] as const);
  const got = milestones(until(results(c), day).filter((r) => (team ? r.teamId : r.driverId) === i), poles ?? new Set(), team, Object.fromEntries(had.flatMap(([k, p]) => (p.exact ? [[k, p.n]] : []))));
  return { ...got, kinds, within: new Set(had.flatMap(([k, p]) => (p.exact ? [] : [k]))) };
});
/** The first or a round number, and whether it is one of this career only. */
export const reachedText = (m: { kind: MarkKind; n: number }, within: ReadonlySet<MarkKind>) => `${markText(m.kind, m.n)}${within.has(m.kind) ? " of this career" : ""}`;

/** Everything the save holds about one driver or one constructor, from the first season to the last. */
const life: ScreenDef = {
  id: "life", words: ["entire career", "career of", "career", "journey"], label: "Entire career", about: "One driver or one constructor from the first season to the last: every race, every season, milestones, people and circuits", group: "Championship", size: "wide",
  takes: { kinds: ["driver", "team"], max: 1, needs: true }, words2: REACH,
  views: [["poster", "Poster"], ["seasons", "Seasons"], ["races", "Every race"], ["course", "Course"], ["marks", "Milestones"], ["people", "People"], ["circuits", "Circuits"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const i = x.nodes[0] ?? standings(c, seasonsRun(c).at(-1)!)[0]?.key ?? raced(c, "driver")[0];
    if (i == null) return null;
    const kind = kindOf(c, i);
    const own = until(results(c), x.until).filter((r) => (kind === "team" ? r.teamId : r.driverId) === i);
    const { span, controls } = reachOf(c, x, ["seasons", "races"]);
    const before = earlier(c).get(i);
    if (!own.length && !before?.seasons.length) return null;
    const known = seasonsRun(c).filter((s) => own.some((r) => r.seasonId === s));
    const counts = careerCounts(c, i, x.until);
    const total = reachBack(counts, before, span);
    // Beside a figure of the career: what it makes of a whole life.
    const ever = span === "career" && before ? reachBack(counts, before, "all") : null;
    const lifetime = (k: keyof typeof total.v) => { const [v, n] = [ever?.v[k], total.v[k]]; return v != null && n != null && v > n ? { sub: `${fmtCell(v, "points")}${ever!.least[k] ? "+" : ""} in a lifetime` } : {}; };
    const plus = (k: keyof typeof total.v) => { const v = shownCount(total, k); return v == null ? "—" : `${fmtCell(v, "points")}${total.least[k] ? "+" : ""}`; };
    const place = new Map(known.map((s) => [s, standings(c, s, kind, x.until).find((r) => r.key === i)?.position ?? null]));
    const best = [...known.flatMap((s) => (place.get(s) != null ? [{ p: place.get(s)!, over: finished(c, s, x.until), y: `${yearOf(c, s)}${finished(c, s, x.until) ? "" : " so far"}` }] : [])), ...(span === "career" ? [] : (before?.seasons ?? []).flatMap((s) => (s.place != null ? [{ p: s.place, over: true, y: String(s.season) }] : [])))].sort((a, b) => a.p - b.p || a.y.localeCompare(b.y));
    // A season that still runs has no final place, so it counts here only while there is no other.
    const done = best.some((b) => b.over) ? best.filter((b) => b.over) : best;
    const top = done.filter((b) => b.p === done[0]?.p);
    const years = [...(span === "career" ? [] : (before?.seasons ?? []).map((s) => String(s.season))), ...known.map((s) => yearOf(c, s))];
    const teams = kind === "driver" ? [...new Set(own.map((r) => r.teamId))] : [];
    const drivers = kind === "team" ? [...Map.groupBy(main(own), (r) => r.driverId)].sort((a, b) => a[1][0].day - b[1][0].day || b[1].length - a[1].length).map(([d]) => d) : [];

    const figures: Block = { is: "figures", items: [
      { label: "Seasons", value: String(years.length), sub: years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0] },
      ...([["Titles", "titles"], [kind === "team" ? "Races" : "Starts", "starts"], ["Wins", "wins"], ["Podiums", "podiums"], ["Poles", "poles"], ["Points", "points"]] as const).map(([label, k]) => ({ label, value: plus(k), ...lifetime(k) })),
      ...(top.length ? [{ label: "Best season", value: `P${top[0].p}`, sub: top.length > 3 ? `${top.length} times` : top.map((b) => b.y).join(", ") }] : []),
    ] };

    // Season by season, the earlier ones on request.
    const mates = (s: number): Row["v"][number] => {
      const l = main(own).filter((r) => r.seasonId === s);
      if (kind === "team") return [...Map.groupBy(l, (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length).slice(0, 4).map(([d]) => brief(c, d)).join(", ");
      return [...new Set(l.map((r) => r.teamId))].map((t) => name(c, t)).join(", ");
    };
    const rows: Row[] = known.map((s): Row => {
      const l = own.filter((r) => r.seasonId === s);
      const m = main(l).filter((r) => r.status !== "dns");
      const fin = m.filter(classified).map((r) => r.finishPosition!);
      return { node: s, color: colour(c, i, s), mark: finished(c, s, x.until) && place.get(s) === 1, v: [s, mates(s), kind === "team" ? new Set(m.map((r) => r.raceId)).size : m.length, fin.filter((p) => p === 1).length, fin.filter((p) => p <= 3).length, polesIn(c, i, s, x.until), tidy(sum(l.map((r) => r.points))), place.get(s) ?? null, mean(fin), m.filter((r) => r.status === "dnf").length] };
    });
    const past = new Map(ofKind(c, "past").map((n) => [String(c.nodes[n].id), n]));
    const teamThen = (year: number) => {
      const t = [...new Set([...rowsOf(c, "careers").filter((r) => kind === "driver" && r.link("driver") === i && r.at("series") === "Formula 1" && Number(r.at("season")) === year), ...rowsOf(c, "finals").filter((r) => kind === "driver" && r.link("driver") === i && r.link("past") >= 0 && Number(c.nodes[r.link("past")].id) === year)].map((r) => r.link("team")).filter((t) => t >= 0))];
      return t.map((k) => name(c, k)).join(", ") || null;
    };
    const old: Row[] = span === "career" ? [] : (before?.seasons ?? []).map((s) => {
      const least = Object.fromEntries((s.partial ?? []).flatMap((k) => { const j = { wins: 3, podiums: 4, starts: 2, poles: 5, points: 6 }[k as string]; return j ? [[j, "Only some races of that season are stored"]] : []; }));
      return { node: past.get(String(s.season)), mark: s.place === 1, ...(Object.keys(least).length ? { least } : {}), v: [past.get(String(s.season)) ?? String(s.season), s.team ?? teamThen(s.season), s.starts, s.wins, s.podiums, s.poles, s.points, s.place, null, null] };
    });
    const cols = [C("Season", "node"), C(kind === "team" ? "Drivers" : "Constructor", "text"), C("Races"), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Poles", "int", { best: "high" }), C("Points", "points", { best: "high", bar: true }), C("Place", "int", { best: "low" }), C("Average finish", "num", { best: "low" }), C("Retired")];

    // Every race.
    const lines = known.flatMap((s) => (kind === "driver" ? [{ s, d: i }] : [...Map.groupBy(main(own).filter((r) => r.seasonId === s), (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length).map(([d]) => ({ s, d }))));
    // The real races before the career, the better car of a constructor.
    const letters = span === "career" ? undefined : [...(c.real?.drivers ?? []), ...(c.real?.teams ?? [])].find(([k]) => k === i)?.[1].letters;
    const then = Object.entries(letters ?? {}).map(([y, l]) => ({ y: Number(y), l: readLetters(l) })).filter(({ y }) => span === "all" || y >= earlierReach(c).since);
    const length = Math.max(0, ...known.map((s) => racesOf(c, s).length), ...then.map(({ l }) => l.length));
    const grid: Block = {
      is: "matrix", corner: "Season", cols: Array.from({ length }, (_, k) => ({ label: `Round ${k + 1}`, short: `${k + 1}` })),
      rows: [...then.map(({ y }) => ({ label: kind === "driver" || !known.length ? String(y) : `${y} better car`, node: past.get(String(y)) })), ...lines.map(({ s, d }) => ({ label: kind === "driver" ? yearOf(c, s) : `${yearOf(c, s)} ${brief(c, d)}`, node: kind === "driver" ? s : d, color: colour(c, i, s) }))],
      cells: [
        ...then.map(({ y, l }) => Array.from({ length }, (_, k): MatrixCell | null => { const q = l[k]; const text = q?.place == null ? "Ret" : String(q.place); return q ? { t: text, tone: q.place == null ? "ret" : q.place <= 3 ? (`p${q.place}` as Tone) : q.scored ? "pts" : "none", tip: `${y} ${c.real!.calendar[y]?.[k] ?? `round ${k + 1}`} Grand Prix: ${q.place == null ? "not classified" : text}` } : null; })),
        ...lines.map(({ s, d }) => { const cal = racesOf(c, s); return Array.from({ length }, (_, k): MatrixCell | null => { const r = main(own).find((q) => q.raceId === cal[k] && q.driverId === d); return r ? { t: placeText(r), tone: toneOf(r), tip: `${name(c, r.raceId)}: ${placeText(r)}${r.gridPosition != null ? `, started ${r.gridPosition}` : ""}${r.points ? `, ${fmtCell(r.points, "points")} ${r.points === 1 ? "point" : "points"}` : ""}`, node: r.raceId, strong: r.fastestLap } : null; }); }),
      ],
      legend: [["p1", "Win"], ["p2", "Second"], ["p3", "Third"], ["pts", "Points"], ["ret", "Retired"]], note: `Bold: fastest lap. A round is the place of the race in its own season.${then.length ? ` ${sourceOf(c)}` : ""}`,
    };

    // Course over the career.
    const all = [...new Set(main(until(results(c), x.until)).filter((r) => known.includes(r.seasonId)).map((r) => r.raceId))];
    const byRace = Map.groupBy(own, (r) => r.raceId);
    let added = 0;
    const course = all.map((r) => { const l = byRace.get(r) ?? []; added = tidy(added + sum(l.map((q) => q.points))); return { r, added, day: Math.max(...results(c).filter((q) => q.raceId === r).map((q) => q.day)) }; });
    const roll = (n: number, k: number) => { const l = all.slice(Math.max(0, k - n + 1), k + 1).flatMap((r) => main(byRace.get(r) ?? []).filter(classified).map((q) => q.finishPosition!)); return k >= n - 1 && l.length >= Math.ceil(n / 2) ? mean(l) : null; };
    const axis = course.map((r) => ({ label: name(c, r.r), short: c.nodes[r.r].n.slice(0, 4), node: r.r }));
    const shade = colour(c, i);

    const got = reached(c, i, x.until);
    const next = got.kinds.flatMap((k) => { const n = nextMark(k, got.now[k]); return n && got.now[k] > 0 ? [{ k, ...n }] : []; });
    const starts = main(own).filter((r) => r.status !== "dns");
    const races = [...Map.groupBy(own, (r) => r.raceId)].map(([r, l]) => ({ r, l, p: tidy(sum(l.map((q) => q.points))) }));
    // A constructor by its better car. A run of a lifetime may begin before the career and go on in it.
    const run = kind === "driver" ? starts : races.map(({ l }) => main(l).sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99))[0]).filter(Boolean);
    const lived = pastStarts(c, i).length > 0;
    const streak = (label: string, ok: (s: Start) => boolean) => {
      const [u, e] = [false, true].map((whole) => runs(startsOf(c, i, run, whole), (s) => s != null && ok(s)));
      const [a, b] = [u.longest as Start[], e.longest as Start[]];
      return a.length > 1 || b.length > 1 ? [{ v: [label, a.length, a[0]?.r?.raceId ?? -1, a.at(-1)?.r?.raceId ?? -1, u.now.length, ...(lived ? [b.length, `${b[0].race} to ${b.at(-1)!.race}`] : [])] }] : [];
    };
    const climb = [...starts].filter((r) => classified(r) && r.gridPosition != null).map((r) => ({ r, g: r.gridPosition! - r.finishPosition! })).filter((q) => q.g > 0).sort((a, b) => b.g - a.g).slice(0, 5);
    const big = [...races].sort((a, b) => b.p - a.p).filter((q) => q.p > 0).slice(0, 5);

    const people = kind === "driver" ? mateRows(c, i, own) : driverRows(c, i, own, drivers);
    const places = [...Map.groupBy(main(own), (r) => circuitOf(c, r.raceId))].filter(([k]) => k >= 0).map(([k, l]) => { const f = l.filter(classified).map((r) => r.finishPosition!); return { k, v: [k, l.length, f.length ? Math.min(...f) : null, mean(f), f.filter((p) => p === 1).length, f.filter((p) => p <= 3).length, tidy(sum(own.filter((r) => circuitOf(c, r.raceId) === k).map((r) => r.points))), l.filter((r) => r.status === "dnf").length] }; }).sort((a, b) => (Number(b.v[6]) / Number(b.v[1])) - (Number(a.v[6]) / Number(a.v[1])));
    const views: (View | null)[] = [
      main(own).length ? { id: "poster", label: "Poster", blocks: [{ is: "poster", node: i, until: x.until }] } : null,
      { id: "seasons", label: "Seasons", blocks: [figures, table(cols, [...old, ...rows], [span === "career" ? null : `${sourceOf(c)}${Object.keys(total.least).length ? ` ${PLUS}` : ""}`, "Marked: champion. Poles of a finished season come from the season record of the game, where its starts agree with the results."].filter(Boolean).join(" "))] },
      lines.length ? { id: "races", label: "Every race", blocks: [grid] } : null,
      course.length > 1 ? { id: "course", label: "Course", blocks: [
        { is: "lines", title: "Place in the championship after every race", x: axis, y: { label: "Place", f: "int", places: true }, series: [{ name: brief(c, i), node: i, color: shade, v: course.map((r) => (byRace.size ? (once(c, `after ${kind} ${r.r}`, () => new Map(standings(c, results(c).find((q) => q.raceId === r.r)!.seasonId, kind, r.day).map((q) => [q.key, q.position]))).get(i) ?? null) : null)) }], note: "It begins again with every season." },
        { is: "lines", title: "Average finish of the last five races", x: axis, y: { label: "Place", f: "num", places: true }, series: [{ name: brief(c, i), node: i, color: shade, v: all.map((_, k) => roll(5, k)) }], note: "Retirements do not count." },
        { is: "lines", title: "Points added up", x: axis, y: { label: "Points", f: "points" }, series: kind === "team" ? [{ name: name(c, i), node: i, color: shade, v: course.map((r) => r.added) }] : [{ name: brief(c, i), node: i, color: shade, v: course.map((r) => r.added) }] },
      ] } : null,
      got.list.length || next.length ? { id: "marks", label: "Milestones", blocks: [
        ...(next.length ? [table([C("Next", "text"), C("Now", "points"), C("Missing", "points")], next.map((n) => ({ v: [reachedText({ kind: n.k, n: n.mark }, got.within), got.now[n.k], n.missing] })), undefined, "Ahead")] : []),
        ...(got.list.length ? [table([C("Reached", "text"), C("Race", "node"), C("Date", "date")], [...got.list].reverse().map((m) => ({ node: m.raceId, mark: m.n === 1, v: [reachedText(m, got.within), m.raceId, c.nodes[m.raceId].t ?? null] })), `Counted from the first race in Formula 1, with those before this career. ${sourceOf(c)}${got.within.size ? " Where they are not known in full, only this career is counted and the line says so." : ""} Marked: the first of its kind.${got.kinds.includes("poles") ? "" : " Poles are left out: qualifying is not stored for every race."}`, "Reached")] : []),
        ...((l) => (l.length ? [table([C("Longest run", "text"), C("Races", "int", { bar: true }), C("From", "node"), C("To", "node"), C("Going on", "int", { tip: "Length of the run that is still open" }), ...(lived ? [C("In a lifetime", "int", { tip: "With the real races before the career" }), C("When", "text")] : [])], l, undefined, "Runs")] : []))([...streak("Wins", (s) => s.place === 1), ...streak("Podiums", (s) => s.place != null && s.place <= 3), ...streak("Points", (s) => s.scored), ...streak("Without a retirement", (s) => s.place != null)]),
        ...(big.length ? [{ is: "bars" as const, f: "points" as const, title: "Best weekends by points", items: big.map((q) => ({ label: name(c, q.r), node: q.r, color: shade, v: [q.p] })) }] : []),
        ...(climb.length ? [table([C("Race", "node"), ...(kind === "team" ? [C("Driver", "node")] : []), C("Started"), C("Finished"), C("Gained", "int", { bar: true })], climb.map(({ r, g }) => ({ node: r.raceId, ref: r.ref, v: [r.raceId, ...(kind === "team" ? [r.driverId] : []), r.gridPosition, r.finishPosition, g] })), undefined, "Most places gained")] : []),
      ] } : null,
      people ? { id: "people", label: kind === "driver" ? "Teammates" : "Drivers", blocks: [people] } : null,
      places.length ? { id: "circuits", label: "Circuits", blocks: [table([C("Circuit", "node"), C("Races"), C("Best", "int", { best: "low" }), C("Average", "num", { best: "low" }), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Points", "points", { bar: true }), C("Retired")], places.map((r) => ({ node: r.k, v: r.v })), "By points for each race, best first.")] } : null,
    ];
    return {
      title: `${name(c, i)}, the entire career`, sub: [years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0], teams.length ? teams.map((t) => name(c, t)).join(", ") : null].filter(Boolean).join(", "),
      href: `${c.nodes[i].href}?tab=${kind === "driver" ? "career" : "history"}`, nodes: [i, ...teams], refs: own.map((r) => r.ref),
      controls: [pickControl(c, "node", kind === "team" ? "Constructor" : "Driver", ((l) => (l.includes(i) ? l : [i, ...l]))(raced(c, kind)), [i]), ...(before?.seasons.length || before?.total ? controls : [])],
      views: views.filter((v): v is View => v != null),
    };
  },
};

/** Everyone who shared a constructor with a driver, race by race. */
function mateRows(c: Core, i: number, own: CoreResult[]): Block | null {
  const at = new Set(own.map((r) => `${r.raceId} ${r.teamId}`));
  const other = main(results(c)).filter((r) => r.driverId !== i && at.has(`${r.raceId} ${r.teamId}`));
  const rows = [...Map.groupBy(other, (r) => r.driverId)].map(([d, l]) => {
    const with_ = new Set(l.map((r) => r.raceId));
    const h = headToHead(i, d, results(c).filter((r) => with_.has(r.raceId)), qualifyingFacts(c).filter((q) => with_.has(q.raceId)));
    const p = (k: number) => tidy(sum(results(c).filter((r) => r.driverId === k && with_.has(r.raceId)).map((r) => r.points)));
    const grid = l.map((r) => [own.find((q) => q.raceId === r.raceId && q.session === "race")?.gridPosition, r.gridPosition] as const).filter(([a, b]) => a != null && b != null);
    const seasons = [...new Set(l.map((r) => yearOf(c, r.seasonId)))];
    return { d, l, v: [d, name(c, l[0].teamId), seasons.join(", "), l.length, h.raceAhead[0], h.raceAhead[1], grid.filter(([a, b]) => a! < b!).length, grid.filter(([a, b]) => a! > b!).length, p(i), p(d)] };
  }).sort((a, b) => b.l.length - a.l.length);
  return rows.length ? table([C("Teammate", "node"), C("Constructor", "text"), C("Seasons", "text"), C("Races"), C("Ahead", "int", { tip: "Races finished ahead of the teammate" }), C("Behind"), C("Started ahead"), C("Started behind"), C("Points", "points"), C("Points of the teammate", "points")], rows.map((r) => ({ node: r.d, color: colour(c, r.d), v: r.v })), "Only races in which both drove for the same constructor.") : null;
}
/** Everyone who drove for a constructor. */
function driverRows(c: Core, i: number, own: CoreResult[], drivers: number[]): Block | null {
  return drivers.length ? table([C("Driver", "node"), C("Seasons", "text"), C("Starts", "int", { bar: true }), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Points", "points", { best: "high" }), C("Points a race", "num", { best: "high" }), C("Average finish", "num", { best: "low" }), C("Retired")], drivers.map((d) => {
    const l = own.filter((r) => r.driverId === d);
    const m = main(l).filter((r) => r.status !== "dns");
    const f = m.filter(classified).map((r) => r.finishPosition!);
    const p = tidy(sum(l.map((r) => r.points)));
    return { node: d, color: c.nodes[i].c, v: [d, [...new Set(l.map((r) => yearOf(c, r.seasonId)))].join(", "), m.length, f.filter((k) => k === 1).length, f.filter((k) => k <= 3).length, p, m.length ? p / m.length : null, mean(f), m.filter((r) => r.status === "dnf").length] };
  }), "In the order they arrived. Points a race take in sprints.") : null;
}

export const LIFE: ScreenDef[] = [life];
export const lifeLine = (c: Core, key: string) => (findNode(c, key) >= 0 ? `entire career @${key}` : null);
