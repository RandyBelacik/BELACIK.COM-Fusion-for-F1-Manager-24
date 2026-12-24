/**
 * Patterns in the results of a career: ratings, order changes, the worth of a grid place, duels, runs, other points
 * scales, weather and ages. Everything is worked out from stored results of main races unless it says otherwise, and
 * every figure names its smallest sample.
 */
import { driverStandings, constructorStandings, type StandingRow } from "./standings";
import { mean } from "./statistics";
import type { ResultFact } from "./types";

const main = (r: ResultFact) => r.session === "race" && r.status !== "dns";
export const classified = (r: ResultFact) => r.status === "finished" && r.finishPosition != null;
/** Whether the first driver finished ahead: a classified finish beats a retirement. Null when neither was classified. */
export const ahead = (a: ResultFact, b: ResultFact): boolean | null => (classified(a) ? (classified(b) ? a.finishPosition! < b.finishPosition! : true) : classified(b) ? false : null);

/* ---- Order changes ---- */
export const ORDER_MIN = 5;
/**
 * How much two orders of the same cars disagree: pairs in reversed order ÷ all pairs. 0 is the same order, 1 the reverse,
 * about 0.5 what chance would give. (Normalised Kemény distance, as Petróczy and Csató 2026 use it for grid and finish.)
 */
export function orderChange(pairs: { from: number; to: number }[]): number | null {
  const n = pairs.length;
  if (n < ORDER_MIN) return null;
  let turned = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if ((pairs[i].from - pairs[j].from) * (pairs[i].to - pairs[j].to) < 0) turned++;
  return (2 * turned) / (n * (n - 1));
}
/** The change of order from the grid to the flag in one race, over the classified cars with a grid place. */
export const raceOrderChange = (race: ResultFact[]) => orderChange(race.filter((r) => r.session === "race" && classified(r) && r.gridPosition != null).map((r) => ({ from: r.gridPosition!, to: r.finishPosition! })));

/* ---- Elo ---- */
export const ELO_START = 1500;
export const ELO_K = 32;
export const ELO_MIN = 10;
export type EloEntry = { rating: number; /** Races in which there was someone to compare with. */ races: number; won: number; compared: number; peak: number; low: number };
export type EloRun = { table: Map<number, EloEntry>; /** One entry per race: ratings after it, of those who were compared in it. */ steps: { raceId: number; seasonId: number; after: Map<number, number> }[] };
/**
 * Elo ratings from finishing orders. `mates`: only teammates of a race are compared, so the car is the same model on both
 * sides, and moves between teams tie the pairs together. `field`: everyone against everyone, car included. The change of
 * one race is K × (share of rivals beaten − expected share); all pairs of a race use the ratings from before it.
 * Only classified cars are compared, because the save does not say why a car stopped.
 */
export function eloRatings(results: ResultFact[], among: "mates" | "field", step = ELO_K): EloRun {
  const table = new Map<number, EloEntry>();
  const steps: EloRun["steps"] = [];
  const races = Map.groupBy(results.filter((r) => r.session === "race" && classified(r)), (r) => r.raceId);
  const now = (d: number) => table.get(d)?.rating ?? ELO_START;
  for (const [raceId, list] of races) {
    const change = new Map<number, { d: number; won: number; n: number }>();
    for (const a of list) {
      const rivals = list.filter((b) => b.driverId !== a.driverId && (among === "field" || b.teamId === a.teamId));
      if (!rivals.length) continue;
      let [scored, expected, won] = [0, 0, 0];
      for (const b of rivals) {
        const beat = a.finishPosition! < b.finishPosition!;
        if (beat) won++;
        scored += beat ? 1 : 0;
        expected += 1 / (1 + 10 ** ((now(b.driverId) - now(a.driverId)) / 400));
      }
      change.set(a.driverId, { d: (step * (scored - expected)) / rivals.length, won, n: rivals.length });
    }
    if (!change.size) continue;
    const after = new Map<number, number>();
    for (const [driver, { d, won, n }] of change) {
      const e = table.get(driver) ?? { rating: ELO_START, races: 0, won: 0, compared: 0, peak: ELO_START, low: ELO_START };
      const rating = e.rating + d;
      table.set(driver, { rating, races: e.races + 1, won: e.won + won, compared: e.compared + n, peak: Math.max(e.peak, rating), low: Math.min(e.low, rating) });
      after.set(driver, rating);
    }
    steps.push({ raceId, seasonId: list[0].seasonId, after });
  }
  return { table, steps };
}

/** Drivers with enough compared races, the strongest first. */
export const eloOrder = (e: EloRun) => [...e.table].filter(([, v]) => v.races >= ELO_MIN).sort((a, b) => b[1].rating - a[1].rating);
/** How far the order depends on the chosen step: share of pairs that change places with half of it and with twice of it. */
export function eloSwing(results: ResultFact[], among: "mates" | "field"): [half: number | null, twice: number | null] {
  const base = eloOrder(eloRatings(results, among)).map(([d]) => d);
  const against = (step: number) => { const other = new Map(eloOrder(eloRatings(results, among, step)).map(([d], i) => [d, i])); return orderChange(base.map((d, i) => ({ from: i, to: other.get(d)! }))); };
  return [against(ELO_K / 2), against(ELO_K * 2)];
}

/* ---- The worth of a grid place ---- */
export type GridSlot = { slot: number; starts: number; wins: number; podiums: number; scored: number; retired: number; points: number; finish: number | null };
/** What was reached from every place of the grid. A retirement is a start without a place. */
export function gridSlots(results: ResultFact[]): GridSlot[] {
  const by = Map.groupBy(results.filter((r) => main(r) && r.gridPosition != null && r.gridPosition > 0), (r) => r.gridPosition!);
  return [...by].sort((a, b) => a[0] - b[0]).map(([slot, l]) => {
    const at = l.filter(classified).map((r) => r.finishPosition!);
    return { slot, starts: l.length, wins: at.filter((p) => p === 1).length, podiums: at.filter((p) => p <= 3).length, scored: l.filter((r) => r.points > 0).length, retired: l.filter((r) => r.status === "dnf").length, points: l.reduce((a, r) => a + r.points, 0) / l.length, finish: mean(at) };
  });
}
/** Starts from a grid place that ended in a finishing place; retirements stand in the last column (index 0). */
export function gridToFinish(results: ResultFact[]): Map<number, Map<number, ResultFact[]>> {
  const out = new Map<number, Map<number, ResultFact[]>>();
  for (const r of results) {
    if (!main(r) || !r.gridPosition) continue;
    const row = out.get(r.gridPosition) ?? out.set(r.gridPosition, new Map()).get(r.gridPosition)!;
    const to = classified(r) ? r.finishPosition! : 0;
    const cell = row.get(to);
    if (cell) cell.push(r); else row.set(to, [r]);
  }
  return out;
}

/* ---- Duels ---- */
export type Duel = { ahead: number; of: number };
/** For every ordered pair of drivers: races in which the first finished ahead, of those that one of them finished. */
export function duels(results: ResultFact[], drivers: number[]): Map<number, Map<number, Duel>> {
  const want = new Set(drivers);
  const out = new Map(drivers.map((d) => [d, new Map<number, Duel>()]));
  for (const race of Map.groupBy(results.filter((r) => main(r) && want.has(r.driverId)), (r) => r.raceId).values())
    for (const a of race) for (const b of race) {
      if (a.driverId === b.driverId) continue;
      const won = ahead(a, b);
      if (won == null) continue;
      const row = out.get(a.driverId)!;
      const d = row.get(b.driverId) ?? row.set(b.driverId, { ahead: 0, of: 0 }).get(b.driverId)!;
      d.of++;
      if (won) d.ahead++;
    }
  return out;
}
/** How often two drivers stood on one podium. */
export function sharedPodiums(results: ResultFact[]): Map<number, Map<number, number>> {
  const out = new Map<number, Map<number, number>>();
  for (const race of Map.groupBy(results.filter((r) => r.session === "race" && classified(r) && r.finishPosition! <= 3), (r) => r.raceId).values())
    for (const a of race) { const row = out.get(a.driverId) ?? out.set(a.driverId, new Map()).get(a.driverId)!; for (const b of race) if (a !== b) row.set(b.driverId, (row.get(b.driverId) ?? 0) + 1); }
  return out;
}

/* ---- Runs ---- */
export type Run<T> = { longest: T[]; /** The run that still goes on after the last start. */ now: T[] };
/** The longest unbroken run of starts that meet a condition, and the one that is still open. The first of equal runs counts. */
export function runs<T>(starts: T[], ok: (r: T) => boolean): Run<T> {
  let longest: T[] = [];
  let now: T[] = [];
  for (const r of starts) {
    now = ok(r) ? [...now, r] : [];
    if (now.length > longest.length) longest = now;
  }
  return { longest, now };
}

/* ---- Other points scales ---- */
export type PointsScale = { id: string; label: string; short: string; points: number[]; note?: string };
/** Points by finishing place of earlier eras (Motor Sport Magazine, see RESEARCH_SOURCES.md). Only the places are taken over, not the other rules of the time. */
export const SCALES: PointsScale[] = [
  { id: "2010", label: "2010 to today", short: "25-18-15", points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] },
  { id: "2003", label: "2003 to 2009", short: "10-8-6", points: [10, 8, 6, 5, 4, 3, 2, 1] },
  { id: "1991", label: "1991 to 2002", short: "10-6-4", points: [10, 6, 4, 3, 2, 1] },
  { id: "1961", label: "1961 to 1990", short: "9-6-4", points: [9, 6, 4, 3, 2, 1], note: "Only the best results of a season counted then; here all of them do." },
  { id: "wins", label: "Wins alone", short: "Wins", points: [1], note: "Never used. Places decide between equal numbers of wins." },
];
/** The same finishing orders under another scale. Sprints and bonus points are left out; equal points are parted by places, as today. */
export function standingsUnder(results: ResultFact[], scale: PointsScale, of: "driver" | "team" = "driver"): StandingRow[] {
  const again = results.filter((r) => r.session === "race").map((r) => ({ ...r, points: classified(r) ? (scale.points[r.finishPosition! - 1] ?? 0) : 0 }));
  return of === "driver" ? driverStandings(again) : constructorStandings(again);
}

/* ---- Two kinds of races ---- */
export const SPLIT_MIN = 3;
export type Split = { n: number; points: number; finish: number | null };
export type SplitRow = { driverId: number; yes: Split; no: Split; /** Points per start in the first kind minus the other. */ diff: number };
/** What a driver did in races that meet a condition against the others, from three starts of each kind on. */
export function splitBy(results: ResultFact[], of: (raceId: number) => boolean | null): SplitRow[] {
  const side = (l: ResultFact[]): Split => ({ n: l.length, points: l.reduce((a, r) => a + r.points, 0) / (l.length || 1), finish: mean(l.filter(classified).map((r) => r.finishPosition!)) });
  return [...Map.groupBy(results.filter(main), (r) => r.driverId)].flatMap(([driverId, l]) => {
    const [yes, no] = [side(l.filter((r) => of(r.raceId) === true)), side(l.filter((r) => of(r.raceId) === false))];
    return yes.n >= SPLIT_MIN && no.n >= SPLIT_MIN ? [{ driverId, yes, no, diff: yes.points - no.points }] : [];
  }).sort((a, b) => b.diff - a.diff);
}

/* ---- Form ---- */
/** Mean points of the last `n` starts after every start; nothing before there are `n` of them. */
export function rollingPoints(starts: ResultFact[], n: number): (number | null)[] {
  return starts.map((_, i) => (i + 1 < n ? null : starts.slice(i + 1 - n, i + 1).reduce((a, r) => a + r.points, 0) / n));
}

/* ---- Ages ---- */
/** Full years and days between two dates (YYYY-MM-DD). Null when a date is missing or the wrong way round. */
/** Age where only the year of an event is known: one of two, by whether the birthday had passed. */
export function ageInYear(born: string | null | undefined, year: number): { years: [number, number]; exact: number } | null {
  const b = Number(/^(\d{4})-/.exec(born ?? "")?.[1]);
  return b && year > b ? { years: [year - b - 1, year - b], exact: year - b - 0.5 } : null;
}
export function ageOn(born: string | null | undefined, date: string | null | undefined): { years: number; days: number; /** For sorting and charts. */ exact: number } | null {
  const [b, d] = [born, date].map((x) => /^(\d{4})-(\d{2})-(\d{2})/.exec(x ?? "")?.slice(1).map(Number));
  if (!b || !d) return null;
  const at = (y: number) => Date.UTC(y, b[1] - 1, b[2]);
  const then = Date.UTC(d[0], d[1] - 1, d[2]);
  const years = d[0] - b[0] - (then < at(d[0]) ? 1 : 0);
  if (years < 0) return null;
  const last = at(b[0] + years);
  const days = Math.round((then - last) / 86_400_000);
  return { years, days, exact: years + days / ((at(b[0] + years + 1) - last) / 86_400_000) };
}
