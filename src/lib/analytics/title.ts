/**
 * Championship arithmetic: what can still be scored and who can still win. Exact statements, no forecasts.
 */
import type { StandingRow } from "./standings";
import type { ResultFact } from "./types";

export type PointsRules = {
  racePoints: number[];
  sprintPoints: number[];
  fastestLapPoint: boolean;
  polePoint: boolean;
  doubleLastRace: boolean;
  /** The rules were read off the season's results (or a sprint scale was assumed), not from the save's regulations. */
  derived: boolean;
};
export type CalendarRound = { round: number; completed: boolean; sprint: boolean };
export type EntrantKind = "driver" | "constructor";

const SPRINT_SCALE = [8, 7, 6, 5, 4, 3, 2, 1];

/** Points scales as results show them, for seasons without stored regulations. Null without a completed race. */
export function rulesFromResults(results: ResultFact[]): PointsRules | null {
  const scale = (session: ResultFact["session"]) => {
    const at: number[] = [];
    for (const r of results) if (r.session === session && r.finishPosition != null) at[r.finishPosition - 1] = Math.min(at[r.finishPosition - 1] ?? Infinity, r.points);
    let n = at.length;
    while (n && !(at[n - 1] > 0)) n--;
    return Array.from({ length: n }, (_, i) => (Number.isFinite(at[i]) ? at[i] : 0));
  };
  const racePoints = scale("race");
  if (!racePoints.length) return null;
  const sprint = scale("sprint");
  const bonus = results.some((r) => r.session === "race" && r.fastestLap && r.finishPosition != null && r.points > (racePoints[r.finishPosition - 1] ?? 0));
  return { racePoints, sprintPoints: sprint.length ? sprint : SPRINT_SCALE, fastestLapPoint: bonus, polePoint: false, doubleLastRace: false, derived: true };
}

/** Most points one driver or one team can still score in the rounds not yet run. */
export function pointsAvailable(calendar: CalendarRound[], rules: PointsRules, kind: EntrantKind): number {
  const cars = kind === "driver" ? 1 : 2;
  const best = (scale: number[]) => scale.slice(0, cars).reduce((a, b) => a + b, 0);
  const last = Math.max(...calendar.map((r) => r.round));
  return calendar
    .filter((r) => !r.completed)
    .reduce((sum, r) => {
      const race = best(rules.racePoints) + (rules.fastestLapPoint ? 1 : 0) + (rules.polePoint ? 1 : 0);
      return sum + race * (rules.doubleLastRace && r.round === last ? 2 : 1) + (r.sprint ? best(rules.sprintPoints) : 0);
    }, 0);
}

export type TitleStatus = {
  available: number;
  /** Entrants who can still finish first, the leader included. */
  alive: Set<number>;
  champion: number | null;
  /** Points the leader needs so that nobody can catch up, whatever the rivals score; 0 when decided. */
  toClinch: number;
  /** Second in the table: points per remaining round it has to gain on the leader to pass. Null when decided. */
  swingPerRound: number | null;
};

/**
 * A rival is alive while its points plus everything available exceed the leader's points; level on points, the
 * number of wins still possible decides (countback). Looking at each rival alone is exact, because the best
 * case for a rival is the leader scoring nothing.
 */
export function titleStatus(standings: StandingRow[], available: number, remainingRaces: number): TitleStatus | null {
  const [leader, second] = standings;
  if (!leader) return null;
  const alive = new Set([leader.key]);
  for (const r of standings.slice(1)) {
    const best = r.points + available;
    if (best > leader.points || (best === leader.points && r.wins + remainingRaces >= leader.wins)) alive.add(r.key);
  }
  if (remainingRaces === 0) for (const r of standings) if (r.position > 1) alive.delete(r.key);
  const champion = alive.size === 1 ? leader.key : null;
  return {
    available,
    alive,
    champion,
    toClinch: champion != null || !second ? 0 : Math.max(0, second.points + available - leader.points + 1),
    swingPerRound: champion != null || !second || !remainingRaces ? null : (leader.points - second.points + 1) / remainingRaces,
  };
}

export type TitleHistory = {
  /** `alive`: entrants who could still finish first, those whose first race of the season came later included. */
  rounds: { round: number; leader: number; lead: number; available: number; alive: number }[];
  leadChanges: number;
  leaders: number;
  largestLead: { round: number; points: number } | null;
  clinchRound: number | null;
};

/** The championship round by round: who led, by how much, and the round after which nobody could catch the leader. */
export function titleHistory(results: ResultFact[], calendar: CalendarRound[], rules: PointsRules, kind: EntrantKind, standings: (results: ResultFact[]) => StandingRow[]): TitleHistory {
  const done = calendar.filter((r) => r.completed).sort((a, b) => a.round - b.round);
  const out: TitleHistory = { rounds: [], leadChanges: 0, leaders: 0, largestLead: null, clinchRound: null };
  const everyone = standings(results).length;
  for (const { round } of done) {
    const table = standings(results.filter((r) => r.round <= round));
    if (!table.length) continue;
    const after = calendar.map((r) => ({ ...r, completed: r.round <= round }));
    const available = pointsAvailable(after, rules, kind);
    const status = titleStatus(table, available, after.filter((r) => !r.completed).length)!;
    const lead = table[0].points - (table[1]?.points ?? 0);
    const previous = out.rounds.at(-1);
    if (previous && previous.leader !== table[0].key) out.leadChanges++;
    const later = available > table[0].points ? everyone - table.length : 0;
    out.rounds.push({ round, leader: table[0].key, lead, available, alive: status.alive.size + later });
    if (!out.largestLead || lead > out.largestLead.points) out.largestLead = { round, points: lead };
    if (status.champion != null) out.clinchRound ??= round;
  }
  out.leaders = new Set(out.rounds.map((r) => r.leader)).size;
  return out;
}
