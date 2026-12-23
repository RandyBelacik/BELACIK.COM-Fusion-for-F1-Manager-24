/**
 * Canonical (source-independent) data model produced by every DataSourceAdapter.
 * Adapters translate a game/dataset into this shape; the persistence layer only knows this shape.
 */
import { z } from "zod";

/** Broken entries reported per list. Reading stops there: a hostile upload must not turn into millions of messages. */
const MAX_REPORTED = 20;

/** Runs `check` over the entries and copies the problems found, up to MAX_REPORTED broken entries. */
function collect<K extends PropertyKey, V>(entries: Iterable<[K, unknown]>, schema: z.ZodType<V>, ctx: z.RefinementCtx, keep: (key: K, value: V) => void, keySchema?: z.ZodType) {
  let broken = 0;
  for (const [key, value] of entries) {
    const r = keySchema && !keySchema.safeParse(key).success ? null : schema.safeParse(value);
    if (r?.success) {
      keep(key, r.data);
      continue;
    }
    if (r) for (const i of r.error!.issues.slice(0, MAX_REPORTED)) ctx.addIssue({ code: "custom", message: i.message, path: [key, ...i.path] });
    else ctx.addIssue({ code: "custom", message: "Invalid key", path: [key] });
    if (++broken >= MAX_REPORTED) return;
  }
}

/** An array with a maximum length that is checked before its entries, unlike `z.array().max()`. */
function list<T extends z.ZodType>(item: T, max: number) {
  return z.array(z.unknown()).transform((values, ctx) => {
    const out: z.output<T>[] = [];
    if (values.length > max) ctx.addIssue({ code: "custom", message: `Too many entries (${values.length}, at most ${max})` });
    else collect(values.entries(), item as z.ZodType<z.output<T>>, ctx, (_, v) => out.push(v));
    return out;
  }) as unknown as z.ZodArray<T>;
}

/** The same for an object with arbitrary keys. */
function dict<T extends z.ZodType>(keys: z.ZodType<string>, value: T, max: number) {
  return z.record(z.string(), z.unknown()).transform((o, ctx) => {
    const out: Record<string, z.output<T>> = {};
    const entries = Object.entries(o);
    if (entries.length > max) ctx.addIssue({ code: "custom", message: `Too many entries (${entries.length}, at most ${max})` });
    else collect(entries, value as z.ZodType<z.output<T>>, ctx, (k, v) => void (out[k] = v), keys);
    return out;
  }) as unknown as z.ZodRecord<z.ZodString, T>;
}

const ref = z.string().trim().min(1).max(128);
const optText = z.string().trim().min(1).max(200).nullish();

export const canonicalDriver = z.object({
  ref,
  firstName: z.string().trim().max(100),
  lastName: z.string().trim().min(1).max(100),
  abbreviation: z.string().trim().min(2).max(4).nullish(),
  nationality: optText,
  dateOfBirth: z.iso.date().nullish(),
  racingNumber: z.number().int().min(0).max(999).nullish(),
});

export const canonicalTeam = z.object({
  ref,
  name: z.string().trim().min(1).max(120),
  nationality: optText,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullish(),
});

const lapMs = z.number().int().positive().max(10_000_000);
export const CIRCUIT_LAYOUTS = ["balanced", "downforce", "power"] as const;
export const canonicalCircuit = z.object({
  ref,
  name: z.string().trim().min(1).max(160),
  country: optText,
  raceLaps: z.number().int().positive().max(200).nullish(),
  lengthKm: z.number().positive().max(100).nullish(),
  layout: z.enum(CIRCUIT_LAYOUTS).nullish(),
  lapRecordMs: lapMs.nullish(),
  lapRecordYear: z.number().int().min(1950).max(2100).nullish(),
  firstRaceYear: z.number().int().min(1900).max(2100).nullish(),
});

const duel = z.number().int().min(0).max(10_000).nullish();

export const canonicalResult = z
  .object({
    session: z.enum(["race", "sprint"]),
    driverRef: ref,
    teamRef: ref,
    gridPosition: z.number().int().positive().max(100).nullish(),
    finishPosition: z.number().int().positive().max(100).nullish(),
    status: z.enum(["finished", "dnf", "dsq", "dns"]),
    points: z.number().min(0).max(100),
    lapsCompleted: z.number().int().min(0).max(1000).nullish(),
    fastestLap: z.boolean().default(false),
    /** The driver's own elapsed time over the laps completed. */
    totalTimeMs: z.number().int().positive().max(86_400_000).nullish(),
    bestLapMs: lapMs.nullish(),
    overtakesWon: duel,
    overtakesLost: duel,
    defencesWon: duel,
    defencesLost: duel,
    performance: z.number().int().min(0).max(3).nullish(),
    /** Sponsor target of the driver for the main race. */
    target: z.object({ position: z.number().int().min(1).max(100), level: z.enum(["hard", "medium", "easy"]), met: z.boolean() }).nullish(),
  })
  .refine((r) => (r.status === "finished") === (r.finishPosition != null), {
    message: "finishPosition must be set exactly when status is 'finished'",
  });

export const canonicalQualifying = z.object({
  driverRef: ref,
  teamRef: ref,
  position: z.number().int().positive().max(100),
  bestLapMs: lapMs.nullish(),
});

/** One driver's lap in one qualifying or sprint shootout stage. */
export const canonicalQualifyingStage = z.object({
  shootout: z.boolean(),
  stage: z.number().int().min(1).max(3),
  driverRef: ref,
  teamRef: ref,
  position: z.number().int().positive().max(100),
  lapMs: lapMs.nullish(),
  laps: z.number().int().min(0).max(1000).nullish(),
});

const temperature = z.number().min(-40).max(70).nullish();
export const canonicalConditions = z.object({
  practiceTempC: temperature,
  qualifyingTempC: temperature,
  raceTempC: temperature,
  practiceRain: z.boolean().nullish(),
  qualifyingRain: z.boolean().nullish(),
  raceRain: z.boolean().nullish(),
  safetyCars: z.number().int().min(0).max(50).nullish(),
  virtualSafetyCars: z.number().int().min(0).max(50).nullish(),
});

const scale = list(z.number().min(0).max(100), 40);
const limit = z.number().int().min(0).max(100).nullish();
export const canonicalRules = z.object({
  racePoints: scale,
  sprintPoints: scale,
  sprintAssumed: z.boolean(),
  fastestLapPoint: z.boolean(),
  polePoint: z.boolean(),
  doubleLastRace: z.boolean(),
  spendingCap: z.number().int().min(0).max(1e12).nullish(),
  engineLimit: limit,
  ersLimit: limit,
  gearboxLimit: limit,
});

// --- Extended data (optional; F1 Manager 24 provides it, other sources may not) -----------------
// Everything below describes the state of the save at `asOfDate` (contracts, ratings, finances,
// facilities, car parts) or session detail of completed races (practice, pit stops).

const money = z.number().int().min(-1e12).max(1e12);
const count = z.number().int().min(0).max(100000);

export const STAFF_ROLES = ["technical_chief", "race_engineer", "head_of_aerodynamics", "sporting_director"] as const;
export const CAREER_RECORD_SCOPES = ["before_game", "season"] as const;

export const canonicalAttribute = z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{1,40}$/), value: z.number().min(0).max(1000), max: z.number().min(0).max(1000).nullish() });

export const canonicalStaff = z.object({
  ref,
  role: z.enum(STAFF_ROLES),
  firstName: z.string().trim().max(100),
  lastName: z.string().trim().min(1).max(100),
  nationality: optText,
  dateOfBirth: z.iso.date().nullish(),
  attributes: list(canonicalAttribute, 60).default([]),
});

export const canonicalDriverProfile = z.object({
  driverRef: ref,
  marketability: z.number().min(0).max(100).nullish(),
  aggression: z.number().min(0).max(100).nullish(),
  improvability: z.number().min(0).max(100).nullish(),
  retirementAge: z.number().int().min(15).max(80).nullish(),
  retired: z.boolean().nullish(),
  superLicence: z.boolean().nullish(),
  mentality: z.number().int().min(0).max(100).nullish(),
  attributes: list(canonicalAttribute, 60).default([]),
});

export const canonicalContract = z
  .object({
    teamRef: ref,
    driverRef: ref.nullish(),
    staffRef: ref.nullish(),
    /** Position in the team as the game stores it (drivers: 1 and 2 race seats, 3 reserve). */
    positionInTeam: z.number().int().min(0).max(20),
    startDate: z.iso.date().nullish(),
    endSeason: z.number().int().min(1950).max(2100).nullish(),
    salary: money.nullish(),
    startingBonus: money.nullish(),
    raceBonus: money.nullish(),
    raceBonusTargetPosition: z.number().int().min(1).max(30).nullish(),
  })
  .refine((c) => (c.driverRef == null) !== (c.staffRef == null), { message: "a contract belongs to exactly one driver or staff member" });

const record = {
  starts: count,
  finishes: count.nullish(),
  wins: count,
  podiums: count,
  poles: count.nullish(),
  points: z.number().min(0).max(100000),
  pointsFinishes: count.nullish(),
  fastestLaps: count.nullish(),
  sprintWins: count.nullish(),
  championships: count.nullish(),
  bestChampionshipPosition: z.number().int().positive().max(100).nullish(),
  bestFinish: z.number().int().positive().max(100).nullish(),
  firstRaceYear: z.number().int().min(1950).max(2100).nullish(),
  firstWinYear: z.number().int().min(1950).max(2100).nullish(),
};
export const canonicalCareerRecord = z
  .object({
    driverRef: ref,
    scope: z.enum(CAREER_RECORD_SCOPES),
    /** 1 = Formula 1, 2 = F2, 3 = F3. */
    series: z.number().int().min(1).max(3),
    season: z.number().int().min(1950).max(2100).nullish(),
    teamRef: ref.nullish(),
    ...record,
  })
  .refine((r) => (r.scope === "season") === (r.season != null), { message: "season is set exactly for per-season records" });

export const canonicalPractice = z.object({
  session: z.number().int().min(1).max(3),
  driverRef: ref,
  teamRef: ref,
  bestLapMs: lapMs.nullish(),
  laps: count.nullish(),
  timeOnTrackS: z.number().min(0).max(100000).nullish(),
  tyreCode: z.number().int().min(0).max(20).nullish(),
});

export const PIT_STOP_STAGES = ["raise_car", "loosen_wheels", "remove_tyres", "fit_tyres", "tighten_wheels", "lower_car", "release_car", "wing_replacement", "wing_adjustment"] as const;
export const canonicalPitStop = z.object({
  driverRef: ref,
  teamRef: ref,
  stop: z.number().int().positive().max(20),
  lap: z.number().int().min(0).max(200).nullish(),
  durationMs: z.number().int().min(0).max(600_000),
  incidentDelayMs: z.number().int().min(0).max(600_000),
  stages: list(z.object({ stage: z.enum(PIT_STOP_STAGES), durationMs: z.number().int().min(0).max(600_000) }), 20).default([]),
});

export const canonicalPitStopAward = z.object({
  teamRef: ref,
  driverRef: ref.nullish(),
  position: z.number().int().positive().max(30),
  timeMs: z.number().int().positive().max(600_000).nullish(),
  points: z.number().min(0).max(100),
});

export const canonicalTeamFinance = z.object({ teamRef: ref, balance: money, /** Dated states: cash booked in the state's own ledger since `ledgerFrom`. */ ledger: money.nullish() });
export const canonicalTransaction = z.object({
  teamRef: ref,
  date: z.iso.date(),
  amount: money,
  category: z.string().regex(/^[a-z][a-z0-9_]{1,40}$/),
  affectsCostCap: z.boolean().nullish(),
});
export const canonicalFacility = z.object({
  teamRef: ref,
  facility: z.string().trim().min(1).max(80),
  level: z.number().int().min(0).max(20),
  condition: z.number().min(0).max(1).nullish(),
});
export const canonicalPartDesign = z.object({
  ref,
  teamRef: ref,
  partType: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/),
  designNumber: z.number().int().min(0).max(1000),
  createdDate: z.iso.date().nullish(),
  completedDate: z.iso.date().nullish(),
  designCost: money.nullish(),
  buildCost: money.nullish(),
  fitted: z.number().int().min(0).max(10),
  progress: z.number().min(0).max(1).nullish(),
  stats: list(z.object({ stat: z.string().regex(/^[a-z][a-z0-9_]{1,40}$/), value: z.number(), unitValue: z.number().nullish() }), 60).default([]),
});

const key = z.string().regex(/^[a-z][a-z0-9_]{1,40}$/);
const seasonYear = z.number().int().min(1950).max(2100);
export const canonicalBudget = z.object({
  teamRef: ref,
  season: seasonYear,
  openingBalance: money,
  income: money,
  spending: money,
  /** category -> [allocated, used] */
  categories: dict(key, z.tuple([money, money]), 40),
});
export const OBJECTIVE_OUTCOMES = ["ongoing", "complete", "failed", "critically_failed"] as const;
export const canonicalObjective = z.object({ teamRef: ref, season: seasonYear, targetPosition: z.number().int().min(1).max(30), outcome: z.enum(OBJECTIVE_OUTCOMES).nullish() });
const car = z.number().int().min(1).max(2);
export const canonicalCarPart = z.object({ teamRef: ref, car, partType: key, designRef: ref.nullish(), condition: z.number().min(0).max(1).nullish(), fault: z.enum(["minor", "major", "total"]).nullish() });
export const canonicalExpertise = z.object({ teamRef: ref, partType: key, stat: key, value: z.number().min(-1e6).max(1e6), seasonStart: z.number().min(-1e6).max(1e6) });
export const canonicalPitCrew = z.object({ teamRef: ref, attribute: key, value: z.number().min(0).max(1000), monthStart: z.number().min(0).max(1000).nullish() });
export const canonicalFacilityEvent = z.object({ teamRef: ref, facility: z.string().trim().min(1).max(80), level: z.number().int().min(0).max(20), completedDate: z.iso.date() });
export const canonicalPowertrain = z.object({ teamRef: ref, car, engines: z.number().int().min(0).max(100), ers: z.number().int().min(0).max(100), gearboxes: z.number().int().min(0).max(100) });

const total = z.number().int().min(0).max(100_000).nullish();
const personName = z.string().trim().min(1).max(160);
/**
 * What the save holds from before the career. It stays apart from the career: people of that time need not be in it, so
 * every row carries its own name, and the reference to a driver of the career only when there is one.
 */
export const canonicalBefore = z.object({
  /** Final championship tables. */
  finals: list(z.object({ season: seasonYear, table: z.enum(["driver", "constructor"]), ref, name: personName, driverRef: ref.nullish(), teamRef: ref.nullish(), position: z.number().int().min(1).max(200), points: z.number().min(0).max(5000), engine: optText }), 5000).default([]),
  races: list(
    z.object({
      season: seasonYear, ref, name: z.string().trim().min(1).max(160), raceDate: z.iso.date().nullish(), circuitRef: ref.nullish(),
      results: list(z.object({ ref, name: personName, driverRef: ref.nullish(), teamRef: ref.nullish(), position: z.number().int().min(1).max(60), grid: z.number().int().min(1).max(60).nullish(), points: z.number().min(0).max(100).nullish(), retired: z.boolean() }), 60),
    }),
    2000,
  ).default([]),
  /** Totals of a constructor up to the game's start. */
  teams: list(
    z.object({ teamRef: ref, seasonsEntered: total, starts: total, wins: total, podiums: total, poles: total, fastestLaps: total, points: total, driverTitles: total, constructorTitles: total, firstRaceYear: seasonYear.nullish(), firstWinYear: seasonYear.nullish(), lastWinYear: seasonYear.nullish() }),
    200,
  ).default([]),
});
export type CanonicalBefore = z.infer<typeof canonicalBefore>;

export const canonicalExtras = z.object({
  asOfDate: z.iso.date().nullish(),
  playerTeamRef: ref.nullish(),
  driverProfiles: list(canonicalDriverProfile, 5000).default([]),
  staff: list(canonicalStaff, 5000).default([]),
  contracts: list(canonicalContract, 10000).default([]),
  careerRecords: list(canonicalCareerRecord, 20000).default([]),
  teamFinances: list(canonicalTeamFinance, 200).default([]),
  transactions: list(canonicalTransaction, 60000).default([]),
  facilities: list(canonicalFacility, 5000).default([]),
  partDesigns: list(canonicalPartDesign, 10000).default([]),
  budgets: list(canonicalBudget, 2000).default([]),
  objectives: list(canonicalObjective, 2000).default([]),
  carParts: list(canonicalCarPart, 5000).default([]),
  expertise: list(canonicalExpertise, 10000).default([]),
  pitCrews: list(canonicalPitCrew, 2000).default([]),
  facilityHistory: list(canonicalFacilityEvent, 10000).default([]),
  before: canonicalBefore.nullish(),
});
export type CanonicalExtras = z.infer<typeof canonicalExtras>;

export const canonicalRace = z.object({
  ref,
  round: z.number().int().positive().max(100),
  name: z.string().trim().min(1).max(160),
  country: optText,
  circuitRef: ref.nullish(),
  raceDate: z.iso.date().nullish(),
  hasSprint: z.boolean(),
  completed: z.boolean(),
  results: list(canonicalResult, 120),
  qualifying: list(canonicalQualifying, 60),
  practice: list(canonicalPractice, 300).default([]),
  pitStops: list(canonicalPitStop, 600).default([]),
  pitStopAwards: list(canonicalPitStopAward, 60).default([]),
  stages: list(canonicalQualifyingStage, 400).default([]),
  powertrain: list(canonicalPowertrain, 60).default([]),
  conditions: canonicalConditions.nullish(),
});

export const canonicalSeason = z.object({
  year: z.number().int().min(1950).max(2100),
  status: z.enum(["in_progress", "completed", "unknown"]),
  rules: canonicalRules.nullish(),
  boardConfidence: z.number().int().min(0).max(100).nullish(),
  races: list(canonicalRace, 60),
});

// --- Dated states and the description of the file -----------------------------------------------------------

const identifier = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/);
const hash = z.string().regex(/^[0-9a-f]{8}$/);
const rowCount = z.number().int().min(0).max(100_000_000);

/** One career state found in the file. Holds only facts the game overwrites; points are derived from results. */
export const canonicalState = z.object({
  asOfDate: z.iso.date(),
  season: seasonYear,
  completedRounds: z.number().int().min(0).max(60),
  primary: z.boolean(),
  databaseMd5: z.string().regex(/^[0-9a-f]{32}$/).nullish(),
  playerTeamRef: ref.nullish(),
  driverProfiles: list(canonicalDriverProfile, 3000),
  contracts: list(canonicalContract, 3000),
  /** First day of the ledger the game kept in this state. */
  ledgerFrom: z.iso.date().nullish(),
  teamFinances: list(canonicalTeamFinance, 100),
  facilities: list(canonicalFacility, 5000),
  tableHashes: dict(identifier, z.tuple([rowCount, hash]), 600).default({}),
});
export type CanonicalState = z.infer<typeof canonicalState>;

const profileColumn = z.tuple([identifier, z.string().max(64), z.number().int().min(0).max(64), rowCount, rowCount, z.number().nullable(), z.number().nullable()]);
/** [table, rows, hash, [[column, type, primary key position, non-null, distinct, min, max], …]] */
export const canonicalProfile = list(z.tuple([identifier, rowCount, hash, list(profileColumn, 400)]), 600);
export type CompactProfile = z.infer<typeof canonicalProfile>;

export const canonicalReport = z.object({
  gameVersion: z.string().regex(/^[0-9.]{1,20}$/).nullish(),
  editedByTool: z.boolean().nullish(),
  durationMs: z.number().int().min(0).max(3_600_000).nullish(),
  missing: list(z.string().max(140), 200).default([]),
  checks: list(z.object({ label: z.string().max(120), passed: z.boolean(), detail: z.string().max(400) }), 100).default([]),
});

export const canonicalDataset = z.object({
  source: z.object({
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,62}$/),
    name: z.string().trim().min(1).max(120),
    game: z.string().regex(/^[a-z0-9_-]{2,32}$/),
    kind: z.enum(["game_save", "dataset", "dev_fixture"]),
    /** The save's own career id; the same in every save of a career. */
    careerGuid: z.string().regex(/^[0-9A-F]{32}$/).nullish(),
    /** "<seed>:<first game day>": weaker identity, used when the file has no id. */
    careerFingerprint: z.string().regex(/^\d{1,12}:\d{1,8}$/).nullish(),
    /** The user typed the name; otherwise a re-import keeps the career's existing name. */
    named: z.boolean().optional(),
  }),
  drivers: list(canonicalDriver, 5000),
  teams: list(canonicalTeam, 200),
  circuits: list(canonicalCircuit, 200),
  seasons: list(canonicalSeason, 80),
  extras: canonicalExtras.nullish(),
  states: list(canonicalState, 8).default([]),
  profile: canonicalProfile.nullish(),
  report: canonicalReport.nullish(),
  /** Non-fatal notes from the adapter (e.g. unmapped fields), surfaced in the import summary. */
  warnings: list(z.string().max(1000), 200).default([]),
});

export type CanonicalDataset = z.infer<typeof canonicalDataset>;
export type CanonicalDatasetInput = z.input<typeof canonicalDataset>;
export type CanonicalRace = z.infer<typeof canonicalRace>;
export type CanonicalResult = z.infer<typeof canonicalResult>;

/**
 * Relational checks that a per-object schema cannot express. Returns a list of problems;
 * an empty list means the dataset is internally consistent.
 */
export function findConsistencyErrors(ds: CanonicalDataset): string[] {
  const errors: string[] = [];
  const dupes = (label: string, keys: string[]) => {
    const seen = new Set<string>();
    for (const k of keys) {
      if (seen.has(k)) errors.push(`Duplicate ${label}: ${k}`);
      seen.add(k);
    }
  };
  dupes("driver ref", ds.drivers.map((d) => d.ref));
  dupes("team ref", ds.teams.map((t) => t.ref));
  dupes("circuit ref", ds.circuits.map((c) => c.ref));
  dupes("season year", ds.seasons.map((s) => String(s.year)));

  const driverRefs = new Set(ds.drivers.map((d) => d.ref));
  const teamRefs = new Set(ds.teams.map((t) => t.ref));
  const circuitRefs = new Set(ds.circuits.map((c) => c.ref));

  for (const season of ds.seasons) {
    dupes(`round in ${season.year}`, season.races.map((r) => String(r.round)));
    dupes(`race ref in ${season.year}`, season.races.map((r) => r.ref));
    for (const race of season.races) {
      const where = `${season.year} R${race.round}`;
      if (race.circuitRef && !circuitRefs.has(race.circuitRef)) errors.push(`${where}: unknown circuit ${race.circuitRef}`);
      for (const session of ["race", "sprint"] as const) {
        const rows = race.results.filter((r) => r.session === session);
        if (session === "sprint" && rows.length > 0 && !race.hasSprint) errors.push(`${where}: sprint results but hasSprint is false`);
        dupes(`${where} ${session} driver`, rows.map((r) => r.driverRef));
        dupes(`${where} ${session} position`, rows.filter((r) => r.finishPosition != null).map((r) => String(r.finishPosition)));
        dupes(`${where} ${session} grid`, rows.filter((r) => r.gridPosition != null).map((r) => String(r.gridPosition)));
      }
      dupes(`${where} qualifying driver`, race.qualifying.map((q) => q.driverRef));
      dupes(`${where} qualifying position`, race.qualifying.map((q) => String(q.position)));
      for (const r of [...race.results, ...race.qualifying]) {
        if (!driverRefs.has(r.driverRef)) errors.push(`${where}: unknown driver ${r.driverRef}`);
        if (!teamRefs.has(r.teamRef)) errors.push(`${where}: unknown team ${r.teamRef}`);
      }
      if (!race.completed && race.results.length > 0) errors.push(`${where}: results present for a race not marked completed`);
      dupes(`${where} practice entry`, race.practice.map((p) => `${p.session}|${p.driverRef}`));
      dupes(`${where} pit stop`, race.pitStops.map((p) => `${p.driverRef}|${p.stop}`));
      dupes(`${where} pit stop award position`, race.pitStopAwards.map((p) => String(p.position)));
      dupes(`${where} qualifying stage entry`, race.stages.map((q) => `${q.shootout}|${q.stage}|${q.driverRef}`));
      dupes(`${where} power unit entry`, race.powertrain.map((p) => `${p.teamRef}|${p.car}`));
      for (const p of race.powertrain) if (!teamRefs.has(p.teamRef)) errors.push(`${where}: unknown team ${p.teamRef}`);
      for (const r of [...race.practice, ...race.pitStops, ...race.stages]) {
        if (!driverRefs.has(r.driverRef)) errors.push(`${where}: unknown driver ${r.driverRef}`);
        if (!teamRefs.has(r.teamRef)) errors.push(`${where}: unknown team ${r.teamRef}`);
      }
      for (const a of race.pitStopAwards) {
        if (!teamRefs.has(a.teamRef)) errors.push(`${where}: unknown team ${a.teamRef}`);
        if (a.driverRef && !driverRefs.has(a.driverRef)) errors.push(`${where}: unknown driver ${a.driverRef}`);
      }
    }
  }
  if (ds.extras) errors.push(...findExtrasErrors(ds.extras, driverRefs, teamRefs, dupes));
  dupes("state", ds.states.map((s) => `${s.asOfDate}|${s.completedRounds}`));
  if (ds.states.length && ds.states.filter((s) => s.primary).length !== 1) errors.push("exactly one state must be the current one");
  for (const s of ds.states) {
    dupes(`${s.asOfDate} driver`, s.driverProfiles.map((p) => p.driverRef));
    dupes(`${s.asOfDate} contract`, s.contracts.map((c) => `${c.driverRef}`));
    dupes(`${s.asOfDate} team`, s.teamFinances.map((f) => f.teamRef));
    dupes(`${s.asOfDate} facility`, s.facilities.map((f) => `${f.teamRef}|${f.facility}`));
    for (const r of [...s.driverProfiles, ...s.contracts]) if (!r.driverRef || !driverRefs.has(r.driverRef)) errors.push(`${s.asOfDate}: unknown driver ${r.driverRef}`);
    for (const r of [...s.contracts, ...s.teamFinances, ...s.facilities]) if (!teamRefs.has(r.teamRef)) errors.push(`${s.asOfDate}: unknown team ${r.teamRef}`);
    if (s.playerTeamRef && !teamRefs.has(s.playerTeamRef)) errors.push(`${s.asOfDate}: unknown team ${s.playerTeamRef}`);
  }
  return errors;
}

function findExtrasErrors(x: CanonicalExtras, driverRefs: Set<string>, teamRefs: Set<string>, dupes: (label: string, keys: string[]) => void): string[] {
  const errors: string[] = [];
  const staffRefs = new Set(x.staff.map((s) => s.ref));
  const driver = (ref: string | null | undefined, what: string) => ref != null && !driverRefs.has(ref) && errors.push(`${what}: unknown driver ${ref}`);
  const team = (ref: string | null | undefined, what: string) => ref != null && !teamRefs.has(ref) && errors.push(`${what}: unknown team ${ref}`);
  if (x.playerTeamRef) team(x.playerTeamRef, "player team");
  dupes("staff ref", x.staff.map((s) => s.ref));
  dupes("driver profile", x.driverProfiles.map((p) => p.driverRef));
  for (const p of x.driverProfiles) {
    driver(p.driverRef, "driver profile");
    dupes(`driver ${p.driverRef} attribute`, p.attributes.map((a) => a.key));
  }
  for (const s of x.staff) dupes(`staff ${s.ref} attribute`, s.attributes.map((a) => a.key));
  dupes("contract holder", x.contracts.map((c) => (c.driverRef ? `d:${c.driverRef}` : `s:${c.staffRef}`)));
  for (const c of x.contracts) {
    team(c.teamRef, "contract");
    driver(c.driverRef, "contract");
    if (c.staffRef && !staffRefs.has(c.staffRef)) errors.push(`contract: unknown staff ${c.staffRef}`);
  }
  // A driver who changed teams during a season has one per-season record per team.
  dupes("career record", x.careerRecords.map((r) => `${r.driverRef}|${r.scope}|${r.series}|${r.season ?? ""}|${r.teamRef ?? ""}`));
  for (const r of x.careerRecords) {
    driver(r.driverRef, "career record");
    team(r.teamRef, "career record");
    if (r.wins > r.starts || r.podiums > r.starts) errors.push(`career record ${r.driverRef}: wins/podiums exceed starts`);
  }
  dupes("team finance", x.teamFinances.map((f) => f.teamRef));
  for (const f of x.teamFinances) team(f.teamRef, "finance");
  for (const t of x.transactions) team(t.teamRef, "transaction");
  dupes("facility", x.facilities.map((f) => `${f.teamRef}|${f.facility}`));
  for (const f of x.facilities) team(f.teamRef, "facility");
  dupes("part design ref", x.partDesigns.map((d) => d.ref));
  for (const d of x.partDesigns) {
    team(d.teamRef, "part design");
    dupes(`part design ${d.ref} stat`, d.stats.map((s) => s.stat));
  }
  const designRefs = new Set(x.partDesigns.map((d) => d.ref));
  dupes("budget", x.budgets.map((b) => `${b.teamRef}|${b.season}`));
  dupes("objective", x.objectives.map((o) => `${o.teamRef}|${o.season}`));
  dupes("car part", x.carParts.map((p) => `${p.teamRef}|${p.car}|${p.partType}`));
  dupes("expertise", x.expertise.map((e) => `${e.teamRef}|${e.partType}|${e.stat}`));
  dupes("pit crew attribute", x.pitCrews.map((p) => `${p.teamRef}|${p.attribute}`));
  dupes("facility event", x.facilityHistory.map((f) => `${f.teamRef}|${f.facility}|${f.level}|${f.completedDate}`));
  for (const r of [...x.budgets, ...x.objectives, ...x.carParts, ...x.expertise, ...x.pitCrews, ...x.facilityHistory]) team(r.teamRef, "team record");
  if (x.before) {
    const b = x.before;
    dupes("final table", b.finals.map((f) => `${f.season}|${f.table}|${f.ref}`));
    dupes("earlier race", b.races.map((r) => `${r.season}|${r.ref}`));
    dupes("team totals", b.teams.map((t) => t.teamRef));
    for (const r of b.races) dupes(`earlier race ${r.ref} driver`, r.results.map((y) => y.ref));
    for (const r of [...b.finals, ...b.races.flatMap((y) => y.results)]) {
      driver(r.driverRef, "before the career");
      team(r.teamRef, "before the career");
    }
    for (const t of b.teams) team(t.teamRef, "team totals");
  }
  for (const p of x.carParts) if (p.designRef && !designRefs.has(p.designRef)) errors.push(`car part: unknown design ${p.designRef}`);
  return errors;
}
