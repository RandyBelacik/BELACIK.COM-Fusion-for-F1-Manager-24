/** Constructor metrics beyond totals. A result counts for the team the driver raced for that day. */
import { medianOf, raceGaps } from "./driver-metrics";
import { mean, sampleSd } from "./statistics";
import type { PointsRules } from "./title";
import type { ResultFact } from "./types";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const byRace = (rows: ResultFact[]) => {
  const out = new Map<number, ResultFact[]>();
  for (const r of rows) (out.get(r.raceId) ?? out.set(r.raceId, []).get(r.raceId)!).push(r);
  return [...out.values()];
};

/** Team points against all points awarded, and against the most a team could have scored in the rounds run. */
export function pointsShare(teamId: number, results: ResultFact[], rules: PointsRules | null) {
  const points = sum(results.filter((r) => r.teamId === teamId).map((r) => r.points));
  const all = sum(results.map((r) => r.points));
  const races = new Set(results.filter((r) => r.session === "race").map((r) => r.raceId)).size;
  const sprints = new Set(results.filter((r) => r.session === "sprint").map((r) => r.raceId)).size;
  const max = rules && !rules.doubleLastRace ? races * (sum(rules.racePoints.slice(0, 2)) + (rules.fastestLapPoint ? 1 : 0) + (rules.polePoint ? 1 : 0)) + sprints * sum(rules.sprintPoints.slice(0, 2)) : null;
  return { points, awarded: all ? points / all : null, ofMaximum: max ? points / max : null };
}

export type LeadDriverShare = { driverId: number; share: number; /** Someone else drove part of the season, so shares are not an equal comparison. */ substitution: boolean };
/** Share of the team's points scored by its top scorer. Null below five rounds or ten points. */
export function leadDriverShare(teamId: number, results: ResultFact[]): LeadDriverShare | null {
  const mine = results.filter((r) => r.teamId === teamId);
  const rounds = new Set(mine.filter((r) => r.session === "race").map((r) => r.raceId)).size;
  const total = sum(mine.map((r) => r.points));
  if (rounds < 5 || total < 10) return null;
  const drivers = [...new Set(mine.map((r) => r.driverId))].map((driverId) => {
    const own = mine.filter((r) => r.driverId === driverId);
    return { driverId, points: sum(own.map((r) => r.points)), races: own.filter((r) => r.session === "race").length };
  });
  const top = drivers.sort((a, b) => b.points - a.points || a.driverId - b.driverId)[0];
  return { driverId: top.driverId, share: top.points / total, substitution: drivers.length > 2 || drivers.some((d) => d.races < rounds * 0.8) };
}

/** Main races in which both cars scored, finished first and second, reached the podium, or were classified. */
export function bothCars(teamId: number, results: ResultFact[]) {
  const pairs = byRace(results.filter((r) => r.teamId === teamId && r.session === "race")).filter((p) => p.length === 2);
  const every = (test: (r: ResultFact) => boolean) => pairs.filter((p) => p.every(test)).length;
  return {
    races: pairs.length,
    points: every((r) => r.points > 0),
    oneTwo: every((r) => r.finishPosition != null && r.finishPosition <= 2),
    podium: every((r) => r.finishPosition != null && r.finishPosition <= 3),
    classified: every((r) => r.finishPosition != null),
  };
}

/** Race pace of a team: the average lap of both cars against the winner's, median over classified finishes. */
export function teamRaceGap(teamId: number, results: ResultFact[]): number | null {
  const mine = results.filter((r) => r.teamId === teamId && r.session === "race");
  const drove = new Set(mine.map((r) => `${r.driverId}|${r.raceId}`));
  return medianOf([...new Set(mine.map((r) => r.driverId))].flatMap((d) => raceGaps(d, results).filter((g) => drove.has(`${d}|${g.raceId}`))));
}

export type GapPart = { part: "best" | "second" | "sprint"; own: number; rival: number };
export type PointsGap = { parts: GapPart[]; total: number; /** Rounds by points won or lost against the rival, the largest first. */ rounds: { raceId: number; round: number; diff: number }[] };
/**
 * Where the points between two teams come from: the better car of each race, the other car, and sprints. The three
 * differences add up to the gap in the table.
 */
export function pointsGap(teamId: number, rivalId: number, results: ResultFact[]): PointsGap {
  const split = (id: number) => {
    const mine = results.filter((r) => r.teamId === id);
    const races = byRace(mine.filter((r) => r.session === "race")).map((rows) => rows.map((r) => r.points).sort((a, b) => b - a));
    return { best: sum(races.map((p) => p[0])), second: sum(races.map((p) => sum(p.slice(1)))), sprint: sum(mine.filter((r) => r.session === "sprint").map((r) => r.points)) };
  };
  const [a, b] = [split(teamId), split(rivalId)];
  const parts = (["best", "second", "sprint"] as const).map((part) => ({ part, own: a[part], rival: b[part] }));
  const rounds = byRace(results.filter((r) => r.teamId === teamId || r.teamId === rivalId))
    .map((rows) => ({ raceId: rows[0].raceId, round: rows[0].round, diff: sum(rows.map((r) => (r.teamId === teamId ? r.points : -r.points))) }))
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || x.round - y.round);
  return { parts, total: sum(parts.map((p) => p.own - p.rival)), rounds };
}

export type SwingSide = { /** The cars of the main race, the better one first. */ cars: Pick<ResultFact, "gridPosition" | "finishPosition" | "status">[]; /** Points from the sprint; null when the round had none. */ sprint: number | null };
export type Swing = PointsGap["rounds"][number] & { own: SwingSide; rival: SwingSide };
/**
 * The rounds that made the gap, with what happened in them: those that point the same way as the total, the three
 * largest and any that equal the third.
 */
export function decisiveRounds(teamId: number, rivalId: number, results: ResultFact[], count = 3): Swing[] {
  const gap = pointsGap(teamId, rivalId, results);
  const same = gap.rounds.filter((r) => r.diff && Math.sign(r.diff) === Math.sign(gap.total));
  const least = Math.abs(same[Math.min(count, same.length) - 1]?.diff ?? 0);
  const side = (id: number, raceId: number): SwingSide => {
    const rows = results.filter((r) => r.teamId === id && r.raceId === raceId);
    const cars = rows.filter((r) => r.session === "race").sort((a, b) => b.points - a.points || (a.finishPosition ?? 99) - (b.finishPosition ?? 99));
    const sprint = rows.filter((r) => r.session === "sprint");
    return { cars: cars.map(({ gridPosition, finishPosition, status }) => ({ gridPosition, finishPosition, status })), sprint: sprint.length ? sum(sprint.map((r) => r.points)) : null };
  };
  return same.filter((r) => Math.abs(r.diff) >= least).map((r) => ({ ...r, own: side(teamId, r.raceId), rival: side(rivalId, r.raceId) }));
}

/** Who to measure a team against: the one ahead in the table, for the leader the one behind. */
export function nextInTable<T>(table: T[], at: number): T | undefined {
  return table[at > 0 ? at - 1 : 1];
}

export type LayoutEffect = { layout: string; races: number; mean: number; sd: number; /** The difference is larger than its sampling error (99 %, and at least one point). */ clear: boolean };
/** Mean race points on one circuit type minus the team's mean of the same season. From six races of a type on. */
export function circuitTypeEffect(teamId: number, results: ResultFact[], layoutOf: Map<number, string | null>): LayoutEffect[] {
  const perRace = byRace(results.filter((r) => r.teamId === teamId && r.session === "race")).map((rows) => ({ raceId: rows[0].raceId, seasonId: rows[0].seasonId, points: sum(rows.map((r) => r.points)) }));
  const seasonMean = new Map([...new Set(perRace.map((r) => r.seasonId))].map((s) => [s, mean(perRace.filter((r) => r.seasonId === s).map((r) => r.points))!]));
  const groups = new Map<string, number[]>();
  for (const r of perRace) {
    const layout = layoutOf.get(r.raceId);
    if (layout) (groups.get(layout) ?? groups.set(layout, []).get(layout)!).push(r.points - seasonMean.get(r.seasonId)!);
  }
  return [...groups].filter(([, xs]) => xs.length >= 6).map(([layout, xs]) => {
    const m = mean(xs)!;
    const sd = sampleSd(xs)!;
    return { layout, races: xs.length, mean: m, sd, clear: Math.abs(m) >= 1 && Math.abs(m) > (2.6 * sd) / Math.sqrt(xs.length) };
  });
}

/** The game's budget categories, built from transaction types. The budget table of the save agrees to the dollar. */
export const SPENDING_GROUPS: Record<string, string> = {
  staff_wages: "staff_wages",
  engineer_sub_team_wages: "staff_wages",
  pit_crew_wages: "staff_wages",
  scout_sub_team_wages: "staff_wages",
  part_design: "car_development",
  part_manufacture: "car_development",
  building_upkeep: "facility_upkeep",
  engine_purchase: "engine_purchase",
  emergency_part: "incidents",
  race_weekend_emergency_part: "incidents",
  building_upgrade: "facility_development",
  building_refurbishment: "facility_development",
  staff_hiring: "staff_hiring",
  sub_team_hire: "staff_hiring",
};
/** Categories of running a team. Buildings, hiring and entry fees are investments or one-off costs and left out. */
export const OPERATING_CATEGORIES = ["staff_wages", "car_development", "facility_upkeep", "engine_purchase", "incidents"];

/** Operating cost in a ledger: outgoing amounts of the operating categories, as a positive number. */
export function operatingCost(txns: { amount: number; category: string }[]): number {
  return -sum(txns.filter((t) => t.amount < 0 && OPERATING_CATEGORIES.includes(SPENDING_GROUPS[t.category])).map((t) => t.amount));
}
/** Operating cost per championship point; null below ten points, where the quotient explodes. */
export const costPerPoint = (cost: number, points: number): number | null => (points < 10 ? null : cost / points);

/** Race weekends that count towards the share at one of them: itself and the ones before it in the same season. */
export const STREAM_WINDOW = 5;
export type PointStream = { races: { raceId: number; seasonId: number; round: number }[]; /** The highest total first; the share at each race, 0 to 1. */ lines: { id: number; points: number; share: number[] }[] };
/**
 * Who took the points, race by race: points of one side over the last race weekends of the season ÷ everybody's points over the same.
 * A window without any points has no share, and its race is left out.
 */
export function pointStream(results: readonly ResultFact[], by: "teamId" | "driverId", window = STREAM_WINDOW): PointStream {
  const races = [...new Map(results.map((r) => [r.raceId, { raceId: r.raceId, seasonId: r.seasonId, round: r.round }])).values()];
  const at = new Map(races.map((r, i) => [r.raceId, i]));
  const got = new Map<number, number[]>();
  for (const r of results) { const own = got.get(r[by]) ?? races.map(() => 0); own[at.get(r.raceId)!] += r.points; got.set(r[by], own); }
  const over = (l: readonly number[], i: number) => { let sum = 0; for (let j = i; j > i - window && j >= 0 && races[j].seasonId === races[i].seasonId; j--) sum += l[j]; return sum; };
  const every = races.map((_, i) => [...got.values()].reduce((a, l) => a + over(l, i), 0));
  const kept = races.flatMap((_, i) => (every[i] > 0 ? [i] : []));
  return {
    races: kept.map((i) => races[i]),
    lines: [...got].map(([id, l]) => ({ id, points: l.reduce((a, b) => a + b, 0), share: kept.map((i) => over(l, i) / every[i]) })).filter((l) => l.points > 0).sort((a, b) => b.points - a.points || a.id - b.id),
  };
}
