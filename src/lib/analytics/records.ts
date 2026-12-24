/**
 * What a record book holds: milestones of one entrant, weekends in one pair of hands, winning margins, rivals who keep
 * finishing next to each other, the two halves of a season and what a circuit does to a race. Everything is read from the
 * finishing orders, grid places and points of the main races. Results come in the order they were run.
 */
import { classified, raceOrderChange } from "./patterns";
import { mean, median } from "./statistics";
import type { ResultFact } from "./types";

const races = (l: ResultFact[]) => Map.groupBy(l.filter((r) => r.session === "race"), (r) => r.raceId);
const started = (r: ResultFact) => r.session === "race" && r.status !== "dns";
const tidy = (v: number) => Math.round(v * 100) / 100;

/** Marks worth a line: the first of a kind, then these. The far ones are for constructors with decades behind them. */
export const MARKS = {
  starts: [25, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 750, 1000, 1200, 1250, 1500],
  wins: [5, 10, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300],
  podiums: [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 750, 900, 1000],
  poles: [5, 10, 25, 50, 75, 100, 125, 150, 200, 250, 300],
  points: [100, 250, 500, 1000, 1500, 2000, 3000, 4000, 5000, 6000, 7500, 10000, 12500, 15000],
} as const;
export type MarkKind = keyof typeof MARKS;
export type Milestone = { kind: MarkKind; /** 1: the first of its kind. */ n: number; raceId: number };
export type Reached = { list: Milestone[]; /** What the entrant has now. */ now: Record<MarkKind, number> };

/**
 * First and round numbers of starts, wins, podiums, poles and points, with the race in which each was reached. A constructor
 * is counted by race for starts and wins and by car for podiums. `poles`: races with the entrant first in stored qualifying.
 * `from`: what they had before the first of these races. Who had won before has no first win here.
 */
export function milestones(own: ResultFact[], poles: Set<number>, byRace = false, from: Partial<Record<MarkKind, number>> = {}): Reached {
  const now: Record<MarkKind, number> = { starts: 0, wins: 0, podiums: 0, poles: 0, points: 0, ...from };
  const list: Milestone[] = [];
  const add = (kind: MarkKind, by: number, raceId: number) => {
    if (by <= 0) return;
    const was = now[kind];
    now[kind] = tidy(was + by);
    if (was === 0) list.push({ kind, n: 1, raceId });
    for (const n of MARKS[kind]) if (was < n && now[kind] >= n) list.push({ kind, n, raceId });
  };
  for (const [raceId, all] of Map.groupBy(own, (r) => r.raceId)) {
    const main = all.filter(started);
    add("starts", byRace ? Math.min(1, main.length) : main.length, raceId);
    if (poles.has(raceId)) add("poles", 1, raceId);
    add("wins", main.filter((r) => classified(r) && r.finishPosition === 1).length, raceId);
    add("podiums", main.filter((r) => classified(r) && r.finishPosition! <= 3).length, raceId);
    add("points", all.reduce((a, r) => a + r.points, 0), raceId);
  }
  return { list, now };
}
/** The mark ahead of a count and how much is missing; null behind the last one. */
export function nextMark(kind: MarkKind, n: number): { mark: number; missing: number } | null {
  const mark = MARKS[kind].find((m) => m > n);
  return mark == null ? null : { mark, missing: tidy(mark - n) };
}

export type Feats = { raceId: number; winner: number | null; /** Started first, won, set the fastest lap. */ hatTrick: number | null; /** Constructors. */ oneTwo: number | null; frontRow: number | null; doublePodium: number | null; /** Front row, first two places and the fastest lap. */ sweep: number | null };
/**
 * Races in one pair of hands. The first grid place stands for pole, because it is stored for every season. Leading every
 * lap, the fourth part of a "grand slam", is not in the save.
 */
export function weekendFeats(results: ResultFact[]): Feats[] {
  return [...races(results)].flatMap(([raceId, l]) => {
    const at = (p: number) => l.find((r) => classified(r) && r.finishPosition === p);
    const from = (p: number) => l.find((r) => r.gridPosition === p);
    const [one, two, three] = [at(1), at(2), at(3)];
    if (!one) return [];
    const same = (a?: ResultFact, b?: ResultFact) => (a && b && a.teamId === b.teamId ? a.teamId : null);
    const [oneTwo, frontRow] = [same(one, two), same(from(1), from(2))];
    const fast = l.find((r) => r.fastestLap);
    return [{
      raceId, winner: one.driverId, hatTrick: one.gridPosition === 1 && one.fastestLap ? one.driverId : null, oneTwo, frontRow,
      doublePodium: oneTwo ?? same(one, three) ?? same(two, three), sweep: oneTwo != null && oneTwo === frontRow && fast?.teamId === oneTwo ? oneTwo : null,
    }];
  });
}

export type Margin = { raceId: number; winner: number; second: number; ms: number };
/** Time between first and second, where both finished on the same lap and have a stored time. */
export function winningMargins(results: ResultFact[]): Margin[] {
  return [...races(results)].flatMap(([raceId, l]) => {
    const [a, b] = [1, 2].map((p) => l.find((r) => classified(r) && r.finishPosition === p));
    return a?.totalTimeMs != null && b?.totalTimeMs != null && a.lapsCompleted === b.lapsCompleted && b.totalTimeMs >= a.totalTimeMs ? [{ raceId, winner: a.driverId, second: b.driverId, ms: b.totalTimeMs - a.totalTimeMs }] : [];
  });
}

export type Rivalry = { a: number; b: number; /** Races in which they finished directly behind one another. */ next: number; /** Of those, a ahead. */ ahead: number; /** Races both finished. */ both: number; raceIds: number[] };
/** Pairs of drivers by the number of races they finished in neighbouring places; `a` was ahead more often. */
export function rivalries(results: ResultFact[]): Rivalry[] {
  const m = new Map<string, Rivalry>();
  for (const l of races(results).values()) {
    const done = l.filter(classified).sort((x, y) => x.finishPosition! - y.finishPosition!);
    done.forEach((x, i) => done.slice(i + 1).forEach((y) => {
      const [a, b] = x.driverId < y.driverId ? [x.driverId, y.driverId] : [y.driverId, x.driverId];
      const r = m.get(`${a} ${b}`) ?? m.set(`${a} ${b}`, { a, b, next: 0, ahead: 0, both: 0, raceIds: [] }).get(`${a} ${b}`)!;
      r.both++;
      if (y.finishPosition! - x.finishPosition! !== 1) return;
      r.next++;
      r.raceIds.push(x.raceId);
      if (x.driverId === a) r.ahead++;
    }));
  }
  return [...m.values()].filter((r) => r.next > 0).map((r) => (r.ahead * 2 >= r.next ? r : { ...r, a: r.b, b: r.a, ahead: r.next - r.ahead }))
    .sort((x, y) => y.next - x.next || Math.abs(x.ahead / x.next - 0.5) - Math.abs(y.ahead / y.next - 0.5));
}

export const HALF_MIN = 4;
export type Halves = { key: number; first: number; second: number; diff: number };
/** Points of a season for each race of its first and of its second half, by entrant. Null below eight races. */
export function seasonHalves(results: ResultFact[], of: (r: ResultFact) => number): { split: number; rows: Halves[] } | null {
  const run = [...new Set(results.filter((r) => r.session === "race").map((r) => r.raceId))];
  if (run.length < HALF_MIN * 2) return null;
  const split = Math.floor(run.length / 2);
  const early = new Set(run.slice(0, split));
  const rows = [...Map.groupBy(results, of)].flatMap(([key, l]) => {
    const part = (on: boolean) => { const own = l.filter((r) => early.has(r.raceId) === on); return { n: new Set(own.filter(started).map((r) => r.raceId)).size, p: own.reduce((a, r) => a + r.points, 0) }; };
    const [a, b] = [part(true), part(false)];
    if (a.n < HALF_MIN - 1 || b.n < HALF_MIN - 1) return [];
    return [{ key, first: tidy(a.p / a.n), second: tidy(b.p / b.n), diff: tidy(b.p / b.n - a.p / a.n) }];
  });
  return { split, rows: rows.sort((x, y) => y.diff - x.diff) };
}

export type Character = { races: number; /** Won from the first grid place. */ fromFirst: number; winnerGrid: number | null; order: number | null; retired: number | null; marginMs: number | null };
/** What the races at one circuit were like: how much the grid decided and how much went wrong. */
export function circuitCharacter(results: ResultFact[]): Character {
  const l = [...races(results).values()];
  const wins = l.flatMap((r) => r.filter((q) => classified(q) && q.finishPosition === 1).slice(0, 1));
  const starts = l.flat().filter(started);
  const some = (v: (number | null)[]) => v.filter((x): x is number => x != null);
  return {
    races: l.length, fromFirst: wins.filter((w) => w.gridPosition === 1).length, winnerGrid: mean(some(wins.map((w) => w.gridPosition))), order: mean(some(l.map(raceOrderChange))),
    retired: starts.length ? starts.filter((r) => r.status === "dnf").length / starts.length : null, marginMs: median(winningMargins(l.flat()).map((m) => m.ms)),
  };
}

export type Attempts = { won: number; tried: number; /** Null without an attempt. */ rate: number | null };
/** Moves that worked against all that were tried, over the results that hold both numbers. Null when none does. */
export function attempts(list: { won: number | null; lost: number | null }[]): Attempts | null {
  const known = list.filter((r): r is { won: number; lost: number } => r.won != null && r.lost != null);
  if (!known.length) return null;
  const won = known.reduce((a, r) => a + r.won, 0);
  const tried = won + known.reduce((a, r) => a + r.lost, 0);
  return { won, tried, rate: tried ? won / tried : null };
}
