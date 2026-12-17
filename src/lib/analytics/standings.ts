/**
 * Championship standings derived from results.
 *
 * Order: total points (desc), then countback on main-race finishing positions: most wins, then most
 * 2nd places, and so on (the FIA tie-break principle). Entrants still level after countback share a
 * position and are ordered by id for a stable display.
 */
import { round1 } from "./driver-stats";
import type { ResultFact } from "./types";

export type StandingRow = {
  key: number;
  position: number;
  points: number;
  wins: number;
  podiums: number;
  /** Count of main-race finishes per position, index 0 = P1. Used for countback. */
  finishCounts: number[];
};

function build(results: ResultFact[], keyOf: (r: ResultFact) => number): StandingRow[] {
  const maxPos = Math.max(0, ...results.map((r) => r.finishPosition ?? 0));
  const rows = new Map<number, StandingRow>();
  for (const r of results) {
    const k = keyOf(r);
    let row = rows.get(k);
    if (!row) {
      row = { key: k, position: 0, points: 0, wins: 0, podiums: 0, finishCounts: new Array(maxPos).fill(0) };
      rows.set(k, row);
    }
    row.points += r.points;
    if (r.session === "race" && r.status === "finished" && r.finishPosition != null) {
      row.finishCounts[r.finishPosition - 1]++;
      if (r.finishPosition === 1) row.wins++;
      if (r.finishPosition <= 3) row.podiums++;
    }
  }
  const list = [...rows.values()].map((r) => ({ ...r, points: round1(r.points) }));
  const cmp = (a: StandingRow, b: StandingRow) => {
    if (b.points !== a.points) return b.points - a.points;
    for (let i = 0; i < maxPos; i++) if (b.finishCounts[i] !== a.finishCounts[i]) return b.finishCounts[i] - a.finishCounts[i];
    return 0;
  };
  list.sort((a, b) => cmp(a, b) || a.key - b.key);
  list.forEach((row, i) => {
    row.position = i > 0 && cmp(list[i - 1], row) === 0 ? list[i - 1].position : i + 1;
  });
  return list;
}

export const driverStandings = (results: ResultFact[]) => build(results, (r) => r.driverId);
export const constructorStandings = (results: ResultFact[]) => build(results, (r) => r.teamId);
