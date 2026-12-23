import { constructorStandings, driverStandings, type StandingRow } from "@/lib/analytics/standings";
import type { ResultFact } from "@/lib/analytics/types";
import { col, ofKind, recordDay, type Core, type RecordRef } from "./model";
import type { Cell } from "./types";

/** A race result of the Core in the form the analytics use; ids are nodes. The rules of the standings stay in one place. */
export type CoreResult = ResultFact & { ref: RecordRef; day: number; overtakes: number | null };

const kept = new WeakMap<Core, CoreResult[]>();
/** Every result of the career by date, sprints included. */
export function results(c: Core): CoreResult[] {
  const have = kept.get(c);
  if (have) return have;
  const si = c.sets.findIndex((s) => s.id === "results");
  const out: CoreResult[] = [];
  if (si >= 0) {
    const s = c.sets[si];
    const at = Object.fromEntries(s.fields.map((f) => [f.k, col(s, f.k)]));
    const num = (v: Cell | undefined) => (typeof v === "number" ? v : null);
    const rounds = new Map<number, number>();
    for (const season of ofKind(c, "season")) c.below[season].filter((n) => c.nodes[n].k === "race").sort((a, b) => (c.nodes[a].t ?? "").localeCompare(c.nodes[b].t ?? "")).forEach((n, i) => rounds.set(n, i + 1));
    s.rows.forEach((r, i) => {
      const race = r[2] as number;
      if (race < 0 || (r[0] as number) < 0) return;
      out.push({
        ref: [si, i], day: recordDay(c, s, r) ?? 0, raceId: race, seasonId: c.nodes[race].up?.find((u) => c.nodes[u].k === "season") ?? -1, round: rounds.get(race) ?? 0,
        session: r[at.session] === "sprint" ? "sprint" : "race", driverId: r[0] as number, teamId: r[1] as number,
        gridPosition: num(r[at.grid]), finishPosition: num(r[at.position]), status: r[at.status] as ResultFact["status"], points: num(r[at.points]) ?? 0,
        fastestLap: r[at.fastest] === true, totalTimeMs: num(r[at.time]), lapsCompleted: num(r[at.laps]), overtakes: num(r[at.overtakes]),
      });
    });
    out.sort((a, b) => a.day - b.day || a.ref[1] - b.ref[1]);
  }
  kept.set(c, out);
  return out;
}

/** The first of a sorted list with all that share its value: a best that several hold is never given to one of them alone. */
export function first<T>(sorted: T[], v: (x: T) => number): { top: T | undefined; same: T[]; more: string } {
  const top = sorted[0];
  const same = top === undefined ? [] : sorted.filter((x) => Math.abs(v(x) - v(top)) < 1e-9);
  return { top, same, more: same.length > 1 ? `; ${same.length - 1} more ${same.length === 2 ? "is" : "are"} level` : "" };
}

export const seasonOf = (c: Core, race: number) => c.nodes[race].up?.find((u) => c.nodes[u].k === "season") ?? -1;
export const circuitOf = (c: Core, race: number) => c.nodes[race].up?.find((u) => c.nodes[u].k === "circuit") ?? -1;

/** Championship of one season up to a day, by the rules of the pages: points, then countback. */
export function standings(c: Core, season: number, of: "driver" | "team" = "driver", until = Infinity): StandingRow[] {
  const list = results(c).filter((r) => r.seasonId === season && r.day <= until);
  return of === "driver" ? driverStandings(list) : constructorStandings(list);
}

/** What the championship looked like on a day: the season that ran, its last race and both tables. */
export function championshipOn(c: Core, day: number) {
  const past = results(c).filter((r) => r.day <= day);
  const last = past.at(-1);
  if (!last) return null;
  const race = last.raceId;
  const main = past.filter((r) => r.raceId === race && r.session === "race");
  return {
    season: last.seasonId, race, round: last.round,
    winner: main.find((r) => r.finishPosition === 1)?.driverId ?? null,
    drivers: standings(c, last.seasonId, "driver", day),
    teams: standings(c, last.seasonId, "team", day),
  };
}

/** A season is decided for a list of its races only when every one of them has a result. */
export function finished(c: Core, season: number) {
  const races = c.below[season].filter((n) => c.nodes[n].k === "race");
  const run = new Set(results(c).filter((r) => r.seasonId === season && r.session === "race").map((r) => r.raceId));
  return races.length > 0 && races.every((r) => run.has(r));
}
