/** Flat facts the analytics engine works on. Services load them from the database in order of season year and round. */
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
  /** Elapsed time over the driver's own completed laps. */
  totalTimeMs?: number | null;
  bestLapMs?: number | null;
  /** Finishing position the race sponsor asked for, and the game's outcome. */
  targetPosition?: number | null;
  targetMet?: boolean | null;
};

/** One driver in one stage of qualifying or of sprint qualifying, which the save calls shootout. */
export type StageFact = {
  raceId: number;
  seasonId: number;
  round: number;
  driverId: number;
  teamId: number;
  shootout: boolean;
  stage: number;
  position: number;
  lapMs: number | null;
};

export type QualifyingFact = {
  raceId: number;
  seasonId: number;
  round: number;
  driverId: number;
  teamId: number;
  position: number;
  /** Lap of the driver's last stage in milliseconds: for the pole sitter, the pole lap. */
  bestLapMs?: number | null;
};
