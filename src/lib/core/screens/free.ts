import { mean } from "@/lib/analytics/statistics";
import { pickOf, pickTitle } from "../pick";
import { ask, askAll, MEASURES, type Answer } from "../ask";
import { finished, once, results, standings } from "../facts";
import { findNode, fmtCell, ofKind, recordsUnder, type Core, type RecordRef } from "../model";
import { about } from "../about";
import { earlier } from "../earlier";
import { runOf } from "../run";
import { signals } from "../signals";
import { KIND_LABEL, type Cell, type Format } from "../types";
import { brief, C, colour, dashes, name, num, pickControl, raced, racesOf, reach, roundAxis, rowsOf, seasonsRun, SPANS, sum, table, thing, tidy, until, yearOf } from "./base";
import { ratingMean, ratingRadar } from "./people";
import { statsOf } from "./track";
import type { Block, Column, Control, MatrixCell, ScreenDef, Tone, View } from "./types";

const career: ScreenDef = {
  id: "career", words: ["overview", "career totals", "career"], label: "Career", about: "Champions of every season and the totals of everyone who raced", group: "Championship", size: "wide",
  views: [["seasons", "Seasons"], ["drivers", "Drivers"], ["teams", "Constructors"], ["wins", "Wins"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    const list = until(results(c), x.until);
    if (!list.length) return null;
    const years = seasonsRun(c).filter((s) => list.some((r) => r.seasonId === s));
    const main = list.filter((r) => r.session === "race");
    const drivers = [...new Set(list.map((r) => r.driverId))].map((d) => ({ d, s: statsOf(c, d, -1, x.until), titles: years.filter((y) => finished(c, y, x.until) && standings(c, y)[0]?.key === d).length })).sort((a, b) => b.s.wins - a.s.wins || b.s.podiums - a.s.podiums || b.s.points - a.s.points);
    const teams = [...new Set(list.map((r) => r.teamId))].map((t) => { const own = main.filter((r) => r.teamId === t); return { t, points: tidy(sum(list.filter((r) => r.teamId === t).map((r) => r.points))), wins: own.filter((r) => r.finishPosition === 1).length, podiums: own.filter((r) => (r.finishPosition ?? 99) <= 3).length, races: new Set(own.map((r) => r.raceId)).size, titles: years.filter((y) => finished(c, y, x.until) && standings(c, y, "team")[0]?.key === t).length, out: own.filter((r) => r.status === "dnf").length, starts: own.filter((r) => r.status !== "dns").length }; }).sort((a, b) => b.points - a.points);
    const winners = drivers.filter((r) => r.s.wins).slice(0, 14);
    return {
      title: c.career.name, sub: `${years.length} ${years.length === 1 ? "season" : "seasons"}, ${new Set(main.map((r) => r.raceId)).size} races run`, href: "/seasons", nodes: years,
      views: [
        { id: "seasons", label: "Seasons", blocks: [table([C("Season", "node"), C("Races", "text"), C("Champion", "node", { tip: "Of a season that is not over: the leader" }), C("Points", "points"), C("Ahead by", "points"), C("Constructors' champion", "node"), C("Most wins", "node"), C("Wins"), C("State", "text")], years.map((y) => { const t = standings(c, y, "driver", x.until); const k = standings(c, y, "team", x.until); const w = [...t].sort((a, b) => b.wins - a.wins)[0]; const run = new Set(main.filter((r) => r.seasonId === y).map((r) => r.raceId)).size; const over = finished(c, y, x.until); return { node: y, color: colour(c, t[0].key, y), v: [y, `${run} of ${racesOf(c, y).length}`, t[0].key, t[0].points, t[1] ? tidy(t[0].points - t[1].points) : null, k[0].key, w.wins ? w.key : -1, w.wins || null, over ? "Decided" : "Running"] }; }).reverse())] },
        { id: "drivers", label: "Drivers", blocks: [table([C("Driver", "node"), C("Titles", "int", { best: "high" }), C("Starts"), C("Wins", "int", { best: "high", bar: true }), C("Podiums", "int", { best: "high" }), C("Points", "points", { best: "high" }), C("A start", "num", { best: "high", tip: "Race points for each start" }), C("Average finish", "num", { best: "low" }), C("Fastest laps", "int", { best: "high" }), C("Retired")], drivers.map(({ d, s, titles }) => ({ node: d, color: colour(c, d), v: [d, titles, s.starts, s.wins, s.podiums, s.points, s.pointsPerStart, s.avgFinish, s.fastestLaps, s.dnfs] })))] },
        { id: "teams", label: "Constructors", blocks: [table([C("Constructor", "node"), C("Titles", "int", { best: "high" }), C("Races"), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Points", "points", { best: "high", bar: true }), C("Retired", "share", { best: "low" })], teams.map((r) => ({ node: r.t, color: c.nodes[r.t].c, v: [r.t, r.titles, r.races, r.wins, r.podiums, r.points, r.starts ? r.out / r.starts : null] })))] },
        { id: "wins", label: "Wins", blocks: [{ is: "bars", f: "int", title: "Race wins by season", keys: years.map((y) => ({ name: yearOf(c, y) })), items: winners.map(({ d }) => ({ label: brief(c, d), node: d, color: colour(c, d), v: years.map((y) => main.filter((r) => r.driverId === d && r.seasonId === y && r.finishPosition === 1).length) })) }] },
      ],
    };
  },
};

const compare: ScreenDef = {
  id: "compare", words: ["compare", "comparison"], label: "Compare", about: "Up to four drivers or constructors, measure by measure", group: "Analysis", season: true, takes: { kinds: ["driver", "team"], max: 4 },
  words2: { constructors: ["of", "teams"], teams: ["of", "teams"], drivers: ["of", "drivers"], ...SPANS },
  views: [["table", "Table"], ["points", "Points"], ["places", "Places"], ["radar", "Radar"]],
  has: (c) => raced(c, "driver").length > 1,
  build(c, x) {
    const kind = x.nodes.length ? (c.nodes[x.nodes[0]].k as "driver" | "team") : x.opt("of") === "teams" ? "team" : "driver";
    const { all, list, season, controls, sub } = reach(c, x, "all");
    const key = kind === "team" ? ("teamId" as const) : ("driverId" as const);
    // Who leads now is asked first, also when the whole career is counted.
    const order = standings(c, x.season, kind, x.until).map((r) => r.key);
    const asked = x.nodes.filter((n) => c.nodes[n].k === kind);
    const chosen = asked.length ? asked : order.slice(0, 2);
    if (!chosen.length) return null;
    const races = [...new Map(list.filter((r) => r.session === "race" && chosen.includes(r[key])).map((r) => [r.raceId, r.day])).entries()].sort((a, b) => a[1] - b[1]).map(([r]) => r);
    const dash = dashes(c, chosen, season);
    const pts = (n: number) => { let t = 0; return races.map((r) => (t = tidy(t + sum(list.filter((q) => q.raceId === r && q[key] === n).map((q) => q.points))))); };
    const best = (n: number) => races.map((r) => { const l = list.filter((q) => q.raceId === r && q[key] === n && q.session === "race" && q.finishPosition != null).map((q) => q.finishPosition!); return l.length ? Math.min(...l) : null; });
    const rows = kind === "driver"
      ? table([C("Driver", "node"), C("Points", "points", { best: "high" }), C("Starts"), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Poles", "int", { best: "high" }), C("Average grid", "num", { best: "low" }), C("Average finish", "num", { best: "low" }), C("Gained a race", "num", { signed: true, best: "high" }), C("A start", "num", { best: "high", tip: "Race points for each start" }), C("Retired", "int", { best: "low" }), C("Rating", "num", { best: "high" }), C("Salary a year", "money")],
        chosen.map((d) => { const s = statsOf(c, d, season, x.until); const pay = Math.max(-1, ...rowsOf(c, "contracts").filter((r) => r.link("driver") === d).map((r) => num(r.at("salary")) ?? -1)); return { node: d, color: colour(c, d, season), v: [d, s.points, s.starts, s.wins, s.podiums, s.poles, s.avgGrid, s.avgFinish, s.avgPositionsGained, s.pointsPerStart, s.dnfs, ratingMean(c, d), pay < 0 ? null : pay] }; }))
      : table([C("Constructor", "node"), C("Points", "points", { best: "high" }), C("Wins", "int", { best: "high" }), C("Podiums", "int", { best: "high" }), C("Average finish", "num", { best: "low" }), C("Retired", "int", { best: "low" }), C("Points a race", "num", { best: "high" })],
        chosen.map((t) => { const l = list.filter((r) => r.teamId === t); const m = l.filter((r) => r.session === "race"); const p = tidy(sum(l.map((r) => r.points))); return { node: t, color: c.nodes[t].c, v: [t, p, m.filter((r) => r.finishPosition === 1).length, m.filter((r) => (r.finishPosition ?? 99) <= 3).length, mean(m.flatMap((r) => r.finishPosition ?? [])), m.filter((r) => r.status === "dnf").length, races.length ? p / new Set(m.map((r) => r.raceId)).size : null] }; }));
    const levels = rowsOf(c, "facilities");
    const halls = [...new Set(levels.map((r) => String(r.at("facility"))))];
    const radar: Block | null = kind === "driver" ? ratingRadar(c, chosen, season) : halls.length > 2 ? { is: "radar", title: "Facilities by level", axes: halls.map((h) => ({ label: h, max: Math.max(1, ...levels.map((r) => num(r.at("level")) ?? 0)) })), series: chosen.map((t) => ({ name: name(c, t), node: t, color: c.nodes[t].c, v: halls.map((h) => num(levels.find((r) => r.link("team") === t && r.at("facility") === h)?.at("level"))) })) } : null;
    const axis = roundAxis(c, races);
    return {
      title: chosen.map((n) => brief(c, n)).join(", "), sub: all ? sub : x.year, href: `/compare/${kind === "team" ? "teams" : "drivers"}`, nodes: chosen, refs: list.filter((r) => chosen.includes(r[key])).map((r) => r.ref), run: chosen.length === 2 ? runOf(c, kind, [chosen[0], chosen[1]], list, null, all ? undefined : season) : null,
      controls: [...controls, { id: "of", label: "Compare", value: kind === "team" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]] }, pickControl(c, "node", kind === "team" ? "Constructors" : "Drivers", raced(c, kind), chosen, 4)],
      views: [
        { id: "table", label: "Table", blocks: [chosen.length === 2 && rows.is === "table" ? { ...rows, against: true } : rows] },
        ...(races.length > 1 ? [{ id: "points", label: "Points", blocks: [{ is: "lines" as const, x: axis, y: { label: "Points", f: "points" as const }, series: chosen.map((n, i) => ({ ...thing(c, n, season), dash: dash[i], v: pts(n) })) }] }, { id: "places", label: "Places", blocks: [{ is: "lines" as const, x: axis, y: { label: kind === "team" ? "Best finish" : "Finish", f: "int" as const, places: true }, series: chosen.map((n, i) => ({ ...thing(c, n, season), dash: dash[i], v: best(n) })) }] }] : []),
        ...(radar ? [{ id: "radar", label: "Radar", blocks: [radar] }] : []),
      ],
    };
  },
};

/** Measures that give one number for each driver or constructor, for the two axes of a scatter. */
const AXES: Record<"driver" | "team", string[]> = {
  driver: ["points", "wins", "podiums", "poles", "average finish", "grid position", "overtakes", "retirements", "fastest laps", "salary", "ratings", "mentality", "marketability", "aggression", "age"],
  team: ["points", "wins", "podiums", "average finish", "retirements", "spending", "income", "balance", "facilities", "pit stops", "engines", "objectives"],
};
/** Measures that a save holds for its own date only. */
const TODAY = ["salary", "ratings", "mentality", "marketability", "aggression", "age", "balance", "facilities"];
type Measured = { label: string; f: Format; places: boolean; v: Map<number, number>; now: boolean };
/** One number for each thing of a kind, or null when the line asks for none. */
export function measure(c: Core, line: string, kind: "driver" | "team", year: string): Measured | null {
  return once(c, `measure ${line} ${kind} ${year}`, () => {
    const read = (q: string) => { const a = askAll(c, q); return a.kind === "rank" && a.rows.some((r) => r.n != null && r.node != null && c.nodes[r.node].k === kind) ? a : null; };
    const dated = year ? read(`${line} by ${kind} ${year}`) : null;
    const a = dated ?? read(`${line} by ${kind}`) ?? read(line);
    if (!a) return null;
    const m = MEASURES.find((q) => q.words.includes(line));
    return { label: line === "age" ? "Age" : (m?.label ?? line.replace(/^\w/, (w) => w.toUpperCase())), f: a.format ?? "num", places: !!m?.places, v: new Map(a.rows.flatMap((r) => (r.node != null && r.n != null && c.nodes[r.node].k === kind ? [[r.node, r.n] as const] : []))), now: !dated && !!year };
  });
}
const extraAxes = (c: Core, kind: "driver" | "team") => (kind === "driver" ? [...new Set(rowsOf(c, "ratings").map((r) => String(r.at("rating")).toLowerCase()))] : [...new Set(rowsOf(c, "facilities").map((r) => String(r.at("facility")).toLowerCase()))]);
const scatter: ScreenDef = {
  id: "scatter", words: ["scatter", "plot", "relation"], label: "Two measures", about: "Any measure against any other: every driver or constructor as one mark", group: "Anything", season: true, free: true,
  views: [["plot", "Chart"], ["table", "Table"]],
  has: (c) => results(c).length > 0,
  build(c, x) {
    // A measure over the career is the same question without a year.
    const span = reach(c, x, "all");
    const year = span.all ? "" : x.year;
    const teams = /\b(teams?|constructors?)\b/i.test(x.q) || x.opt("of") === "teams";
    const parts = x.q.replace(/\b(by|per)?\s*(teams?|constructors?|drivers?)\b/gi, " ").replace(/\b(19|20)\d\d\b/g, " ").split(/\s+(?:vs\.?|versus|against|and|with|to|over|by)\s+|\s*[,&]\s*/i).map((s) => s.trim().toLowerCase()).filter(Boolean);
    const said = [x.opt("x") ?? parts[0], x.opt("y") ?? parts[1]];
    // "salary points": two measures without a word between them.
    if (parts.length === 1 && !x.opt("x")) { const w = parts[0].split(/\s+/); for (let i = 1; i < w.length; i++) { const [a, b] = [w.slice(0, i).join(" "), w.slice(i).join(" ")]; if (measure(c, a, teams ? "team" : "driver", year) && measure(c, b, teams ? "team" : "driver", year)) { said[0] = a; said[1] = b; break; } } }
    const kind = teams || (!!said[0] && !measure(c, said[0], "driver", year) && !!measure(c, said[0], "team", year)) ? "team" : "driver";
    const options = [...AXES[kind], ...extraAxes(c, kind)].filter((m) => measure(c, m, kind, year));
    const ax = said[0] ?? (kind === "driver" && options.includes("grid position") ? "grid position" : options[1]);
    const ay = said[1] ?? (said[0] || !options.includes("average finish") || kind === "team" ? "points" : "average finish");
    const [mx, my] = [measure(c, ax, kind, year), measure(c, ay, kind, year)];
    const controls: Control[] = [...span.controls, { id: "of", label: "Marks", value: kind === "team" ? "teams" : "drivers", options: [["drivers", "Drivers"], ["teams", "Constructors"]] }, ...(["x", "y"] as const).map((k): Control => { const v = k === "x" ? ax : ay; return { id: k, label: k === "x" ? "Across" : "Up", value: v, options: [...(options.includes(v) ? [] : [v]), ...options].map((m): [string, string] => [m, m.replace(/^\w/, (w) => w.toUpperCase())]) }; })];
    if (!mx || !my) return { title: "Two measures", sub: `"${!mx ? ax : ay}" gives no number for a ${kind === "team" ? "constructor" : "driver"}`, controls, views: [] };
    const both = [...mx.v.keys()].filter((n) => my.v.has(n));
    const later = [mx, my].filter((m) => m.now).map((m) => m.label.toLowerCase());
    // Over the career: what is only known for today stands beside a sum of years, which has to be said.
    const today = year ? [] : [[ax, mx], [ay, my]].filter(([m]) => TODAY.includes(m as string)).map(([, m]) => (m as Measured).label.toLowerCase());
    return {
      title: `${mx.label} and ${my.label.toLowerCase()}`, sub: `${kind === "team" ? "Constructors" : "Drivers"}, ${year || "entire career"}`, controls, nodes: both,
      views: [
        { id: "plot", label: "Chart", blocks: [{ is: "scatter", x: { label: mx.label, f: mx.f, places: mx.places }, y: { label: my.label, f: my.f, places: my.places }, points: both.map((n) => ({ label: brief(c, n), node: n, color: colour(c, n, span.season), x: mx.v.get(n)!, y: my.v.get(n)! })), note: [later.length ? `The save holds ${later.join(" and ")} without a season: the value of the whole career or of its last date.` : "", today.length ? `${today.join(" and ").replace(/^\w/, (w) => w.toUpperCase())}: as of the date of the save, not over the career.` : "", "A pattern here does not say that one causes the other."].filter(Boolean).join(" ") }] },
        { id: "table", label: "Table", blocks: [table([C(kind === "team" ? "Constructor" : "Driver", "node"), C(mx.label, mx.f, { bar: true }), C(my.label, my.f, { bar: true })], both.map((n) => ({ node: n, color: colour(c, n, span.season), v: [n, mx.v.get(n)!, my.v.get(n)!] })).sort((a, b) => (b.v[2] as number) - (a.v[2] as number)))] },
      ],
    };
  },
};

/** Tables and charts of an answer. */
export function answerViews(c: Core, a: Answer): View[] {
  const f = a.format ?? "num";
  const counted = a.rows.filter((r) => r.n != null);
  const color = (n?: number) => (n != null ? colour(c, n) : null);
  const views: View[] = [];
  if (a.course && a.course.length > 2) views.push({ id: "course", label: "Course", blocks: [{ is: "lines", x: a.course.map((p) => ({ label: p.label, short: /^\d{4}/.exec(p.label)?.[0] ?? p.label.slice(0, 4), node: p.node })), y: { label: a.title, f }, series: [{ name: a.title, color: a.focus != null ? color(a.focus) : null, v: a.course.map((p) => p.n) }] }] });
  if (counted.length > 1) views.push({ id: "bars", label: "Bars", blocks: [{ is: "bars", f, signed: counted.some((r) => r.n! < 0), items: counted.map((r) => ({ label: r.node != null ? brief(c, r.node) : r.label, node: r.node, color: color(r.node), v: [r.n!], text: r.sub })) }] });
  if (a.sides) views.push({ id: "table", label: "Table", blocks: [table([C("Measure", "text"), C(a.sides[0], "text"), C(a.sides[1], "text")], a.rows.map((r) => ({ v: [r.label, ...r.value.split(" : ")] })))] });
  else if (a.rows.length) views.push({ id: "table", label: "Table", blocks: [table([C("", "node"), ...(a.rows.some((r) => r.sub) ? [C("Detail", "text")] : []), counted.length ? C("Value", f, { bar: true }) : C("Value", "text")].map((k, i) => (i || a.rows.every((r) => r.node != null && c.nodes[r.node].n === r.label) ? k : C("", "text"))), a.rows.map((r) => ({ node: r.node, color: color(r.node), ref: r.ref, v: [r.node != null && a.rows.every((q) => q.node != null && c.nodes[q.node].n === q.label) ? r.node : r.label, ...(a.rows.some((q) => q.sub) ? [r.sub ?? null] : []), counted.length ? (r.n ?? null) : r.value] })))] });
  return views;
}
const answer: ScreenDef = {
  id: "answer", words: ["chart", "graph", "answer", "bars"], label: "Any question", about: "The answer to a question as a chart and as a table", group: "Anything", free: true,
  views: [["course", "Course"], ["bars", "Bars"], ["table", "Table"]],
  has: (c) => c.total > 0,
  build(c, x) {
    const q = x.q || "wins by driver";
    const a = askAll(c, q);
    if (a.kind === "miss") return { title: a.title, sub: a.read, views: [], hints: a.hints };
    // Records have no value to draw: they are shown with every field.
    const top = a.kind === "records" && !a.rows.some((r) => r.n != null) ? [...Map.groupBy(a.refs, (r) => r[0])].sort((p, z) => z[1].length - p[1].length)[0] : undefined;
    const views = top ? [{ id: "table", label: "Table", blocks: [recordTable(c, top[0], top[1].map((r) => r[1]))] }] : answerViews(c, a);
    return { title: a.title, sub: a.read, views: views.length ? views : [{ id: "table", label: "Table", blocks: [{ is: "figures", items: [{ label: a.title, value: a.value ?? "—" }] }] }], nodes: a.nodes.slice(0, 60), refs: a.refs };
  },
};

/** The records a line stands for: a thing, a finding, a kind of record, or whatever a question rests on. */
export function recordsOf(c: Core, q: string): { title: string; refs: readonly RecordRef[] } | null {
  const thing = /^node:(.+)$/.exec(q);
  if (thing) { const i = findNode(c, thing[1]); return i < 0 ? null : { title: c.nodes[i].n, refs: recordsUnder(c, i) }; }
  const hit = /^find:(.+)$/.exec(q);
  if (hit) { const s = signals(c).find((k) => k.id === hit[1]); return s ? { title: s.title, refs: s.refs } : null; }
  const note = /^note:(\w+:[^/]+)\/(.+)$/.exec(q);
  if (note) { const i = findNode(c, note[1]); const n = i < 0 ? undefined : about(c, i).find((k) => k.id === note[2]); return n ? { title: `${c.nodes[i].n}: ${n.title.toLowerCase()}`, refs: n.refs } : null; }
  if (/^pick:\d+$/.test(q)) { const p = pickOf(c, q); return p ? { title: `Selection: ${pickTitle(p)}`, refs: p.refs } : null; }
  const si = c.sets.findIndex((s) => s.id === q.trim().toLowerCase());
  if (si >= 0) return { title: c.sets[si].label, refs: c.sets[si].rows.map((_, i) => [si, i] as const) };
  const a = ask(c, q, true);
  return a.kind === "miss" || !a.refs.length ? null : { title: a.title, refs: a.kind === "node" && a.focus != null ? recordsUnder(c, a.focus) : a.refs };
}
/** Records of one kind as they are stored, with every field. */
export function recordTable(c: Core, si: number, rows: number[]): Block {
  const s = c.sets[si];
  const used = s.links.flatMap((k, i) => (rows.some((r) => (s.rows[r][i] as number) >= 0) ? [{ k, i }] : []));
  const cols: Column[] = [...used.map(({ k }) => C(KIND_LABEL[k][0], "node")), ...s.fields.map((f) => C(f.label, f.f))];
  return table(cols, rows.map((r) => { const row = s.rows[r]; const first = used.find(({ i }) => (row[i] as number) >= 0); const team = s.links.indexOf("team"); const t = team >= 0 ? (row[team] as number) : -1; return { ref: [si, r] as const, node: first ? (row[first.i] as number) : undefined, color: t >= 0 ? c.nodes[t].c : null, v: [...used.map(({ i }) => row[i] as Cell), ...s.fields.map((_, i) => row[s.links.length + i])] }; }));
}
const records: ScreenDef = {
  id: "records", words: ["records", "table", "raw"], label: "Any records", about: "Stored records with every field: of a thing, of a question, or all of one kind", group: "Anything", free: true, size: "wide",
  views: [["table", "Table"]],
  has: (c) => c.total > 0,
  build(c, x) {
    const got = recordsOf(c, x.q || "results");
    const sets = c.sets.map((s): [string, string] => [s.id, `${s.label} (${s.rows.length.toLocaleString("en-GB")})`]);
    if (!got) return { title: "Records", sub: `Nothing is stored for "${x.q}"`, views: [], controls: [{ id: "q", label: "Kind", value: "", options: [["", "Choose"], ...sets] }] };
    const groups = [...Map.groupBy(got.refs, (r) => r[0])].sort((a, b) => b[1].length - a[1].length);
    const si = groups.find(([i]) => c.sets[i].id === x.opt("set"))?.[0] ?? groups[0]?.[0];
    if (si == null) return { title: got.title, sub: "No record names it", views: [] };
    const whole = c.sets.some((s) => s.id === (x.q || "results").toLowerCase());
    return {
      title: got.title, sub: `${c.sets[si].label}, as stored`, refs: got.refs.slice(0, 6000),
      controls: whole ? [{ id: "q", label: "Kind", value: (x.q || "results").toLowerCase(), options: sets }] : groups.length > 1 ? [{ id: "set", label: "Kind", value: c.sets[si].id, options: groups.map(([i, l]): [string, string] => [c.sets[i].id, `${c.sets[i].label} (${l.length.toLocaleString("en-GB")})`]) }] : [],
      views: [{ id: "table", label: "Table", blocks: [recordTable(c, si, groups.find(([i]) => i === si)![1].map((r) => r[1]))] }],
    };
  },
};

const before: ScreenDef = {
  id: "before", words: ["before the career", "history", "past seasons"], label: "Before the career", about: "Final tables and races of the seasons before the first of the career", group: "Championship", season: true,
  views: [["drivers", "Drivers"], ["teams", "Constructors"], ["races", "Races"], ["years", "All seasons"]],
  has: (c) => ofKind(c, "past").length > 0,
  build(c, x) {
    const past = ofKind(c, "past").sort((a, b) => Number(c.nodes[a].id) - Number(c.nodes[b].id));
    const y = past.find((p) => String(c.nodes[p].id) === (x.opt("past") ?? x.year)) ?? past.at(-1)!;
    const rows = rowsOf(c, "finals");
    const who = (r: (typeof rows)[number]) => Math.max(r.link("driver"), r.link("former"));
    const of = (kind: string, p = y) => rows.filter((r) => r.link("past") === p && r.at("table") === kind).sort((a, b) => (num(a.at("position")) ?? 99) - (num(b.at("position")) ?? 99));
    const [d, t] = [of("Drivers"), of("Constructors")];
    const res = rowsOf(c, "pastresults").filter((r) => r.link("past") === y);
    const races = [...Map.groupBy(res, (r) => `${r.at("held") ?? ""} ${r.at("race")}`)].sort((a, b) => a[0].localeCompare(b[0]));
    const people = [...new Set(rows.filter((r) => r.at("table") === "Drivers").map(who))].filter((n) => n >= 0).map((n) => ({ n, l: rows.filter((r) => r.at("table") === "Drivers" && who(r) === n) })).sort((a, b) => Math.min(...a.l.map((r) => num(r.at("position")) ?? 99)) - Math.min(...b.l.map((r) => num(r.at("position")) ?? 99)) || b.l.length - a.l.length);
    return {
      title: `${c.nodes[y].id}, before the career`, sub: "As the game stores it. It counts into ages, firsts and lifetime totals only", href: `/before?year=${c.nodes[y].id}`, nodes: [y], refs: c.touching[y],
      controls: [{ id: "past", label: "Season", value: String(c.nodes[y].id), options: past.map((p): [string, string] => [String(c.nodes[p].id), String(c.nodes[p].id)]).reverse() }],
      views: [
        ...(d.length ? [{ id: "drivers", label: "Drivers", blocks: [table([C(""), C("Driver", "node"), C("Constructor", "node"), C("Points", "points", { bar: true })], d.map((r) => ({ node: who(r), color: c.nodes[r.link("team")]?.c, ref: r.ref, v: [r.at("position"), who(r), r.link("team"), r.at("points")] })))] }] : []),
        ...(t.length ? [{ id: "teams", label: "Constructors", blocks: [table([C(""), C("Constructor", "node"), C("Engine", "text"), C("Points", "points", { bar: true })], t.map((r) => ({ node: r.link("team"), color: c.nodes[r.link("team")]?.c, ref: r.ref, v: [r.at("position"), r.link("team"), earlier(c).get(r.link("team"))?.seasons.find((s) => s.real && String(s.season) === String(c.nodes[y].id))?.engine ?? r.at("engine"), r.at("points")] })))] }] : []),
        ...(races.length ? [{ id: "races", label: "Races", blocks: [table([C("Race", "text"), C("Date", "date"), C("Circuit", "node"), C("Winner", "node"), C("Constructor", "node"), C("From")], races.map(([, l]) => { const w = l.find((r) => r.at("position") === 1); return { node: w ? who(w) : undefined, color: w ? c.nodes[w.link("team")]?.c : null, ref: w?.ref, v: [l[0].at("race"), l[0].at("held"), l[0].link("circuit"), w ? who(w) : -1, w?.link("team") ?? -1, w?.at("grid") ?? null] }; }))] }] : []),
        ...(past.length > 1 && people.length ? [{ id: "years", label: "All seasons", blocks: [{ is: "matrix" as const, corner: "Driver", cols: past.map((p) => ({ label: String(c.nodes[p].id), short: String(c.nodes[p].id), node: p })), rows: people.map((p) => ({ label: name(c, p.n), node: p.n })), cells: people.map((p) => past.map((k): MatrixCell | null => { const r = p.l.find((q) => q.link("past") === k); const v = num(r?.at("position")); return v == null ? null : { t: String(v), tone: (v === 1 ? "p1" : v === 2 ? "p2" : v === 3 ? "p3" : "none") as Tone, tip: `${name(c, p.n)}, ${c.nodes[k].id}: P${v}, ${fmtCell(r!.at("points"), "points")} points`, node: k }; })), note: "Final place in the drivers' championship." }] }] : []),
      ],
    };
  },
};

export const FREE: ScreenDef[] = [scatter, answer, records];
export const MAIN = { career, compare, before };
