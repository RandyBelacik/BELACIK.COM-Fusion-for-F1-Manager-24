import { ofKind, recordDay, col, type Core, type RecordRef } from "../model";
import { once, results, seasonOf, type CoreResult } from "../facts";
import type { Cell, Format, NodeKind } from "../types";
import type { Block, Column, Control, Ctx, Row, Tone } from "./types";

/** Helpers the screens share. */
export const name = (c: Core, i: number) => (i >= 0 ? c.nodes[i].n : "—");
export const yearOf = (c: Core, season: number) => c.nodes[season]?.a?.[0] ?? "";
/** Family name of a person, name of anything else: for the end of a line or a narrow column. */
export const brief = (c: Core, i: number) => (c.nodes[i].k === "driver" || c.nodes[i].k === "staff" ? (c.nodes[i].a?.[0] ?? c.nodes[i].n) : c.nodes[i].n);
/** Name of a race without its year. */
export const raceName = (c: Core, i: number) => c.nodes[i].a?.[0] ?? c.nodes[i].n;
/** Where the first three letters would be the same for two races, or say nothing. */
const CODES: Record<string, string> = { australian: "AUS", austrian: "AUT", "united states": "USA", "las vegas": "LVG", "são paulo": "SAO", "mexico city": "MEX", british: "GBR", dutch: "NED", spanish: "ESP", chinese: "CHN", japanese: "JPN", singapore: "SGP", "south african": "RSA", malaysian: "MAS" };
/** Three letters of a race for a narrow column. */
export const code = (c: Core, i: number) => {
  const n = raceName(c, i).replace(/grand prix/i, "").trim();
  return CODES[n.toLowerCase()] ?? n.slice(0, 3).toUpperCase();
};
export const seasonOfRace = (c: Core, race: number) => c.nodes[race]?.up?.find((u) => c.nodes[u].k === "season") ?? -1;
/** Rounds across the top of a chart or a table. Over several seasons each begins with its year. */
export const roundAxis = (c: Core, races: number[]) => {
  const of = races.map((r) => seasonOfRace(c, r));
  const many = new Set(of).size > 1;
  let round = 0;
  return races.map((r, i) => {
    const first = !i || of[i] !== of[i - 1];
    round = first ? 1 : round + 1;
    return { label: c.nodes[r].n, short: `${round}`, node: r, code: code(c, r), ...(many && first ? { stop: yearOf(c, of[i]) } : {}) };
  });
};

/** Seasons with at least one result, oldest first. */
export const seasonsRun = (c: Core) => once(c, "seasonsRun", () => [...new Set(results(c).map((r) => r.seasonId))].filter((s) => s >= 0).sort((a, b) => yearOf(c, a).localeCompare(yearOf(c, b))));
export const seasonsAll = (c: Core) => once(c, "seasonsAll", () => ofKind(c, "season").sort((a, b) => yearOf(c, a).localeCompare(yearOf(c, b))));
/** The one choice of how much a window counts: the entire career first, then its seasons, the newest at the top. */
export const seasonControl = (c: Core, season: number, list = seasonsRun(c), all = false): Control[] =>
  list.length > 1 ? [{ id: "span", label: "Season", value: all ? "all" : yearOf(c, season), options: [["all", "Entire career"], ...list.map((s): [string, string] => [yearOf(c, s), yearOf(c, s)]).reverse()] }] : [];
/** Words that choose how much a window counts. The first is the one a line is written with. */
export const SPANS: Record<string, [string, string]> = { "entire career": ["span", "all"], "all seasons": ["span", "all"], "every season": ["span", "all"], "whole career": ["span", "all"], career: ["span", "all"], "one season": ["span", "season"] };
/**
 * How much a window counts: one season, or every season of the career. `known`: the seasons that hold something for it; with
 * one of them there is nothing to choose. A year in the line means that year, also where the career is the usual choice.
 */
export function reach(c: Core, x: Ctx, usual: "season" | "all", known = seasonsRun(c), only?: (r: CoreResult) => boolean) {
  const many = known.length > 1;
  const span = x.opt("span") === "all" || x.opt("span") === "season" ? x.opt("span")! : x.dated ? "season" : usual;
  const all = many && span === "all";
  const holds = (season: number) => (all ? known.includes(season) : season === x.season);
  const list = until(results(c), x.until).filter((r) => holds(r.seasonId) && (!only || only(r)));
  const controls = seasonControl(c, x.season, known, all);
  const races = [...new Set(list.filter((r) => r.session === "race").map((r) => r.raceId))];
  return {
    all, holds, list, races, controls, /** Seasons it counts, oldest first. */ seasons: all ? known : [x.season], /** Season for the colours and the constructor of a driver; none over a career. */ season: all ? -1 : x.season,
    title: all ? "" : ` ${yearOf(c, x.season)}`, sub: `${all ? "Every season, " : ""}${races.length} ${races.length === 1 ? "race" : "races"}`,
    /** For the address of the page that shows the same. */ query: `season=${all ? `all${c.career.id}` : (c.nodes[x.season]?.id ?? "")}`,
  };
}
export const racesOf = (c: Core, season: number) => c.below[season]?.filter((n) => c.nodes[n].k === "race").sort((a, b) => (c.nodes[a].t ?? "").localeCompare(c.nodes[b].t ?? "")) ?? [];
export const factOf = (c: Core, i: number, label: string): Cell => c.nodes[i]?.facts?.find(([l]) => l === label)?.[1] ?? null;

export type SetRow = { ref: RecordRef; at: (k: string) => Cell; link: (k: NodeKind) => number; day: number | null };
/** Rows of a kind of record with their fields by name. */
export function rowsOf(c: Core, id: string): SetRow[] {
  return once(c, `rows ${id}`, () => {
    const si = c.sets.findIndex((s) => s.id === id);
    if (si < 0) return [];
    const s = c.sets[si];
    const cols = new Map(s.fields.map((f) => [f.k, col(s, f.k)]));
    return s.rows.map((r, i): SetRow => ({ ref: [si, i], at: (k) => (cols.has(k) ? r[cols.get(k)!] : null), link: (k) => (s.links.includes(k) ? (r[s.links.indexOf(k)] as number) : -1), day: recordDay(c, s, r) }));
  });
}
export const num = (v: Cell | undefined): number | null => (typeof v === "number" ? v : null);
export const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
export const tidy = (v: number) => Math.round(v * 10) / 10;

/** Constructor of a driver: of the last result in the season, else of the last result, else of the contract. */
export function teamOf(c: Core, driver: number, season = -1): number {
  const by = once(c, "teamOf", () => {
    const m = new Map<string, number>();
    const seats = rowsOf(c, "contracts").filter((r) => r.link("driver") >= 0).sort((a, b) => Number(/race seat/i.test(String(a.at("seat")))) - Number(/race seat/i.test(String(b.at("seat")))));
    for (const r of seats) m.set(`${r.link("driver")}`, r.link("team"));
    for (const r of results(c)) {
      m.set(`${r.driverId}`, r.teamId);
      m.set(`${r.driverId} ${r.seasonId}`, r.teamId);
    }
    return m;
  });
  return by.get(`${driver} ${season}`) ?? by.get(`${driver}`) ?? -1;
}
export const colour = (c: Core, i: number, season = -1): string | null => {
  const t = c.nodes[i]?.k === "team" ? i : c.nodes[i]?.k === "driver" ? teamOf(c, i, season) : c.nodes[i]?.k === "design" ? (c.nodes[i].up?.[0] ?? -1) : -1;
  return t >= 0 ? (c.nodes[t].c ?? null) : null;
};
/** The second driver of a constructor in a chart gets a broken line. */
export function dashes(c: Core, nodes: number[], season = -1): boolean[] {
  const seen = new Set<number>();
  return nodes.map((n) => {
    if (c.nodes[n].k !== "driver") return false;
    const t = teamOf(c, n, season);
    const again = seen.has(t);
    seen.add(t);
    return again;
  });
}
export const thing = (c: Core, i: number, season = -1) => ({ name: brief(c, i), node: i, color: colour(c, i, season) });

export const heat = (v: number, lo: number, hi: number): Tone => (hi > lo ? ((1 + Math.min(4, Math.floor(((v - lo) / (hi - lo)) * 5))) as Tone) : "none");
export const table = (cols: Column[], rows: Row[], note?: string, title?: string): Block => ({ is: "table", cols, rows, ...(note ? { note } : {}), ...(title ? { title } : {}) });
export const C = (label: string, f: Format | "node" = "int", more: Partial<Column> = {}): Column => ({ label, f, ...more });
export const STATUS: Record<string, string> = { dnf: "Ret", dsq: "DSQ", dns: "DNS" };
export const placeText = (r: Pick<CoreResult, "finishPosition" | "status">) => (r.finishPosition != null ? String(r.finishPosition) : (STATUS[r.status] ?? "—"));
export const until = <T extends { day: number }>(l: T[], day: number) => (day === Infinity ? l : l.filter((x) => x.day <= day));
export const keyOf = (c: Core, i: number) => `${c.nodes[i].k}:${c.nodes[i].id}`;
/** Things of a kind to choose from, those with results first. */
export const pickControl = (c: Core, id: string, label: string, list: number[], value: number[], many?: number): Control => ({ id, label, value: value.map((v) => keyOf(c, v)).join(","), options: list.map((n): [string, string] => [keyOf(c, n), c.nodes[n].n]), ...(many ? { many } : {}) });
export const raced = (c: Core, kind: "driver" | "team") => once(c, `raced ${kind}`, () => {
  const n = new Map<number, number>();
  for (const r of results(c)) { const k = kind === "driver" ? r.driverId : r.teamId; n.set(k, Math.max(n.get(k) ?? 0, r.day)); }
  const last = Math.max(0, ...n.values());
  return [...n].sort((a, b) => Number(b[1] === last) - Number(a[1] === last) || c.nodes[a[0]].n.localeCompare(c.nodes[b[0]].n)).map(([k]) => k);
});
export { seasonOf };
