import { constructorStandings, driverStandings, type StandingRow } from "@/lib/analytics/standings";
import { orderFromStages } from "@/lib/analytics/qualifying";
import type { QualifyingFact, ResultFact, StageFact } from "@/lib/analytics/types";
import { col, ofKind, recordDay, type Core, type RecordRef } from "./model";
import type { Cell } from "./types";

/** A race result of the Core in the form the analytics use; ids are nodes. The rules of the standings stay in one place. */
export type CoreResult = ResultFact & { ref: RecordRef; day: number; overtakes: number | null };

const kept = new WeakMap<Core, Map<string, unknown>>();
/** Works something out once per career. */
export function once<T>(c: Core, key: string, make: () => T): T {
  const mine = kept.get(c) ?? kept.set(c, new Map()).get(c)!;
  if (!mine.has(key)) mine.set(key, make());
  return mine.get(key) as T;
}
/** Round of every race: its place in the season by date. */
export const rounds = (c: Core) => once(c, "rounds", () => {
  const out = new Map<number, number>();
  for (const season of ofKind(c, "season")) c.below[season].filter((n) => c.nodes[n].k === "race").sort((a, b) => (c.nodes[a].t ?? "").localeCompare(c.nodes[b].t ?? "")).forEach((n, i) => out.set(n, i + 1));
  return out;
});
/** Every finished race of the career in the order of the seasons and rounds: the races the heart beats for (`lib/heart.ts`), in the same order as in the seal. */
export const ran = (c: Core) => once(c, "ran", () => {
  const won = new Map(results(c).filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => [r.raceId, r]));
  return [...won.values()].sort((a, b) => a.day - b.day || a.round - b.round);
});
/** Every result of the career by date, sprints included. */
export const results = (c: Core) => once(c, "results", () => readResults(c));
function readResults(c: Core): CoreResult[] {
  const si = c.sets.findIndex((s) => s.id === "results");
  const out: CoreResult[] = [];
  if (si >= 0) {
    const s = c.sets[si];
    const at = Object.fromEntries(s.fields.map((f) => [f.k, col(s, f.k)]));
    const num = (v: Cell | undefined) => (typeof v === "number" ? v : null);
    s.rows.forEach((r, i) => {
      const race = r[2] as number;
      if (race < 0 || (r[0] as number) < 0) return;
      out.push({
        ref: [si, i], day: recordDay(c, s, r) ?? 0, raceId: race, seasonId: c.nodes[race].up?.find((u) => c.nodes[u].k === "season") ?? -1, round: rounds(c).get(race) ?? 0,
        session: r[at.session] === "sprint" ? "sprint" : "race", driverId: r[0] as number, teamId: r[1] as number,
        gridPosition: num(r[at.grid]), finishPosition: num(r[at.position]), status: r[at.status] as ResultFact["status"], points: num(r[at.points]) ?? 0,
        fastestLap: r[at.fastest] === true, totalTimeMs: num(r[at.time]), lapsCompleted: num(r[at.laps]), overtakes: num(r[at.overtakes]),
      });
    });
    out.sort((a, b) => a.day - b.day || a.ref[1] - b.ref[1]);
  }
  return out;
}

/**
 * The main race a record of a weekend stands at: that of its own driver, and where the driver did not race, or the record names a car only,
 * that of the better placed car of its constructor.
 */
export const weekendOf = (c: Core) => once(c, "weekend of a record", () => {
  const [own, car] = [new Map<string, CoreResult>(), new Map<string, CoreResult>()];
  for (const r of results(c)) {
    if (r.session !== "race") continue;
    own.set(`${r.driverId} ${r.raceId}`, r);
    const k = `${r.teamId} ${r.raceId}`;
    const was = car.get(k);
    if (!was || (r.finishPosition ?? 99) < (was.finishPosition ?? 99)) car.set(k, r);
  }
  return (driver: number, team: number, race: number): CoreResult | undefined => (race < 0 ? undefined : (own.get(`${driver} ${race}`) ?? car.get(`${team} ${race}`)));
});
/** The present state has no date. In every shape it is ordered the same way: around by constructor, and from the inside out people, money and factory. */
export const nowAt = (slot: number, n: number, deep: number, a: number, b: number): [around: number, out: number] => [slot < 0 ? a : (slot + 0.06 + 0.88 * a) / Math.max(1, n), (deep + 0.05 + 0.9 * b) / 3];

/** Rows of a set that link a driver, a constructor and a race, in the form the analytics use. */
function sessions<T>(c: Core, id: string, make: (at: (k: string) => Cell, base: { raceId: number; seasonId: number; round: number; driverId: number; teamId: number; day: number; ref: RecordRef }) => T | null): T[] {
  const si = c.sets.findIndex((s) => s.id === id);
  if (si < 0) return [];
  const s = c.sets[si];
  return s.rows.flatMap((r, i) => {
    const race = r[2] as number;
    if (race < 0 || (r[0] as number) < 0) return [];
    const made = make((k) => r[col(s, k)], { raceId: race, seasonId: seasonOf(c, race), round: rounds(c).get(race) ?? 0, driverId: r[0] as number, teamId: r[1] as number, day: recordDay(c, s, r) ?? 0, ref: [si, i] });
    return made ? [made] : [];
  });
}
type At = { day: number; ref: RecordRef };
export const qualifyingFacts = (c: Core) => once(c, "qualifying", () => sessions<QualifyingFact & At>(c, "qualifying", (at, b) => (typeof at("position") === "number" ? { ...b, position: at("position") as number, bestLapMs: at("lap") as number | null } : null)));
export const stageFacts = (c: Core) => once(c, "stages", () => sessions<StageFact & At>(c, "stages", (at, b) => {
  const stage = String(at("stage"));
  return { ...b, shootout: stage.startsWith("S"), stage: Number(/\d+$/.exec(stage)?.[0] ?? 0), position: at("position") as number, lapMs: at("lap") as number | null };
}));

/** The order of sprint qualifying, worked out from its stages. */
export const sprintQualifyingFacts = (c: Core) => once(c, "sprint qualifying", () => orderFromStages(stageFacts(c), "sprint").sort((a, b) => a.day - b.day || a.position - b.position));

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

/** A season is over when every one of its races has a result, and on an earlier day only if the last of them had been run by then. */
export function finished(c: Core, season: number, until = Infinity) {
  const end = once(c, `end of season ${season}`, () => {
    const races = c.below[season].filter((n) => c.nodes[n].k === "race");
    const run = new Map(results(c).filter((r) => r.seasonId === season && r.session === "race").map((r) => [r.raceId, r.day]));
    return races.length > 0 && races.every((r) => run.has(r)) ? Math.max(...run.values()) : null;
  });
  return end != null && end <= until;
}

const stored = (c: Core, race: number, label: string) => c.nodes[race]?.facts?.find(([l]) => l === label)?.[1];
/** Whether it rained in a race, and whether a safety car came out; null where the save does not say. */
export const rainAt = (c: Core, race: number) => { const v = stored(c, race, "Rain in the race"); return typeof v === "boolean" ? v : null; };
export const safetyAt = (c: Core, race: number) => { const v = stored(c, race, "Safety cars"); return typeof v === "number" ? v > 0 : null; };
