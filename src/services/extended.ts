/**
 * Read-side access to the extended save data. Same rules as data.ts: server-only, and every query is
 * limited to the current workspace through scoped().
 */
import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  contracts,
  driverAttributes,
  driverCareerRecords,
  driverProfiles,
  drivers,
  financeTransactions,
  partDesigns,
  partDesignStats,
  pitStopAwards,
  pitStops,
  pitStopStages,
  practiceResults,
  qualifyingResults,
  raceResults,
  races,
  seasons,
  sourceSnapshots,
  staffAttributes,
  staffMembers,
  teamFacilities,
  teamFinances,
  teams,
} from "@/db/schema";
import { scoped } from "./data";

export async function getSnapshot(sourceId: number) {
  const { db, sourceIds } = await scoped();
  const [row] = await db
    .select()
    .from(sourceSnapshots)
    .where(and(eq(sourceSnapshots.sourceId, sourceId), inArray(sourceSnapshots.sourceId, sourceIds)));
  return row;
}

/** True when any career in the workspace holds operations data (contracts, finances, parts, facilities, pit stops). */
export async function hasOperationsData(): Promise<boolean> {
  const { db, sourceIds } = await scoped();
  const [row] = await db.select({ id: sourceSnapshots.sourceId }).from(sourceSnapshots).where(inArray(sourceSnapshots.sourceId, sourceIds)).limit(1);
  return Boolean(row);
}

// --- Drivers -------------------------------------------------------------------------------------

export async function getDriverExtended(driverId: number) {
  const { db, sourceIds } = await scoped();
  const inScope = inArray(drivers.sourceId, sourceIds);
  const [[profile], attributes, [contract], records, practice, stops] = await Promise.all([
    db.select({ p: driverProfiles }).from(driverProfiles).innerJoin(drivers, eq(drivers.id, driverProfiles.driverId)).where(and(eq(driverProfiles.driverId, driverId), inScope)),
    db
      .select({ attribute: driverAttributes.attribute, value: driverAttributes.value, max: driverAttributes.max })
      .from(driverAttributes)
      .innerJoin(drivers, eq(drivers.id, driverAttributes.driverId))
      .where(and(eq(driverAttributes.driverId, driverId), inScope)),
    db
      .select({ c: contracts, team: teams })
      .from(contracts)
      .innerJoin(teams, eq(teams.id, contracts.teamId))
      .innerJoin(drivers, eq(drivers.id, contracts.driverId))
      .where(and(eq(contracts.driverId, driverId), inScope)),
    db
      .select({ r: driverCareerRecords, teamName: teams.name, teamColor: teams.color })
      .from(driverCareerRecords)
      .innerJoin(drivers, eq(drivers.id, driverCareerRecords.driverId))
      .leftJoin(teams, eq(teams.id, driverCareerRecords.teamId))
      .where(and(eq(driverCareerRecords.driverId, driverId), inScope))
      .orderBy(asc(driverCareerRecords.series), asc(driverCareerRecords.season)),
    db
      .select({ raceId: practiceResults.raceId, year: seasons.year, round: races.round, raceName: races.name, session: practiceResults.session, bestLapMs: practiceResults.bestLapMs, laps: practiceResults.laps })
      .from(practiceResults)
      .innerJoin(races, eq(races.id, practiceResults.raceId))
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .innerJoin(drivers, eq(drivers.id, practiceResults.driverId))
      .where(and(eq(practiceResults.driverId, driverId), inScope))
      .orderBy(desc(seasons.year), asc(races.round), asc(practiceResults.session)),
    db
      .select({ durationMs: pitStops.durationMs, incidentDelayMs: pitStops.incidentDelayMs })
      .from(pitStops)
      .innerJoin(drivers, eq(drivers.id, pitStops.driverId))
      .where(and(eq(pitStops.driverId, driverId), inScope)),
  ]);
  return { profile: profile?.p, attributes, contract, records, practice, stops };
}

/** All drivers of a source with their contract and attributes (the driver market view). */
export async function listDriverMarket(sourceId: number) {
  const { db, sourceIds } = await scoped();
  const scope = and(eq(drivers.sourceId, sourceId), inArray(drivers.sourceId, sourceIds));
  const [rows, attrs] = await Promise.all([
    db
      .select({ driver: drivers, profile: driverProfiles, contract: contracts, team: teams })
      .from(drivers)
      .leftJoin(driverProfiles, eq(driverProfiles.driverId, drivers.id))
      .leftJoin(contracts, eq(contracts.driverId, drivers.id))
      .leftJoin(teams, eq(teams.id, contracts.teamId))
      .where(scope),
    db
      .select({ driverId: driverAttributes.driverId, attribute: driverAttributes.attribute, value: driverAttributes.value, max: driverAttributes.max })
      .from(driverAttributes)
      .innerJoin(drivers, eq(drivers.id, driverAttributes.driverId))
      .where(scope),
  ]);
  const byDriver = new Map<number, { attribute: string; value: number; max: number | null }[]>();
  for (const a of attrs) (byDriver.get(a.driverId) ?? byDriver.set(a.driverId, []).get(a.driverId)!).push(a);
  return rows.map((r) => ({ ...r, attributes: byDriver.get(r.driver.id) ?? [] }));
}

// --- Teams ---------------------------------------------------------------------------------------

export async function getTeamExtended(teamId: number) {
  const { db, sourceIds } = await scoped();
  const inScope = inArray(teams.sourceId, sourceIds);
  const [[finance], txns, facilities, people, staffAttrs, designs, stops] = await Promise.all([
    db.select({ balance: teamFinances.balance }).from(teamFinances).innerJoin(teams, eq(teams.id, teamFinances.teamId)).where(and(eq(teamFinances.teamId, teamId), inScope)),
    db
      .select({ date: financeTransactions.txnDate, amount: financeTransactions.amount, category: financeTransactions.category })
      .from(financeTransactions)
      .innerJoin(teams, eq(teams.id, financeTransactions.teamId))
      .where(and(eq(financeTransactions.teamId, teamId), inScope))
      .orderBy(asc(financeTransactions.txnDate)),
    db
      .select({ facility: teamFacilities.facility, level: teamFacilities.level, condition: teamFacilities.condition })
      .from(teamFacilities)
      .innerJoin(teams, eq(teams.id, teamFacilities.teamId))
      .where(and(eq(teamFacilities.teamId, teamId), inScope))
      .orderBy(desc(teamFacilities.level), asc(teamFacilities.facility)),
    db
      .select({ c: contracts, driver: drivers, staff: staffMembers })
      .from(contracts)
      .innerJoin(teams, eq(teams.id, contracts.teamId))
      .leftJoin(drivers, eq(drivers.id, contracts.driverId))
      .leftJoin(staffMembers, eq(staffMembers.id, contracts.staffId))
      .where(and(eq(contracts.teamId, teamId), inScope))
      .orderBy(asc(contracts.positionInTeam)),
    db
      .select({ staffId: staffAttributes.staffId, attribute: staffAttributes.attribute, value: staffAttributes.value, max: staffAttributes.max })
      .from(staffAttributes)
      .innerJoin(contracts, eq(contracts.staffId, staffAttributes.staffId))
      .innerJoin(teams, eq(teams.id, contracts.teamId))
      .where(and(eq(contracts.teamId, teamId), inScope)),
    listDesigns({ teamId }),
    db
      .select({ teamId: pitStops.teamId, driverId: pitStops.driverId, raceId: pitStops.raceId, durationMs: pitStops.durationMs, incidentDelayMs: pitStops.incidentDelayMs })
      .from(pitStops)
      .innerJoin(teams, eq(teams.id, pitStops.teamId))
      .where(and(eq(pitStops.teamId, teamId), inScope)),
  ]);
  return { balance: finance?.balance ?? null, txns, facilities, people, staffAttrs, designs, stops };
}

/** Part designs with their stats; filtered by team or by source. */
export async function listDesigns(filter: { teamId?: number; sourceId?: number }) {
  const { db, sourceIds } = await scoped();
  const where = and(
    inArray(partDesigns.sourceId, sourceIds),
    filter.teamId != null ? eq(partDesigns.teamId, filter.teamId) : undefined,
    filter.sourceId != null ? eq(partDesigns.sourceId, filter.sourceId) : undefined,
  );
  const [designs, stats] = await Promise.all([
    db.select().from(partDesigns).where(where).orderBy(asc(partDesigns.partType), asc(partDesigns.designNumber)),
    db
      .select({ designId: partDesignStats.designId, stat: partDesignStats.stat, value: partDesignStats.value, unitValue: partDesignStats.unitValue })
      .from(partDesignStats)
      .innerJoin(partDesigns, eq(partDesigns.id, partDesignStats.designId))
      .where(where),
  ]);
  const byDesign = new Map<number, { stat: string; value: number; unitValue: number | null }[]>();
  for (const s of stats) (byDesign.get(s.designId) ?? byDesign.set(s.designId, []).get(s.designId)!).push(s);
  return designs.map((d) => ({ ...d, stats: byDesign.get(d.id) ?? [] }));
}

// --- Source-wide views ---------------------------------------------------------------------------

export async function listFinances(sourceId: number) {
  const { db, sourceIds } = await scoped();
  const scope = and(eq(teams.sourceId, sourceId), inArray(teams.sourceId, sourceIds));
  const [balances, txns] = await Promise.all([
    db.select({ team: teams, balance: teamFinances.balance }).from(teamFinances).innerJoin(teams, eq(teams.id, teamFinances.teamId)).where(scope),
    db
      .select({ teamId: financeTransactions.teamId, date: financeTransactions.txnDate, amount: financeTransactions.amount, category: financeTransactions.category })
      .from(financeTransactions)
      .innerJoin(teams, eq(teams.id, financeTransactions.teamId))
      .where(scope),
  ]);
  return { balances, txns };
}

export async function listFacilities(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select({ team: teams, facility: teamFacilities.facility, level: teamFacilities.level, condition: teamFacilities.condition })
    .from(teamFacilities)
    .innerJoin(teams, eq(teams.id, teamFacilities.teamId))
    .where(and(eq(teams.sourceId, sourceId), inArray(teams.sourceId, sourceIds)));
}

/** Pit stops and fastest-stop awards of one season. */
export async function listSeasonPitStops(seasonId: number) {
  const { db, seasonIds } = await scoped();
  const scope = and(eq(races.seasonId, seasonId), inArray(races.seasonId, seasonIds));
  const [stops, awards] = await Promise.all([
    db
      .select({ id: pitStops.id, teamId: pitStops.teamId, driverId: pitStops.driverId, raceId: pitStops.raceId, round: races.round, raceName: races.name, lap: pitStops.lap, durationMs: pitStops.durationMs, incidentDelayMs: pitStops.incidentDelayMs })
      .from(pitStops)
      .innerJoin(races, eq(races.id, pitStops.raceId))
      .where(scope),
    db
      .select({ teamId: pitStopAwards.teamId, driverId: pitStopAwards.driverId, raceId: pitStopAwards.raceId, position: pitStopAwards.position, timeMs: pitStopAwards.timeMs, points: pitStopAwards.points })
      .from(pitStopAwards)
      .innerJoin(races, eq(races.id, pitStopAwards.raceId))
      .where(scope),
  ]);
  return { stops, awards };
}

/** Stage averages per team for one season (where time is won or lost in a stop). */
export async function listStageAverages(seasonId: number) {
  const { db, seasonIds } = await scoped();
  return db
    .select({ teamId: pitStops.teamId, stage: pitStopStages.stage, avgMs: sql<number>`avg(${pitStopStages.durationMs})::float` })
    .from(pitStopStages)
    .innerJoin(pitStops, eq(pitStops.id, pitStopStages.pitStopId))
    .innerJoin(races, eq(races.id, pitStops.raceId))
    .where(and(eq(races.seasonId, seasonId), inArray(races.seasonId, seasonIds), sql`${pitStopStages.durationMs} > 0`))
    .groupBy(pitStops.teamId, pitStopStages.stage);
}

// --- Races ---------------------------------------------------------------------------------------

export async function getRaceExtended(raceId: number) {
  const { db, raceIds } = await scoped();
  const inScope = (col: Parameters<typeof inArray>[0]) => and(eq(col, raceId), inArray(col, raceIds));
  const [practice, stops, awards] = await Promise.all([
    db
      .select({ p: practiceResults, driver: drivers, team: teams })
      .from(practiceResults)
      .innerJoin(drivers, eq(drivers.id, practiceResults.driverId))
      .innerJoin(teams, eq(teams.id, practiceResults.teamId))
      .where(inScope(practiceResults.raceId))
      .orderBy(asc(practiceResults.session), sql`${practiceResults.bestLapMs} asc nulls last`),
    db
      .select({ s: pitStops, driver: drivers, team: teams })
      .from(pitStops)
      .innerJoin(drivers, eq(drivers.id, pitStops.driverId))
      .innerJoin(teams, eq(teams.id, pitStops.teamId))
      .where(inScope(pitStops.raceId))
      .orderBy(asc(pitStops.durationMs)),
    db
      .select({ a: pitStopAwards, team: teams, driver: drivers })
      .from(pitStopAwards)
      .innerJoin(teams, eq(teams.id, pitStopAwards.teamId))
      .leftJoin(drivers, eq(drivers.id, pitStopAwards.driverId))
      .where(inScope(pitStopAwards.raceId))
      .orderBy(asc(pitStopAwards.position)),
  ]);
  const stopIds = stops.map((s) => s.s.id);
  const stages = stopIds.length
    ? await db
        .select({ pitStopId: pitStopStages.pitStopId, stage: pitStopStages.stage, durationMs: pitStopStages.durationMs })
        .from(pitStopStages)
        .where(inArray(pitStopStages.pitStopId, stopIds))
    : [];
  return { practice, stops, awards, stages };
}


// --- Coverage ------------------------------------------------------------------------------------

/**
 * Which kinds of data the save holds for the completed rounds of a season: the denominator for every
 * "n of m rounds" note and the data-quality panel. Counts distinct races, never rows.
 */
export async function seasonCoverage(seasonId: number) {
  const { db, seasonIds } = await scoped();
  const inSeason = and(eq(races.seasonId, seasonId), inArray(races.seasonId, seasonIds));
  const distinctRaces = sql<number>`count(distinct ${races.id})::int`;
  const [[completed], [qualiLaps], [grid], [stops], [practice]] = await Promise.all([
    db.select({ n: distinctRaces }).from(races).where(and(inSeason, eq(races.completed, true))),
    db
      .select({ n: distinctRaces })
      .from(qualifyingResults)
      .innerJoin(races, eq(races.id, qualifyingResults.raceId))
      .where(and(inSeason, sql`${qualifyingResults.bestLapMs} is not null`)),
    db
      .select({ n: distinctRaces })
      .from(raceResults)
      .innerJoin(races, eq(races.id, raceResults.raceId))
      .where(and(inSeason, eq(raceResults.session, "race"), sql`${raceResults.gridPosition} is not null`)),
    db.select({ n: distinctRaces }).from(pitStops).innerJoin(races, eq(races.id, pitStops.raceId)).where(inSeason),
    db.select({ n: distinctRaces }).from(practiceResults).innerJoin(races, eq(races.id, practiceResults.raceId)).where(inSeason),
  ]);
  return { completed: completed.n, qualiLaps: qualiLaps.n, grid: grid.n, pitStops: stops.n, practice: practice.n };
}
export type SeasonCoverage = Awaited<ReturnType<typeof seasonCoverage>>;
