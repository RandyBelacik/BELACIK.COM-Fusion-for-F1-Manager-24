/**
 * Read-side data access. UI components call these functions; they never query the database
 * directly. All functions are server-only.
 */
import "server-only";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { circuits, dataSources, drivers, imports, qualifyingResults, raceResults, races, seasons, teams } from "@/db/schema";
import type { QualifyingFact, ResultFact } from "@/lib/analytics";

export type DriverRow = typeof drivers.$inferSelect;
export type TeamRow = typeof teams.$inferSelect;

export async function getOverviewCounts() {
  const db = await getDb();
  const [d, t, s, r, rr, i] = await Promise.all([
    db.select({ n: count() }).from(drivers),
    db.select({ n: count() }).from(teams),
    db.select({ n: count() }).from(seasons),
    db.select({ n: count() }).from(races).where(eq(races.completed, true)),
    db.select({ n: count() }).from(raceResults),
    db.select({ n: count() }).from(imports).where(eq(imports.status, "succeeded")),
  ]);
  return { drivers: d[0].n, teams: t[0].n, seasons: s[0].n, completedRaces: r[0].n, results: rr[0].n, imports: i[0].n };
}

export async function listSources() {
  const db = await getDb();
  return db.select().from(dataSources).orderBy(asc(dataSources.name));
}

export async function hasFixtureData(): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ n: count() }).from(dataSources).where(eq(dataSources.kind, "dev_fixture"));
  return row.n > 0;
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
};

export async function listSeasons(): Promise<SeasonSummary[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: seasons.id,
      year: seasons.year,
      status: seasons.status,
      sourceId: seasons.sourceId,
      sourceName: dataSources.name,
      sourceKind: dataSources.kind,
      lastImportId: seasons.lastImportId,
      totalRaces: sql<number>`count(${races.id})::int`,
      completedRaces: sql<number>`count(${races.id}) filter (where ${races.completed})::int`,
    })
    .from(seasons)
    .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
    .leftJoin(races, eq(races.seasonId, seasons.id))
    .groupBy(seasons.id, dataSources.id)
    .orderBy(desc(seasons.year), asc(dataSources.name));
  return rows;
}

/** The season shown by default: most recently imported, then most recent year. */
export function pickDefaultSeason(list: SeasonSummary[]): SeasonSummary | undefined {
  return [...list].sort((a, b) => (b.lastImportId ?? 0) - (a.lastImportId ?? 0) || b.year - a.year)[0];
}

export async function resolveSeason(requested?: string | string[]): Promise<{ season?: SeasonSummary; all: SeasonSummary[] }> {
  const all = await listSeasons();
  const id = Number(Array.isArray(requested) ? requested[0] : requested);
  const season = (Number.isInteger(id) && all.find((s) => s.id === id)) || pickDefaultSeason(all);
  return { season, all };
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
};

/** Result and qualifying facts, filtered by season or by source. */
export async function loadFacts(filter: { seasonId?: number; sourceId?: number }): Promise<{ results: ResultFact[]; qualifying: QualifyingFact[] }> {
  const db = await getDb();
  const where = filter.seasonId != null ? eq(races.seasonId, filter.seasonId) : filter.sourceId != null ? eq(seasons.sourceId, filter.sourceId) : undefined;
  const [results, qualifying] = await Promise.all([
    db
      .select(factSelect)
      .from(raceResults)
      .innerJoin(races, eq(races.id, raceResults.raceId))
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .where(where)
      .orderBy(asc(seasons.year), asc(races.round)),
    db
      .select({
        raceId: qualifyingResults.raceId,
        seasonId: races.seasonId,
        round: races.round,
        driverId: qualifyingResults.driverId,
        teamId: qualifyingResults.teamId,
        position: qualifyingResults.position,
      })
      .from(qualifyingResults)
      .innerJoin(races, eq(races.id, qualifyingResults.raceId))
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .where(where),
  ]);
  return { results: results as ResultFact[], qualifying };
}

export async function getDriversByIds(ids: number[]) {
  if (!ids.length) return [];
  const db = await getDb();
  return db.select().from(drivers).where(inArray(drivers.id, ids));
}

export async function getTeamsByIds(ids: number[]) {
  if (!ids.length) return [];
  const db = await getDb();
  return db.select().from(teams).where(inArray(teams.id, ids));
}

export async function listDrivers() {
  const db = await getDb();
  return db
    .select({ driver: drivers, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(drivers)
    .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
    .orderBy(asc(drivers.lastName), asc(drivers.firstName));
}

export async function listTeams() {
  const db = await getDb();
  return db
    .select({ team: teams, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(teams)
    .innerJoin(dataSources, eq(dataSources.id, teams.sourceId))
    .orderBy(asc(teams.name));
}

export async function getDriver(id: number) {
  const db = await getDb();
  const [row] = await db
    .select({ driver: drivers, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(drivers)
    .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
    .where(eq(drivers.id, id));
  return row;
}

export async function getTeam(id: number) {
  const db = await getDb();
  const [row] = await db
    .select({ team: teams, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(teams)
    .innerJoin(dataSources, eq(dataSources.id, teams.sourceId))
    .where(eq(teams.id, id));
  return row;
}

export async function listTeamsOfSource(sourceId: number) {
  const db = await getDb();
  return db.select().from(teams).where(eq(teams.sourceId, sourceId)).orderBy(asc(teams.name));
}

export async function listDriversOfSource(sourceId: number) {
  const db = await getDb();
  return db.select().from(drivers).where(eq(drivers.sourceId, sourceId)).orderBy(asc(drivers.lastName));
}

export async function listRaces(seasonId: number) {
  const db = await getDb();
  return db
    .select({ race: races, circuitName: circuits.name })
    .from(races)
    .leftJoin(circuits, eq(circuits.id, races.circuitId))
    .where(eq(races.seasonId, seasonId))
    .orderBy(asc(races.round));
}

export async function getRace(id: number) {
  const db = await getDb();
  const [row] = await db
    .select({ race: races, circuitName: circuits.name, season: seasons, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(races)
    .innerJoin(seasons, eq(seasons.id, races.seasonId))
    .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
    .leftJoin(circuits, eq(circuits.id, races.circuitId))
    .where(eq(races.id, id));
  return row;
}

export async function getRaceNeighbours(seasonId: number, round: number) {
  const db = await getDb();
  const rows = await db
    .select({ id: races.id, round: races.round, name: races.name })
    .from(races)
    .where(and(eq(races.seasonId, seasonId), inArray(races.round, [round - 1, round + 1])));
  return { prev: rows.find((r) => r.round === round - 1), next: rows.find((r) => r.round === round + 1) };
}

export async function getRaceResults(raceId: number) {
  const db = await getDb();
  const [results, qualifying] = await Promise.all([
    db
      .select({ result: raceResults, driver: drivers, team: teams })
      .from(raceResults)
      .innerJoin(drivers, eq(drivers.id, raceResults.driverId))
      .innerJoin(teams, eq(teams.id, raceResults.teamId))
      .where(eq(raceResults.raceId, raceId))
      .orderBy(asc(raceResults.session), sql`${raceResults.finishPosition} asc nulls last`, desc(raceResults.lapsCompleted)),
    db
      .select({ q: qualifyingResults, driver: drivers, team: teams })
      .from(qualifyingResults)
      .innerJoin(drivers, eq(drivers.id, qualifyingResults.driverId))
      .innerJoin(teams, eq(teams.id, qualifyingResults.teamId))
      .where(eq(qualifyingResults.raceId, raceId))
      .orderBy(asc(qualifyingResults.position)),
  ]);
  return { results, qualifying };
}

export async function listImports(limit = 100) {
  const db = await getDb();
  return db
    .select({ imp: imports, sourceName: dataSources.name })
    .from(imports)
    .leftJoin(dataSources, eq(dataSources.id, imports.sourceId))
    .orderBy(desc(imports.id))
    .limit(limit);
}

export async function getImport(id: number) {
  const db = await getDb();
  const [row] = await db
    .select({ imp: imports, sourceName: dataSources.name })
    .from(imports)
    .leftJoin(dataSources, eq(dataSources.id, imports.sourceId))
    .where(eq(imports.id, id));
  return row;
}

/** Seasons (with year) a set of facts spans, for labelling per-season rows. */
export async function getSeasonYears(ids: number[]) {
  if (!ids.length) return new Map<number, number>();
  const db = await getDb();
  const rows = await db.select({ id: seasons.id, year: seasons.year }).from(seasons).where(inArray(seasons.id, ids));
  return new Map(rows.map((r) => [r.id, r.year]));
}

export async function getRacesByIds(ids: number[]) {
  if (!ids.length) return [];
  const db = await getDb();
  return db.select().from(races).where(inArray(races.id, ids));
}
