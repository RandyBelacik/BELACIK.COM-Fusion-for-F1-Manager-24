/**
 * Canonical (source-independent) data model produced by every DataSourceAdapter.
 * Adapters translate a game/dataset into this shape; the persistence layer only knows this shape.
 */
import { z } from "zod";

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

export const canonicalCircuit = z.object({ ref, name: z.string().trim().min(1).max(160), country: optText });

export const canonicalResult = z
  .object({
    session: z.enum(["race", "sprint"]),
    driverRef: ref,
    teamRef: ref,
    gridPosition: z.number().int().positive().nullish(),
    finishPosition: z.number().int().positive().nullish(),
    status: z.enum(["finished", "dnf", "dsq", "dns"]),
    points: z.number().min(0).max(100),
    lapsCompleted: z.number().int().min(0).nullish(),
    fastestLap: z.boolean().default(false),
  })
  .refine((r) => (r.status === "finished") === (r.finishPosition != null), {
    message: "finishPosition must be set exactly when status is 'finished'",
  });

export const canonicalQualifying = z.object({
  driverRef: ref,
  teamRef: ref,
  position: z.number().int().positive(),
  bestLapMs: z.number().int().positive().nullish(),
});

// --- Extended data (optional; F1 Manager 24 provides it, other sources may not) -----------------
// Everything below describes the state of the save at `asOfDate` (contracts, ratings, finances,
// facilities, car parts) or session detail of completed races (practice, pit stops).

const money = z.number().int().min(-1e12).max(1e12);
const count = z.number().int().min(0).max(100000);
const ms = z.number().int().positive().max(10_000_000);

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
  attributes: z.array(canonicalAttribute).default([]),
});

export const canonicalDriverProfile = z.object({
  driverRef: ref,
  marketability: z.number().min(0).max(100).nullish(),
  aggression: z.number().min(0).max(100).nullish(),
  improvability: z.number().min(0).max(100).nullish(),
  retirementAge: z.number().int().min(15).max(80).nullish(),
  retired: z.boolean().nullish(),
  superLicence: z.boolean().nullish(),
  attributes: z.array(canonicalAttribute).default([]),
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
  bestLapMs: ms.nullish(),
  laps: count.nullish(),
  timeOnTrackS: z.number().min(0).max(100000).nullish(),
});

export const PIT_STOP_STAGES = ["raise_car", "loosen_wheels", "remove_tyres", "fit_tyres", "tighten_wheels", "lower_car", "release_car", "wing_replacement", "wing_adjustment"] as const;
export const canonicalPitStop = z.object({
  driverRef: ref,
  teamRef: ref,
  stop: z.number().int().positive().max(20),
  lap: z.number().int().min(0).max(200).nullish(),
  durationMs: z.number().int().min(0).max(600_000),
  incidentDelayMs: z.number().int().min(0).max(600_000),
  stages: z.array(z.object({ stage: z.enum(PIT_STOP_STAGES), durationMs: z.number().int().min(0).max(600_000) })).default([]),
});

export const canonicalPitStopAward = z.object({
  teamRef: ref,
  driverRef: ref.nullish(),
  position: z.number().int().positive().max(30),
  timeMs: z.number().int().positive().max(600_000).nullish(),
  points: z.number().min(0).max(100),
});

export const canonicalTeamFinance = z.object({ teamRef: ref, balance: money });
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
  stats: z.array(z.object({ stat: z.string().regex(/^[a-z][a-z0-9_]{1,40}$/), value: z.number(), unitValue: z.number().nullish() })).default([]),
});

export const canonicalExtras = z.object({
  asOfDate: z.iso.date().nullish(),
  playerTeamRef: ref.nullish(),
  driverProfiles: z.array(canonicalDriverProfile).default([]),
  staff: z.array(canonicalStaff).default([]),
  contracts: z.array(canonicalContract).default([]),
  careerRecords: z.array(canonicalCareerRecord).default([]),
  teamFinances: z.array(canonicalTeamFinance).default([]),
  transactions: z.array(canonicalTransaction).default([]),
  facilities: z.array(canonicalFacility).default([]),
  partDesigns: z.array(canonicalPartDesign).default([]),
});
export type CanonicalExtras = z.infer<typeof canonicalExtras>;

export const canonicalRace = z.object({
  ref,
  round: z.number().int().positive(),
  name: z.string().trim().min(1).max(160),
  country: optText,
  circuitRef: ref.nullish(),
  raceDate: z.iso.date().nullish(),
  hasSprint: z.boolean(),
  completed: z.boolean(),
  results: z.array(canonicalResult),
  qualifying: z.array(canonicalQualifying),
  practice: z.array(canonicalPractice).default([]),
  pitStops: z.array(canonicalPitStop).default([]),
  pitStopAwards: z.array(canonicalPitStopAward).default([]),
});

export const canonicalSeason = z.object({
  year: z.number().int().min(1950).max(2100),
  status: z.enum(["in_progress", "completed", "unknown"]),
  races: z.array(canonicalRace),
});

export const canonicalDataset = z.object({
  source: z.object({
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,62}$/),
    name: z.string().trim().min(1).max(120),
    game: z.string().regex(/^[a-z0-9_-]{2,32}$/),
    kind: z.enum(["game_save", "dataset", "dev_fixture"]),
  }),
  drivers: z.array(canonicalDriver),
  teams: z.array(canonicalTeam),
  circuits: z.array(canonicalCircuit),
  seasons: z.array(canonicalSeason),
  extras: canonicalExtras.nullish(),
  /** Non-fatal notes from the adapter (e.g. unmapped fields), surfaced in the import summary. */
  warnings: z.array(z.string()).default([]),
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
      for (const r of [...race.practice, ...race.pitStops]) {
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
  return errors;
}
