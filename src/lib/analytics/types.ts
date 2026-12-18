/** Flat facts the analytics engine works on. Services load these from the database. */
export type SessionType = "race" | "sprint";
export type ResultStatus = "finished" | "dnf" | "dsq" | "dns";

export type ResultFact = {
  raceId: number;
  seasonId: number;
  round: number;
  session: SessionType;
  driverId: number;
  teamId: number;
  gridPosition: number | null;
  finishPosition: number | null;
  status: ResultStatus;
  points: number;
  fastestLap: boolean;
  /** Laps completed, when the save records it. */
  lapsCompleted?: number | null;
};

export type QualifyingFact = {
  raceId: number;
  seasonId: number;
  round: number;
  driverId: number;
  teamId: number;
  position: number;
  /** Best qualifying lap in milliseconds, when the save records one. */
  bestLapMs?: number | null;
};
