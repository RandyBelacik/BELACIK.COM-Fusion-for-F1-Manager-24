import { fmtDate, fmtPoints } from "@/lib/format";
import { circuitOf, finished, once, results, rounds, seasonOf, standings } from "./facts";
import { fmtCell, recordsUnder, type Core, type RecordRef } from "./model";
import { KIND_LABEL, type Cell, type RecordSet } from "./types";

/**
 * What stands beside a point in the picture. The closer the camera, the more of it is written: a name, a line, a card.
 * Every figure is counted from the results of the career; without results the line says how many records there are.
 */
type Tally = { races: number; wins: number; podiums: number; poles: number };
const tallies = (c: Core) => once(c, "tallies", () => {
  const [driver, team] = [new Map<number, Tally>(), new Map<number, Tally>()];
  for (const r of results(c)) {
    if (r.session !== "race") continue;
    for (const [of, id] of [[driver, r.driverId], [team, r.teamId]] as const) {
      const t = of.get(id) ?? of.set(id, { races: 0, wins: 0, podiums: 0, poles: 0 }).get(id)!;
      if (r.status !== "dns") t.races++;
      if (r.finishPosition === 1) t.wins++;
      if (r.finishPosition != null && r.finishPosition <= 3) t.podiums++;
      if (r.gridPosition === 1) t.poles++;
    }
  }
  // Two cars of one constructor in a race are one race.
  const seen = new Map<number, Set<number>>();
  for (const r of results(c)) if (r.session === "race" && r.status !== "dns") (seen.get(r.teamId) ?? seen.set(r.teamId, new Set()).get(r.teamId)!).add(r.raceId);
  for (const [id, races] of seen) team.get(id)!.races = races.size;
  return { driver, team };
});
/** The newest season with results. */
const newest = (c: Core) => once(c, "newest", () => results(c).at(-1)?.seasonId ?? -1);
const table = (c: Core, season: number, of: "driver" | "team") => once(c, `caption ${of} ${season}`, () => standings(c, season, of));
const latestTeam = (c: Core) => once(c, "latest team", () => new Map(results(c).map((r) => [r.driverId, r.teamId])));
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

export type Line = [label: string, value: string];

/** Up to six facts about a thing, those that tell it apart first. */
export function factsOf(c: Core, i: number): Line[] {
  const n = c.nodes[i];
  const out: Line[] = [];
  if (n.k === "driver" || n.k === "team") {
    const s = newest(c);
    const row = s < 0 ? undefined : table(c, s, n.k).find((x) => x.key === i);
    const t = tallies(c)[n.k].get(i);
    const team = n.k === "driver" ? latestTeam(c).get(i) : undefined;
    if (team != null) out.push(["Last raced for", c.nodes[team].n]);
    if (row) out.push([c.nodes[s].n.replace(/ season$/, ""), `P${row.position}, ${fmtPoints(row.points)} pts`]);
    if (t) out.push(["Races", String(t.races)], ["Wins", String(t.wins)], ["Podiums", String(t.podiums)], ["Started first", String(t.poles)]);
  } else if (n.k === "race") {
    const run = results(c).filter((r) => r.raceId === i && r.session === "race");
    if (n.t) out.push(["Date", fmtDate(n.t.slice(0, 10))]);
    if (rounds(c).get(i)) out.push(["Round", String(rounds(c).get(i))]);
    const by = (p: number) => run.find((r) => r.finishPosition === p);
    if (by(1)) out.push(["Winner", c.nodes[by(1)!.driverId].n]);
    if (by(2)) out.push(["Second", c.nodes[by(2)!.driverId].n]);
    if (run.length) out.push(["Retired", String(run.filter((r) => r.status === "dnf").length)]);
    else out.push(["Result", "none yet"]);
  } else if (n.k === "season") {
    const races = c.below[i].filter((x) => c.nodes[x].k === "race");
    const run = new Set(results(c).filter((r) => r.seasonId === i && r.session === "race").map((r) => r.raceId)).size;
    if (races.length) out.push(["Races", run === races.length ? String(run) : `${run} of ${races.length}`]);
    const [d, t] = run ? [table(c, i, "driver")[0], table(c, i, "team")[0]] : [];
    if (d) out.push([finished(c, i) ? "Champion" : "Leads", c.nodes[d.key].n]);
    if (t) out.push(["Constructors", c.nodes[t.key].n]);
  } else if (n.k === "circuit") {
    const run = results(c).filter((r) => r.session === "race" && circuitOf(c, r.raceId) === i);
    const won = Map.groupBy(run.filter((r) => r.finishPosition === 1), (r) => r.driverId);
    out.push(["Races held", String(new Set(run.map((r) => r.raceId)).size)]);
    const top = [...won].sort((a, b) => b[1].length - a[1].length);
    if (top.length && top.filter((x) => x[1].length === top[0][1].length).length === 1) out.push(["Most wins", `${c.nodes[top[0][0]].n}, ${top[0][1].length}`]);
  } else for (const [label, v, f] of n.facts ?? []) if (v != null && v !== "" && out.length < 4) out.push([label, fmtCell(v, f)]);
  const own = recordsUnder(c, i).length;
  if (own) out.push(["Records", own.toLocaleString("en-GB")]);
  return out.slice(0, 6);
}

/** The one season a list of records belongs to, or -1 when it spans several or none. */
export function seasonAt(c: Core, refs: readonly RecordRef[]): number {
  let one = -1;
  for (const [si, ri] of refs) {
    const s = c.sets[si];
    const race = s.links.indexOf("race");
    const direct = s.links.indexOf("season");
    const n = direct >= 0 ? (s.rows[ri][direct] as number) : race >= 0 && (s.rows[ri][race] as number) >= 0 ? seasonOf(c, s.rows[ri][race] as number) : -1;
    if (n < 0 || (one >= 0 && n !== one)) return -1;
    one = n;
  }
  return one;
}

/** What was true of a driver or constructor in one season: for whom, in which place, with how many points. */
export function seasonLine(c: Core, i: number, season: number): string {
  const n = c.nodes[i];
  if (n.k !== "driver" && n.k !== "team") return "";
  const year = c.nodes[season].n.replace(/ season$/, "");
  const row = table(c, season, n.k).find((x) => x.key === i);
  if (!row) return `no race in ${year}`;
  const team = n.k === "driver" ? results(c).findLast((r) => r.seasonId === season && r.driverId === i)?.teamId : undefined;
  return [team != null && c.nodes[team].n, `P${row.position} in ${year}`, `${fmtPoints(row.points)} pts`].filter(Boolean).join(" · ");
}

/**
 * One line about a thing. `season`: the season in view, whose places and points then count; -1 when no season is meant,
 * so that no place of another year stands beside a name. Left out: the newest.
 */
export function captionOf(c: Core, i: number, season?: number): string {
  const n = c.nodes[i];
  if (season != null && (n.k === "driver" || n.k === "team")) return season < 0 ? "" : seasonLine(c, i, season);
  const f = new Map(factsOf(c, i));
  const s = newest(c);
  const year = s < 0 ? "" : c.nodes[s].n.replace(/ season$/, "");
  const now = f.get(year);
  const parts = n.k === "driver" ? [f.get("Last raced for"), now && `${now.split(",")[0]} in ${year}`]
    : n.k === "team" ? [now && `${now.split(",")[0]} in ${year}`, f.has("Wins") && count(Number(f.get("Wins")), "win")]
    : n.k === "race" ? [f.get("Date"), f.has("Winner") ? `won by ${f.get("Winner")}` : "no result yet"]
    : n.k === "season" ? [f.has("Races") && (/ of /.test(f.get("Races")!) ? `${f.get("Races")} races` : count(Number(f.get("Races")), "race")), f.has("Champion") ? `${f.get("Champion")} champion` : f.has("Leads") && `${f.get("Leads")} leads`]
    : n.k === "circuit" ? [count(Number(f.get("Races held")), "race held", "races held")] : [];
  const said = parts.filter(Boolean).join(" · ");
  return said || `${KIND_LABEL[n.k][0].toLowerCase()} · ${count(recordsUnder(c, i).length, "record")}`;
}

/** The fields of a record as lines, without empty ones. */
export function recordLines(s: RecordSet, row: Cell[], most = 6): Line[] {
  return s.fields.flatMap((f, i): Line[] => { const v = row[s.links.length + i]; return v == null || v === "" || v === false ? [] : [[f.label, fmtCell(v, f.f)]]; }).slice(0, most);
}

/** What a record says in the fewest characters, for the picture from nearby: "P3", "+2.2 s", "$1.2M". */
export function shortOf(s: RecordSet, row: Cell[]): string {
  const lines = recordLines(s, row, 12).filter(([l]) => !/^(Date|Session|Season)$/.test(l));
  const place = s.fields.findIndex((f) => f.k === "position");
  const at = place < 0 ? null : row[s.links.length + place];
  if (typeof at === "number") return `P${at}`;
  const figure = s.fields.findIndex((f, i) => ["money", "lap", "time", "sec", "points", "num", "share"].includes(f.f) && typeof row[s.links.length + i] === "number");
  if (figure >= 0) return fmtCell(row[s.links.length + figure], s.fields[figure].f);
  return (lines[0]?.[1] ?? s.label).slice(0, 18);
}
