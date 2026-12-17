/**
 * Constructor metrics. A team's numbers use the results where the driver represented that team
 * in that session (historical affiliation), never the driver's current team.
 *
 * raceWeekends    distinct main races in which the team had at least one entry.
 * points          all points scored by the team's entries (main race + sprint).
 * pointsPerRace   points / raceWeekends.
 * wins / podiums  classified main-race finishes of 1 / 1–3 by any of its drivers.
 * oneTwos         main races where the team's cars finished 1st and 2nd.
 * avgFinish       mean classified main-race finishing position across its entries.
 * driverContribution share of team points per driver (sums to 1 when points > 0).
 */
import { round1 } from "./driver-stats";
import type { ResultFact } from "./types";

export type TeamStats = {
  teamId: number;
  raceWeekends: number;
  entries: number;
  points: number;
  pointsPerRace: number | null;
  wins: number;
  podiums: number;
  oneTwos: number;
  avgFinish: number | null;
  dnfs: number;
  driverContribution: { driverId: number; points: number; share: number | null }[];
};

export function computeTeamStats(teamId: number, results: ResultFact[]): TeamStats {
  const mine = results.filter((r) => r.teamId === teamId);
  const main = mine.filter((r) => r.session === "race");
  const finishes = main.filter((r) => r.status === "finished" && r.finishPosition != null).map((r) => r.finishPosition as number);
  const weekends = new Set(main.map((r) => r.raceId));
  const points = round1(mine.reduce((a, r) => a + r.points, 0));

  let oneTwos = 0;
  for (const raceId of weekends) {
    const pos = new Set(main.filter((r) => r.raceId === raceId).map((r) => r.finishPosition));
    if (pos.has(1) && pos.has(2)) oneTwos++;
  }

  const byDriver = new Map<number, number>();
  for (const r of mine) byDriver.set(r.driverId, (byDriver.get(r.driverId) ?? 0) + r.points);
  const driverContribution = [...byDriver.entries()]
    .map(([driverId, p]) => ({ driverId, points: round1(p), share: points > 0 ? p / points : null }))
    .sort((a, b) => b.points - a.points);

  return {
    teamId,
    raceWeekends: weekends.size,
    entries: main.length,
    points,
    pointsPerRace: weekends.size ? points / weekends.size : null,
    wins: finishes.filter((p) => p === 1).length,
    podiums: finishes.filter((p) => p <= 3).length,
    oneTwos,
    avgFinish: finishes.length ? finishes.reduce((a, b) => a + b, 0) / finishes.length : null,
    dnfs: main.filter((r) => r.status === "dnf").length,
    driverContribution,
  };
}
