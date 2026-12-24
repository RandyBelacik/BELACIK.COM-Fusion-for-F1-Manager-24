/**
 * Championship standings derived from results.
 *
 * Order: total points (desc), then countback on main-race finishing positions: most wins, then most
 * 2nd places, and so on (the FIA tie-break principle). Entrants still level after countback share a
 * position and are ordered by id for a stable display.
 */
import { round1 } from "./statistics";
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

/**
 * Movement in the standings since the previous round with results: position before the latest round − position
 * after it (positive = climbed). Both tables use the full standings rules above (points, then countback), so the
 * arrows always agree with the table. "new" = no result before the latest round. Empty map with fewer than two
 * rounds, because there is nothing to compare with.
 */
export function standingsMovement(
  results: ResultFact[],
  standings: (results: ResultFact[]) => StandingRow[],
): Map<number, number | "new"> {
  const rounds = [...new Set(results.map((r) => r.round))].sort((a, b) => a - b);
  const out = new Map<number, number | "new">();
  if (rounds.length < 2) return out;
  const latest = rounds[rounds.length - 1];
  const before = new Map(standings(results.filter((r) => r.round < latest)).map((s) => [s.key, s.position]));
  for (const s of standings(results)) {
    const prev = before.get(s.key);
    out.set(s.key, prev === undefined ? "new" : prev - s.position);
  }
  return out;
}

/** After every round: the points of one driver minus those of the best of the others. Below zero while someone else leads. */
export const leadByRound = (key: number, results: ResultFact[]): number[] =>
  [...new Set(results.map((r) => r.round))].sort((a, b) => a - b).map((round) => {
    const table = driverStandings(results.filter((r) => r.round <= round));
    return (table.find((x) => x.key === key)?.points ?? 0) - Math.max(0, ...table.filter((x) => x.key !== key).map((x) => x.points));
  });
