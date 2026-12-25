/**
 * Read-side data access. UI components call these functions; they never query the database
 * directly. All functions are server-only, and every query is limited to the visitor's workspace:
 * ids in URLs are guessable integers, so lookups by id are scoped too (another workspace's id
 * simply is not found).
 */
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, asc, desc, eq, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import { getCurrentWorkspace } from "@/lib/workspace";
import type { SealRace } from "@/lib/seal";
import type { StoredProfile } from "@/ingestion/registry/coverage";
import { circuits, dataSources, drivers, importProfiles, imports, qualifyingResults, qualifyingStages, raceResults, races, seasons, type SeasonRulesJson, sourceSnapshots, teams } from "@/db/schema";
import type { QualifyingFact, ResultFact, StageFact } from "@/lib/analytics";
import { careerView, OLD_COOKIE, parseSeasonId, parseView, usualOf, VIEW_COOKIE } from "@/lib/context";
import { asNamed, chosenTracks, circuitNamed } from "./tracks";

/** Database handle plus subqueries for "sources/seasons/races of the current workspace". */
export async function scoped() {
  const [db, ws] = await Promise.all([getDb(), getCurrentWorkspace()]);
  const workspaceId = ws?.id ?? -1; // no workspace yet: matches nothing
  const sourceIds = db.select({ id: dataSources.id }).from(dataSources).where(eq(dataSources.workspaceId, workspaceId));
  const seasonIds = db.select({ id: seasons.id }).from(seasons).where(inArray(seasons.sourceId, sourceIds));
  const raceIds = db.select({ id: races.id }).from(races).where(inArray(races.seasonId, seasonIds));
  return { db, workspaceId, sourceIds, seasonIds, raceIds };
}

export type DriverRow = typeof drivers.$inferSelect;
export type TeamRow = typeof teams.$inferSelect;

export const listSources = cache(async () => {
  const { db, workspaceId } = await scoped();
  return db.select().from(dataSources).where(eq(dataSources.workspaceId, workspaceId)).orderBy(asc(dataSources.name));
});

/** The careers of the workspace with the date they stand at, the newest state first. The demo is one of them. */
export async function listComparable(): Promise<{ id: number; name: string; asOf: string | null; demo: boolean }[]> {
  const { db, workspaceId } = await scoped();
  const rows = await db
    .select({ id: dataSources.id, name: dataSources.name, kind: dataSources.kind, asOf: sourceSnapshots.asOfDate })
    .from(dataSources)
    .leftJoin(sourceSnapshots, eq(sourceSnapshots.sourceId, dataSources.id))
    .where(eq(dataSources.workspaceId, workspaceId))
    .orderBy(asc(dataSources.name), asc(dataSources.id));
  return rows.map(({ kind, name, ...r }) => ({ ...r, name: name.replace(/^F1 Manager 24 · /, ""), demo: kind === "dev_fixture" }));
}

export type SeasonSummary = {
  id: number;
  year: number;
  status: "in_progress" | "completed" | "unknown";
  sourceId: number;
  sourceName: string;
  sourceKind: "game_save" | "dataset" | "dev_fixture";
  totalRaces: number;
  completedRaces: number;
  lastImportId: number | null;
  /** Sporting rules stored in a save of this season. */
  rules: SeasonRulesJson | null;
  /** The board's confidence in the player, 0-100. */
  boardConfidence: number | null;
};

/** Cached per request: the shell and the page both need it. */
export const listSeasons = cache(async (): Promise<SeasonSummary[]> => {
  const { db, workspaceId } = await scoped();
  const rows = await db
    .select({
      id: seasons.id,
      year: seasons.year,
      status: seasons.status,
      sourceId: seasons.sourceId,
      sourceName: dataSources.name,
      sourceKind: dataSources.kind,
      lastImportId: seasons.lastImportId,
      rules: seasons.rules,
      boardConfidence: seasons.boardConfidence,
      totalRaces: sql<number>`count(${races.id})::int`,
      completedRaces: sql<number>`count(${races.id}) filter (where ${races.completed})::int`,
    })
    .from(seasons)
    .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
    .leftJoin(races, eq(races.seasonId, seasons.id))
    .where(eq(dataSources.workspaceId, workspaceId))
    .groupBy(seasons.id, dataSources.id)
    .orderBy(desc(seasons.year), asc(dataSources.name));
  return rows;
});

/** Who won every main race of each career of the workspace, for its seal. Cached per request: the header and the page both show it. */
export const listSeals = cache(async (): Promise<Map<number, SealRace[]>> => {
  const { db, workspaceId } = await scoped();
  const rows = await db
    .select({ source: seasons.sourceId, year: seasons.year, round: races.round, won: raceResults.driverId, color: teams.color })
    .from(races)
    .innerJoin(seasons, eq(seasons.id, races.seasonId))
    .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
    .leftJoin(raceResults, and(eq(raceResults.raceId, races.id), eq(raceResults.session, "race"), eq(raceResults.finishPosition, 1)))
    .leftJoin(teams, eq(teams.id, raceResults.teamId))
    .where(eq(dataSources.workspaceId, workspaceId))
    .orderBy(asc(seasons.year), asc(races.round));
  return new Map([...Map.groupBy(rows, (r) => r.source)].map(([id, l]) => [id, l.map(({ year, round, won, color }) => ({ year, round, won, color }))]));
});

/** The season shown when the visitor has not chosen one: most recently imported, then most recent year. */
/** The newest season of the last import that has a finished race: a season that has only just begun shows empty pages. */
export function pickDefaultSeason(list: SeasonSummary[]): SeasonSummary | undefined {
  return [...list].sort((a, b) => (b.lastImportId ?? 0) - (a.lastImportId ?? 0) || Number(b.completedRaces > 0) - Number(a.completedRaces > 0) || b.year - a.year)[0];
}

export type InView = {
  /** The season chosen, or the newest with a race of the career in view. */
  season?: SeasonSummary;
  /** The page shows the entire career: it is asked for or usual there, and there is more than one season with a race. */
  whole: boolean;
  /** Seasons of the career with a finished race, oldest first. */
  run: SeasonSummary[];
  /** The choice as the value of `?season=`, for links that keep it. */
  view: string;
  all: SeasonSummary[];
};
/** What the page at a path works in: its `?season=`, else the remembered choice (lib/context.ts), else the newest career. */
export async function resolveSeason(requested?: string | string[], path = ""): Promise<InView> {
  const all = await listSeasons();
  const jar = await cookies();
  const read = (v?: string | string[]): { season: SeasonSummary; view: string; whole: boolean } | null => {
    const { season, career, every } = parseView(v);
    const s = season != null ? all.find((x) => x.id === season) : career != null ? pickDefaultSeason(all.filter((x) => x.sourceId === career)) : undefined;
    return s ? { season: s, view: season != null ? String(season) : careerView(s.sourceId, every), whole: season == null && (every || usualOf(path) === "all") } : null;
  };
  const old = all.find((s) => s.id === parseSeasonId(jar.get(OLD_COOKIE)?.value))?.sourceId;
  const newest = pickDefaultSeason(all);
  const got = read(requested) ?? read(jar.get(VIEW_COOKIE)?.value) ?? (old != null ? read(careerView(old)) : null) ?? (newest ? read(careerView(newest.sourceId)) : null);
  if (!got) return { whole: false, run: [], view: "", all };
  const run = all.filter((s) => s.sourceId === got.season.sourceId && s.completedRaces > 0).sort((a, b) => a.year - b.year);
  return { season: got.season, whole: got.whole && run.length > 1, run, view: got.view, all };
}

const factSelect = {
  raceId: raceResults.raceId,
  seasonId: races.seasonId,
  round: races.round,
  session: raceResults.session,
  driverId: raceResults.driverId,
  teamId: raceResults.teamId,
  gridPosition: raceResults.gridPosition,
  finishPosition: raceResults.finishPosition,
  status: raceResults.status,
  points: raceResults.points,
  fastestLap: raceResults.fastestLap,
  lapsCompleted: raceResults.lapsCompleted,
  totalTimeMs: raceResults.totalTimeMs,
  bestLapMs: raceResults.bestLapMs,
  targetPosition: raceResults.targetPosition,
  targetMet: raceResults.targetMet,
};

export type Facts = { results: ResultFact[]; qualifying: QualifyingFact[]; stages: StageFact[] };
/** Result, qualifying and stage facts of a season or a career, in order of season year and round. */
export const loadFacts = ({ seasonId, sourceId }: { seasonId?: number; sourceId?: number }): Promise<Facts> => (seasonId != null ? factsOf("season", seasonId) : factsOf("career", sourceId ?? null));
/** Read once per request however many parts of a page ask: nobody may change the lists. */
const factsOf = cache(async (of: "season" | "career", id: number | null): Promise<Facts> => {
  const { db, sourceIds } = await scoped();
  const where = and(inArray(seasons.sourceId, sourceIds), id == null ? undefined : eq(of === "season" ? races.seasonId : seasons.sourceId, id));
  const chronological = [asc(seasons.year), asc(races.round)];
  const [results, qualifying, stages] = await Promise.all([
    db
      .select(factSelect)
      .from(raceResults)
      .innerJoin(races, eq(races.id, raceResults.raceId))
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .where(where)
      .orderBy(...chronological),
    db
      .select({
        raceId: qualifyingResults.raceId,
        seasonId: races.seasonId,
        round: races.round,
        driverId: qualifyingResults.driverId,
        teamId: qualifyingResults.teamId,
        position: qualifyingResults.position,
        bestLapMs: qualifyingResults.bestLapMs,
      })
      .from(qualifyingResults)
      .innerJoin(races, eq(races.id, qualifyingResults.raceId))
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .where(where)
      .orderBy(...chronological),
    db
      .select({
        raceId: qualifyingStages.raceId,
        seasonId: races.seasonId,
        round: races.round,
        driverId: qualifyingStages.driverId,
        teamId: qualifyingStages.teamId,
        shootout: qualifyingStages.shootout,
        stage: qualifyingStages.stage,
        position: qualifyingStages.position,
        lapMs: qualifyingStages.lapMs,
      })
      .from(qualifyingStages)
      .innerJoin(races, eq(races.id, qualifyingStages.raceId))
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .where(where)
      .orderBy(...chronological),
  ]);
  return { results: results as ResultFact[], qualifying, stages };
});

export async function getDriversByIds(ids: number[]) {
  if (!ids.length) return [];
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(drivers)
    .where(and(inArray(drivers.id, ids), inArray(drivers.sourceId, sourceIds)));
}

export async function getTeamsByIds(ids: number[]) {
  if (!ids.length) return [];
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(teams)
    .where(and(inArray(teams.id, ids), inArray(teams.sourceId, sourceIds)));
}

export const listDrivers = cache(async () => {
  const { db, workspaceId } = await scoped();
  return db
    .select({ driver: drivers, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(drivers)
    .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
    .where(eq(dataSources.workspaceId, workspaceId))
    .orderBy(asc(drivers.lastName), asc(drivers.firstName));
});

export const listTeams = cache(async () => {
  const { db, workspaceId } = await scoped();
  return db
    .select({ team: teams, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(teams)
    .innerJoin(dataSources, eq(dataSources.id, teams.sourceId))
    .where(eq(dataSources.workspaceId, workspaceId))
    .orderBy(asc(teams.name));
});

export const getDriver = cache(async (id: number) => {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ driver: drivers, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(drivers)
    .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
    .where(and(eq(drivers.id, id), eq(dataSources.workspaceId, workspaceId)));
  return row;
});

export const getTeam = cache(async (id: number) => {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ team: teams, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(teams)
    .innerJoin(dataSources, eq(dataSources.id, teams.sourceId))
    .where(and(eq(teams.id, id), eq(dataSources.workspaceId, workspaceId)));
  return row;
});

export const listTeamsOfSource = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(teams)
    .where(and(eq(teams.sourceId, sourceId), inArray(teams.sourceId, sourceIds)))
    .orderBy(asc(teams.name));
});

export const listDriversOfSource = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(drivers)
    .where(and(eq(drivers.sourceId, sourceId), inArray(drivers.sourceId, sourceIds)))
    .orderBy(asc(drivers.lastName));
});

export const listRaces = cache((seasonId: number) => racesWhere(eq(races.seasonId, seasonId)));
/** The calendar of every season of a career, the oldest first. */
export const listCareerRaces = cache((sourceId: number) => racesWhere(eq(seasons.sourceId, sourceId)));
async function racesWhere(which: SQL) {
  const { db, sourceIds } = await scoped();
  const [rows, named] = await Promise.all([
    db
      .select({ race: races, year: seasons.year, circuitName: circuits.name, layout: circuits.layout })
      .from(races)
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .leftJoin(circuits, eq(circuits.id, races.circuitId))
      .where(and(which, inArray(seasons.sourceId, sourceIds)))
      .orderBy(asc(seasons.year), asc(races.round)),
    chosenTracks(),
  ]);
  return rows.map((r) => ({ ...r, race: asNamed(r.race, named), circuitName: named.get(r.race.circuitId ?? -1)?.circuit ?? r.circuitName, /** Name of the circuit in the save, where the visitor has said that it is another. */ saved: named.get(r.race.circuitId ?? -1)?.saved ?? null }));
}

export const getRace = cache(async (id: number) => {
  const { db, workspaceId } = await scoped();
  // Asked for together with the race: one way to the database instead of two.
  const naming = chosenTracks();
  const [row] = await db
    .select({ race: races, circuit: circuits, season: seasons, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(races)
    .innerJoin(seasons, eq(seasons.id, races.seasonId))
    .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
    .leftJoin(circuits, eq(circuits.id, races.circuitId))
    .where(and(eq(races.id, id), eq(dataSources.workspaceId, workspaceId)));
  if (!row) return undefined;
  const named = await naming;
  return { ...row, race: asNamed(row.race, named), circuit: row.circuit && circuitNamed(row.circuit, named), saved: (row.circuit && named.get(row.circuit.id)?.saved) ?? null };
});

export async function getRaceNeighbours(seasonId: number, round: number) {
  const { db, seasonIds } = await scoped();
  const [stored, named] = await Promise.all([
    db
      .select({ id: races.id, round: races.round, name: races.name, circuitId: races.circuitId, country: races.country })
      .from(races)
      .where(and(eq(races.seasonId, seasonId), inArray(races.seasonId, seasonIds), inArray(races.round, [round - 1, round + 1]))),
    chosenTracks(),
  ]);
  const rows = stored.map((r) => asNamed(r, named));
  return { prev: rows.find((r) => r.round === round - 1), next: rows.find((r) => r.round === round + 1) };
}

/** Every race at a circuit within the career, oldest first. */
export async function listCircuitRaces(circuitId: number) {
  const { db, seasonIds } = await scoped();
  const [rows, named] = await Promise.all([
    db
      .select({ race: races, year: seasons.year })
      .from(races)
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .where(and(eq(races.circuitId, circuitId), inArray(races.seasonId, seasonIds)))
      .orderBy(asc(seasons.year)),
    chosenTracks(),
  ]);
  return rows.map((r) => ({ ...r, race: asNamed(r.race, named) }));
}

/** Circuit type (balanced, downforce, power) of every race of a career, for circuit-type comparisons. */
export const layoutByRace = cache(async (sourceId: number): Promise<Map<number, string | null>> => {
  const { db, sourceIds } = await scoped();
  const rows = await db
    .select({ id: races.id, layout: circuits.layout })
    .from(races)
    .innerJoin(seasons, eq(seasons.id, races.seasonId))
    .leftJoin(circuits, eq(circuits.id, races.circuitId))
    .where(and(eq(seasons.sourceId, sourceId), inArray(seasons.sourceId, sourceIds)));
  return new Map(rows.map((r) => [r.id, r.layout]));
});

export const getRaceResults = cache(async (raceId: number) => {
  const { db, raceIds } = await scoped();
  const [results, qualifying] = await Promise.all([
    db
      .select({ result: raceResults, driver: drivers, team: teams })
      .from(raceResults)
      .innerJoin(drivers, eq(drivers.id, raceResults.driverId))
      .innerJoin(teams, eq(teams.id, raceResults.teamId))
      .where(and(eq(raceResults.raceId, raceId), inArray(raceResults.raceId, raceIds)))
      .orderBy(asc(raceResults.session), sql`${raceResults.finishPosition} asc nulls last`, desc(raceResults.lapsCompleted)),
    db
      .select({ q: qualifyingResults, driver: drivers, team: teams })
      .from(qualifyingResults)
      .innerJoin(drivers, eq(drivers.id, qualifyingResults.driverId))
      .innerJoin(teams, eq(teams.id, qualifyingResults.teamId))
      .where(and(eq(qualifyingResults.raceId, raceId), inArray(qualifyingResults.raceId, raceIds)))
      .orderBy(asc(qualifyingResults.position)),
  ]);
  return { results, qualifying };
});

export async function listImports(limit = 100) {
  const { db, workspaceId } = await scoped();
  return db
    .select({ imp: imports, sourceName: dataSources.name })
    .from(imports)
    .leftJoin(dataSources, eq(dataSources.id, imports.sourceId))
    .where(eq(imports.workspaceId, workspaceId))
    .orderBy(desc(imports.id))
    .limit(limit);
}

export async function getImport(id: number) {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ imp: imports, sourceName: dataSources.name })
    .from(imports)
    .leftJoin(dataSources, eq(dataSources.id, imports.sourceId))
    .where(and(eq(imports.id, id), eq(imports.workspaceId, workspaceId)));
  return row;
}

/** The newest stored description of a career's save: tables, columns and counts, no values. */
export async function newestProfile(sourceId: number) {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ importId: imports.id, filename: imports.filename, at: imports.startedAt, profile: importProfiles.profile })
    .from(importProfiles)
    .innerJoin(imports, eq(imports.id, importProfiles.importId))
    .where(and(eq(imports.sourceId, sourceId), eq(imports.workspaceId, workspaceId)))
    .orderBy(desc(imports.id))
    .limit(1);
  return row ? { ...row, profile: row.profile as StoredProfile } : null;
}

/** Seasons (with year) a set of facts spans, for labelling per-season rows. */
export async function getSeasonYears(ids: number[]) {
  if (!ids.length) return new Map<number, number>();
  const { db, sourceIds } = await scoped();
  const rows = await db
    .select({ id: seasons.id, year: seasons.year })
    .from(seasons)
    .where(and(inArray(seasons.id, ids), inArray(seasons.sourceId, sourceIds)));
  return new Map(rows.map((r) => [r.id, r.year]));
}

export async function getRacesByIds(ids: number[]) {
  if (!ids.length) return [];
  const { db, seasonIds } = await scoped();
  const [rows, named] = await Promise.all([
    db
      .select()
      .from(races)
      .where(and(inArray(races.id, ids), inArray(races.seasonId, seasonIds))),
    chosenTracks(),
  ]);
  return rows.map((r) => asNamed(r, named));
}

export type SearchItem = { kind: "season" | "race" | "driver" | "team"; id: number; label: string; detail: string; href: string; keywords: string; /** Career the entry belongs to. */ career: number };

/** Everything the global search can jump to, limited to the visitor's workspace. */
export async function searchIndex(): Promise<SearchItem[]> {
  const { db, workspaceId } = await scoped();
  const inWs = eq(dataSources.workspaceId, workspaceId);
  const [seasonRows, raceStored, driverRows, teamRows, named] = await Promise.all([
    db
      .select({ id: seasons.id, year: seasons.year, source: dataSources.name, career: seasons.sourceId })
      .from(seasons)
      .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
      .where(inWs),
    db
      .select({ id: races.id, name: races.name, round: races.round, country: races.country, circuitId: races.circuitId, year: seasons.year, circuit: circuits.name, career: seasons.sourceId })
      .from(races)
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
      .leftJoin(circuits, eq(circuits.id, races.circuitId))
      .where(inWs),
    db
      .select({
        id: drivers.id,
        first: drivers.firstName,
        last: drivers.lastName,
        code: drivers.abbreviation,
        nat: drivers.nationality,
        n: drivers.racingNumber,
        career: drivers.sourceId,
      })
      .from(drivers)
      .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
      .where(inWs),
    db.select({ id: teams.id, name: teams.name, nat: teams.nationality, career: teams.sourceId }).from(teams).innerJoin(dataSources, eq(dataSources.id, teams.sourceId)).where(inWs),
    chosenTracks(),
  ]);
  const raceRows = raceStored.map((r) => ({ ...asNamed(r, named), circuit: named.get(r.circuitId ?? -1)?.circuit ?? r.circuit }));
  return [
    ...seasonRows
      .sort((a, b) => b.year - a.year)
      .map((s) => ({
        kind: "season" as const,
        id: s.id,
        label: `${s.year} season`,
        detail: s.source,
        href: `/seasons/${s.id}`,
        keywords: `${s.year} ${s.source}`,
        career: s.career,
      })),
    ...seasonRows.map((s) => ({
      kind: "season" as const,
      id: s.id,
      label: `Report ${s.year}`,
      detail: `${s.source}, for print`,
      href: `/report/${s.id}`,
      keywords: `${s.year} ${s.source} print pdf season report`,
      career: s.career,
    })),
    ...raceRows
      .sort((a, b) => b.year - a.year || a.round - b.round)
      .map((r) => ({
        kind: "race" as const,
        id: r.id,
        label: `${r.year} ${r.name}`,
        detail: [`Round ${r.round}`, r.circuit].filter(Boolean).join(", "),
        href: `/races/${r.id}`,
        keywords: `${r.year} ${r.name} ${r.country ?? ""} ${r.circuit ?? ""}`,
        career: r.career,
      })),
    ...driverRows
      .sort((a, b) => a.last.localeCompare(b.last))
      .map((d) => ({
        kind: "driver" as const,
        id: d.id,
        label: `${d.first} ${d.last}`,
        detail: [d.code, d.nat].filter(Boolean).join(", "),
        href: `/drivers/${d.id}`,
        keywords: `${d.first} ${d.last} ${d.code ?? ""} ${d.n ?? ""}`,
        career: d.career,
      })),
    ...teamRows
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => ({ kind: "team" as const, id: t.id, label: t.name, detail: t.nat ?? "Constructor", href: `/teams/${t.id}`, keywords: t.name, career: t.career })),
  ];
}

/** Save files of this workspace whose data is stored, with the career they belong to. */
export async function importedFiles(): Promise<Record<string, number>> {
  const { db, workspaceId } = await scoped();
  const rows = await db.select({ sha: imports.fileSha256, source: imports.sourceId }).from(imports).where(and(eq(imports.workspaceId, workspaceId), isNotNull(imports.sourceId))).orderBy(imports.id);
  return Object.fromEntries(rows.map((r) => [r.sha, r.source!]));
}

export type EntityPages = Record<"drivers" | "teams" | "races", Record<string, number>>;

/** Page ids for the game's own ids of one career; null when it is not in this workspace. */
export async function importedEntities(sourceId: number): Promise<EntityPages | null> {
  const { db, workspaceId } = await scoped();
  const [own] = await db.select({ id: dataSources.id }).from(dataSources).where(and(eq(dataSources.id, sourceId), eq(dataSources.workspaceId, workspaceId)));
  if (!own) return null;
  const [d, t, r] = await Promise.all([
    db.select({ ref: drivers.sourceRef, id: drivers.id }).from(drivers).where(eq(drivers.sourceId, sourceId)),
    db.select({ ref: teams.sourceRef, id: teams.id }).from(teams).where(eq(teams.sourceId, sourceId)),
    db.select({ ref: races.sourceRef, id: races.id }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(eq(seasons.sourceId, sourceId)),
  ]);
  const map = (rows: { ref: string; id: number }[]) => Object.fromEntries(rows.map((x) => [x.ref, x.id]));
  return { drivers: map(d), teams: map(t), races: map(r) };
}
