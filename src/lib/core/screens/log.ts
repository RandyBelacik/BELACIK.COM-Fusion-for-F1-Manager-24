import { results, standings } from "../facts";
import { brief, C, name, pickControl, placeText, raced, racesOf, reach, roundAxis, seasonsRun, SPANS, sum, table, tidy } from "./base";
import type { Core } from "../model";
import type { ScreenDef } from "./types";

const teamsOf = (c: Core) => [...raced(c, "team")].sort((a, b) => name(c, a).localeCompare(name(c, b)));

/** The career as it went for one constructor, weekend by weekend. */
export const LOG: ScreenDef = {
  id: "log", words: ["season log", "career log", "diary", "logbook"], label: "Season log", about: "A season or the career weekend by weekend for one constructor: starts, finishes, points and the table after it", group: "Championship", season: true, size: "wide", takes: { kinds: ["team"], max: 1 },
  words2: SPANS, views: [["log", "Weekends"], ["course", "Place in the table"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const t = x.nodes[0] ?? c.career.playerTeam ?? standings(c, x.season, "team", x.until)[0]?.key;
    if (t == null || t < 0) return null;
    const known = seasonsRun(c).filter((s) => results(c).some((r) => r.teamId === t && r.seasonId === s));
    if (!known.length) return null;
    const reached = reach(c, { ...x, season: known.includes(x.season) ? x.season : known.at(-1)! }, "season", known);
    const { all, list, seasons } = reached;
    const own = list.filter((r) => r.teamId === t);
    const run = seasons.flatMap((s) => racesOf(c, s).filter((r) => list.some((q) => q.raceId === r && q.session === "race")).map((r, i) => ({ r, s, i })));
    // Over a career the drivers change, so there the cars of a weekend share one column.
    const drivers = [...Map.groupBy(own, (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length).map(([d]) => d).slice(0, 4);
    const lastDay = new Map(run.map(({ r }) => [r, Math.max(...list.filter((q) => q.raceId === r).map((q) => q.day))]));
    const rows = run.map(({ r, s, i }) => {
      const l = own.filter((q) => q.raceId === r);
      const at = standings(c, s, "team", lastDay.get(r)).find((q) => q.key === t);
      const w = list.find((q) => q.raceId === r && q.session === "race" && q.finishPosition === 1);
      const cell = (d: number, k: "race" | "sprint") => { const q = l.find((e) => e.driverId === d && e.session === k); return q ? `${q.gridPosition != null && k === "race" ? `${q.gridPosition} → ` : ""}${placeText(q)}` : null; };
      const cars = [...new Set(l.filter((q) => q.session === "race").sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99)).map((q) => q.driverId))];
      return { r, s, i, w, at, points: tidy(sum(l.map((q) => q.points))), cells: all ? [cars.map((d) => `${brief(c, d)} ${cell(d, "race")}`).join(", ") || null] : drivers.map((d) => cell(d, "race")), sprint: (all ? cars : drivers).map((d) => cell(d, "sprint")).filter(Boolean).join(", ") || null };
    });
    const sprints = rows.some((r) => r.sprint);
    const top = Math.max(0, ...rows.map((r) => r.points));
    return {
      title: `${all ? "Career" : "Season"} log${reached.title}, ${name(c, t)}`, sub: all ? `${rows.length} weekends` : `${rows.length} of ${racesOf(c, seasons[0]).length} weekends`, href: "/log", nodes: [t, ...drivers], refs: own.map((r) => r.ref),
      controls: [...reached.controls, pickControl(c, "node", "Constructor", teamsOf(c).includes(t) ? teamsOf(c) : [t, ...teamsOf(c)], [t])],
      views: [
        { id: "log", label: "Weekends", blocks: [table([...(all ? [] : [C("", "int", { tip: "Round" })]), C("Race", "node"), ...(all ? [C("Cars", "text", { tip: "Start and finish of each" })] : drivers.map((d) => C(brief(c, d), "text", { tip: "Start and finish" }))), ...(sprints ? [C("Sprint", "text", { tip: "Finish of each car" })] : []), C("Points", "points", { bar: true }), C("Total", "points", { tip: "In the championship of that season" }), C("Place", "int", { tip: "Among the constructors after the weekend" }), C("Winner", "node")], rows.map((r) => ({ node: r.r, color: c.nodes[t].c, mark: r.points > 0 && r.points === top, v: [...(all ? [] : [r.i + 1]), r.r, ...r.cells, ...(sprints ? [r.sprint] : []), r.points, r.at?.points ?? null, r.at?.position ?? null, r.w?.driverId ?? -1] })).reverse(), top > 0 ? "The newest first. Marked: the weekend with the most points." : "The newest first.")] },
        ...(rows.length > 1 ? [{ id: "course", label: "Place in the table", blocks: [{ is: "lines" as const, x: roundAxis(c, rows.map((r) => r.r)), y: { label: "Place", f: "int" as const, places: true }, series: [{ name: name(c, t), node: t, color: c.nodes[t].c, v: rows.map((r) => r.at?.position ?? null) }, ...drivers.slice(0, 2).map((d, i) => ({ name: brief(c, d), node: d, color: c.nodes[t].c, dash: i > 0, quiet: true, v: rows.map((r) => standings(c, r.s, "driver", lastDay.get(r.r)).find((q) => q.key === d)?.position ?? null) }))], ...(all ? { note: "It begins again with every season." } : {}) }] }] : []),
      ],
    };
  },
};
