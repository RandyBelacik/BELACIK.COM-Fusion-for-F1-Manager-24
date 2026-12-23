/**
 * What the save holds from before the career: final tables, races and totals. Read apart from everything else, so no
 * figure of the career can take it in. Scoped to the visitor's workspace like every other read.
 */
import "server-only";
import { cache } from "react";
import { and, asc, eq, inArray, lt } from "drizzle-orm";
import { circuits, driverCareerRecords, drivers, pastRaces, pastResults, pastStandings, pastTeamTotals, races, seasons, teams } from "@/db/schema";
import { scoped } from "./data";

/** First season of the career with a finished race. A later save can list a season of the career as history: the career wins. */
const began = cache(async (sourceId: number): Promise<number> => {
  const { db, sourceIds } = await scoped();
  const [first] = await db.select({ year: seasons.year }).from(seasons).innerJoin(races, eq(races.seasonId, seasons.id))
    .where(and(eq(seasons.sourceId, sourceId), inArray(seasons.sourceId, sourceIds), eq(races.completed, true))).orderBy(asc(seasons.year)).limit(1);
  return first?.year ?? 9999;
});

const team = { teamId: teams.id, teamName: teams.name, teamColor: teams.color };

export const listPastStandings = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db.select({ season: pastStandings.season, championship: pastStandings.championship, name: pastStandings.name, driverId: pastStandings.driverId, position: pastStandings.position, points: pastStandings.points, engine: pastStandings.engine, ...team })
    .from(pastStandings).leftJoin(teams, eq(teams.id, pastStandings.teamId))
    .where(and(eq(pastStandings.sourceId, sourceId), inArray(pastStandings.sourceId, sourceIds), lt(pastStandings.season, await began(sourceId))))
    .orderBy(asc(pastStandings.season), asc(pastStandings.championship), asc(pastStandings.position));
});
export type PastStanding = Awaited<ReturnType<typeof listPastStandings>>[number];

export const listPastResults = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db.select({ id: pastResults.id, raceId: pastRaces.id, season: pastRaces.season, race: pastRaces.name, date: pastRaces.raceDate, circuit: circuits.name, name: pastResults.name, driverId: pastResults.driverId, position: pastResults.position, grid: pastResults.grid, points: pastResults.points, retired: pastResults.retired, ...team })
    .from(pastResults).innerJoin(pastRaces, eq(pastRaces.id, pastResults.raceId)).leftJoin(teams, eq(teams.id, pastResults.teamId)).leftJoin(circuits, eq(circuits.id, pastRaces.circuitId))
    .where(and(eq(pastRaces.sourceId, sourceId), inArray(pastRaces.sourceId, sourceIds), lt(pastRaces.season, await began(sourceId))))
    .orderBy(asc(pastRaces.raceDate), asc(pastRaces.id), asc(pastResults.position));
});
export type PastResult = Awaited<ReturnType<typeof listPastResults>>[number];

export const listPastTotals = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db.select({ t: pastTeamTotals, name: teams.name, color: teams.color }).from(pastTeamTotals).innerJoin(teams, eq(teams.id, pastTeamTotals.teamId))
    .where(and(eq(pastTeamTotals.sourceId, sourceId), inArray(pastTeamTotals.sourceId, sourceIds))).orderBy(asc(teams.id));
});
export type PastTotals = Awaited<ReturnType<typeof listPastTotals>>[number];

/** Formula 1 totals of the drivers before the career; the game keeps them for people who are still in it. */
export async function listDriverTotalsBefore(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db.select({ r: driverCareerRecords, firstName: drivers.firstName, lastName: drivers.lastName }).from(driverCareerRecords).innerJoin(drivers, eq(drivers.id, driverCareerRecords.driverId))
    .where(and(eq(driverCareerRecords.sourceId, sourceId), inArray(driverCareerRecords.sourceId, sourceIds), eq(driverCareerRecords.scope, "before_game"), eq(driverCareerRecords.series, 1)));
}
