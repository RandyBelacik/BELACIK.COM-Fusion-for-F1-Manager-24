/**
 * Head-to-head between two drivers over main races both started (status not 'dns').
 *
 * A classified finish beats a non-classified one. If neither is classified the race is counted
 * as 'neitherClassified' and awarded to nobody. Qualifying head-to-head uses races where both
 * have a qualifying position.
 */
import type { QualifyingFact, ResultFact } from "./types";

/** Fewest races both teammates finished before a median finish margin is shown (as for season insights). */
export const TEAMMATE_MARGIN_MIN = 3;

export type HeadToHead = {
  sharedRaces: number;
  raceAhead: [number, number];
  neitherClassified: number;
  sharedQualifying: number;
  qualifyingAhead: [number, number];
  /**
   * Only races where they drove for the same team. finishMargins: first driver's finishing position − second's, for
   * each of those races where both were classified (negative = first driver ahead). Retirements are left out.
   */
  asTeammates: { races: number; raceAhead: [number, number]; finishMargins: number[]; qualifying: number; qualifyingAhead: [number, number] };
};

export function headToHead(a: number, b: number, results: ResultFact[], qualifying: QualifyingFact[]): HeadToHead {
  const main = results.filter((r) => r.session === "race" && r.status !== "dns");
  const byRace = (id: number) => new Map(main.filter((r) => r.driverId === id).map((r) => [r.raceId, r]));
  const ra = byRace(a);
  const rb = byRace(b);
  const out: HeadToHead = {
    sharedRaces: 0,
    raceAhead: [0, 0],
    neitherClassified: 0,
    sharedQualifying: 0,
    qualifyingAhead: [0, 0],
    asTeammates: { races: 0, raceAhead: [0, 0], finishMargins: [], qualifying: 0, qualifyingAhead: [0, 0] },
  };
  for (const [raceId, x] of ra) {
    const y = rb.get(raceId);
    if (!y) continue;
    out.sharedRaces++;
    const teammates = x.teamId === y.teamId;
    if (teammates) out.asTeammates.races++;
    if (teammates && x.finishPosition != null && y.finishPosition != null) out.asTeammates.finishMargins.push(x.finishPosition - y.finishPosition);
    const winner = compare(x.finishPosition, y.finishPosition);
    if (winner === null) {
      out.neitherClassified++;
      continue;
    }
    out.raceAhead[winner]++;
    if (teammates) out.asTeammates.raceAhead[winner]++;
  }
  const qa = new Map(qualifying.filter((q) => q.driverId === a).map((q) => [q.raceId, q]));
  for (const q of qualifying.filter((q) => q.driverId === b)) {
    const pa = qa.get(q.raceId);
    if (pa === undefined) continue;
    const ahead = pa.position < q.position ? 0 : 1;
    out.sharedQualifying++;
    out.qualifyingAhead[ahead]++;
    if (pa.teamId !== q.teamId) continue;
    out.asTeammates.qualifying++;
    out.asTeammates.qualifyingAhead[ahead]++;
  }
  return out;
}

/** 0 = first ahead, 1 = second ahead, null = neither classified. */
function compare(pa: number | null, pb: number | null): 0 | 1 | null {
  if (pa == null && pb == null) return null;
  if (pa == null) return 1;
  if (pb == null) return 0;
  return pa < pb ? 0 : 1;
}
