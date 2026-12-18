/**
 * Read-side data access. UI components call these functions; they never query the database
 * directly. All functions are server-only, and every query is limited to the visitor's workspace:
 * ids in URLs are guessable integers, so lookups by id are scoped too (another workspace's id
 * simply is not found).
 */
import "server-only";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { getCurrentWorkspace } from "@/lib/workspace";
import { circuits, dataSources, drivers, imports, qualifyingResults, raceResults, races, seasons, teams } from "@/db/schema";
import type { QualifyingFact, ResultFact } from "@/lib/analytics";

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

export async function listSources() {
  const { db, workspaceId } = await scoped();
  return db.select().from(dataSources).where(eq(dataSources.workspaceId, workspaceId)).orderBy(asc(dataSources.name));
}

export async function hasFixtureData(): Promise<boolean> {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ n: count() })
    .from(dataSources)
    .where(and(eq(dataSources.kind, "dev_fixture"), eq(dataSources.workspaceId, workspaceId)));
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
  lapsCompleted: raceResults.lapsCompleted,
};

/** Result and qualifying facts, filtered by season or by source. */
export async function loadFacts(filter: { seasonId?: number; sourceId?: number }): Promise<{ results: ResultFact[]; qualifying: QualifyingFact[] }> {
  const { db, sourceIds } = await scoped();
  const where = and(
    inArray(seasons.sourceId, sourceIds),
    filter.seasonId != null ? eq(races.seasonId, filter.seasonId) : filter.sourceId != null ? eq(seasons.sourceId, filter.sourceId) : undefined,
  );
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
        bestLapMs: qualifyingResults.bestLapMs,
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

export async function listDrivers() {
  const { db, workspaceId } = await scoped();
  return db
    .select({ driver: drivers, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(drivers)
    .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
    .where(eq(dataSources.workspaceId, workspaceId))
    .orderBy(asc(drivers.lastName), asc(drivers.firstName));
}

export async function listTeams() {
  const { db, workspaceId } = await scoped();
  return db
    .select({ team: teams, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(teams)
    .innerJoin(dataSources, eq(dataSources.id, teams.sourceId))
    .where(eq(dataSources.workspaceId, workspaceId))
    .orderBy(asc(teams.name));
}

export async function getDriver(id: number) {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ driver: drivers, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(drivers)
    .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
    .where(and(eq(drivers.id, id), eq(dataSources.workspaceId, workspaceId)));
  return row;
}

export async function getTeam(id: number) {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ team: teams, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(teams)
    .innerJoin(dataSources, eq(dataSources.id, teams.sourceId))
    .where(and(eq(teams.id, id), eq(dataSources.workspaceId, workspaceId)));
  return row;
}

export async function listTeamsOfSource(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(teams)
    .where(and(eq(teams.sourceId, sourceId), inArray(teams.sourceId, sourceIds)))
    .orderBy(asc(teams.name));
}

export async function listDriversOfSource(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(drivers)
    .where(and(eq(drivers.sourceId, sourceId), inArray(drivers.sourceId, sourceIds)))
    .orderBy(asc(drivers.lastName));
}

export async function listRaces(seasonId: number) {
  const { db, seasonIds } = await scoped();
  return db
    .select({ race: races, circuitName: circuits.name })
    .from(races)
    .leftJoin(circuits, eq(circuits.id, races.circuitId))
    .where(and(eq(races.seasonId, seasonId), inArray(races.seasonId, seasonIds)))
    .orderBy(asc(races.round));
}

export async function getRace(id: number) {
  const { db, workspaceId } = await scoped();
  const [row] = await db
    .select({ race: races, circuitName: circuits.name, season: seasons, sourceName: dataSources.name, sourceKind: dataSources.kind })
    .from(races)
    .innerJoin(seasons, eq(seasons.id, races.seasonId))
    .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
    .leftJoin(circuits, eq(circuits.id, races.circuitId))
    .where(and(eq(races.id, id), eq(dataSources.workspaceId, workspaceId)));
  return row;
}

export async function getRaceNeighbours(seasonId: number, round: number) {
  const { db, seasonIds } = await scoped();
  const rows = await db
    .select({ id: races.id, round: races.round, name: races.name })
    .from(races)
    .where(and(eq(races.seasonId, seasonId), inArray(races.seasonId, seasonIds), inArray(races.round, [round - 1, round + 1])));
  return { prev: rows.find((r) => r.round === round - 1), next: rows.find((r) => r.round === round + 1) };
}

export async function getRaceResults(raceId: number) {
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
}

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
  return db
    .select()
    .from(races)
    .where(and(inArray(races.id, ids), inArray(races.seasonId, seasonIds)));
}

export type SearchItem = { kind: "season" | "race" | "driver" | "team"; id: number; label: string; detail: string; href: string; keywords: string };

/** Everything the global search can jump to, limited to the visitor's workspace. */
export async function searchIndex(): Promise<SearchItem[]> {
  const { db, workspaceId } = await scoped();
  const inWs = eq(dataSources.workspaceId, workspaceId);
  const [seasonRows, raceRows, driverRows, teamRows] = await Promise.all([
    db
      .select({ id: seasons.id, year: seasons.year, source: dataSources.name })
      .from(seasons)
      .innerJoin(dataSources, eq(dataSources.id, seasons.sourceId))
      .where(inWs),
    db
      .select({ id: races.id, name: races.name, round: races.round, country: races.country, year: seasons.year, circuit: circuits.name })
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
      })
      .from(drivers)
      .innerJoin(dataSources, eq(dataSources.id, drivers.sourceId))
      .where(inWs),
    db.select({ id: teams.id, name: teams.name, nat: teams.nationality }).from(teams).innerJoin(dataSources, eq(dataSources.id, teams.sourceId)).where(inWs),
  ]);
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
      })),
    ...teamRows
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => ({ kind: "team" as const, id: t.id, label: t.name, detail: t.nat ?? "Constructor", href: `/teams/${t.id}`, keywords: t.name })),
  ];
}
