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
    }
  }
  return errors;
}
