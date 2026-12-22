import type { QualifyingFact, ResultFact } from "@/lib/analytics";

/** Builds a main-race result; `pos` null means DNF unless status given. */
export function res(p: Partial<ResultFact> & { driverId: number; round: number; pos: number | null }): ResultFact {
  const status = p.status ?? (p.pos == null ? "dnf" : "finished");
  return {
    raceId: p.raceId ?? p.round,
    seasonId: p.seasonId ?? 1,
    round: p.round,
    session: p.session ?? "race",
    driverId: p.driverId,
    teamId: p.teamId ?? 100 + Math.ceil(p.driverId / 2),
    gridPosition: p.gridPosition ?? null,
    finishPosition: status === "finished" ? p.pos : null,
    status,
    points: p.points ?? 0,
    fastestLap: p.fastestLap ?? false,
    totalTimeMs: p.totalTimeMs,
    lapsCompleted: p.lapsCompleted,
    bestLapMs: p.bestLapMs,
    targetPosition: p.targetPosition,
    targetMet: p.targetMet,
  };
}

export function quali(driverId: number, round: number, position: number, teamId?: number): QualifyingFact {
  return { raceId: round, seasonId: 1, round, driverId, teamId: teamId ?? 100 + Math.ceil(driverId / 2), position };
}

