/**
 * Read-side access to the extended save data. Same rules as data.ts: server-only, and every query is
 * limited to the current workspace through scoped().
 */
import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  careerSnapshots,
  carParts,
  contracts,
  driverAttributes,
  driverCareerRecords,
  driverProfiles,
  drivers,
  driverSnapshotStates,
  facilityHistory,
  financeTransactions,
  partDesigns,
  partDesignStats,
  pitCrewAttributes,
  pitStopAwards,
  pitStops,
  pitStopStages,
  powertrainUsage,
  practiceResults,
  qualifyingResults,
  qualifyingStages,
  raceResults,
  races,
  seasons,
  sourceSnapshots,
  staffAttributes,
  staffMembers,
  teamBudgets,
  teamExpertise,
  teamFacilities,
  teamFinances,
  teamObjectives,
  teams,
  teamSnapshotStates,
} from "@/db/schema";
import type { CareerState } from "@/lib/analytics";
import { scoped } from "./data";
import { chosenTracks } from "./tracks";

/** The stop replaced the front wing (a stage of its own, 7.5 s in the game). */
const wingChange = sql<boolean>`exists (select 1 from ${pitStopStages} w where w.pit_stop_id = ${pitStops.id} and w.stage = 'wing_replacement' and w.duration_ms > 0)`;

export const getSnapshot = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  const [row] = await db
    .select()
    .from(sourceSnapshots)
    .where(and(eq(sourceSnapshots.sourceId, sourceId), inArray(sourceSnapshots.sourceId, sourceIds)));
  return row;
});

/** In-game date of the newest imported save, per career. */
export const saveDates = cache(async (): Promise<Map<number, string | null>> => {
  const { db, sourceIds } = await scoped();
  const rows = await db.select({ id: sourceSnapshots.sourceId, asOf: sourceSnapshots.asOfDate }).from(sourceSnapshots).where(inArray(sourceSnapshots.sourceId, sourceIds));
  return new Map(rows.map((r) => [r.id, r.asOf]));
});

/** True when any career in the workspace holds operations data (contracts, finances, parts, facilities, pit stops). */
export const hasOperationsData = cache(async (): Promise<boolean> => {
  const { db, sourceIds } = await scoped();
  const [row] = await db.select({ id: sourceSnapshots.sourceId }).from(sourceSnapshots).where(inArray(sourceSnapshots.sourceId, sourceIds)).limit(1);
  return Boolean(row);
});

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
      .select({ raceId: practiceResults.raceId, year: seasons.year, round: races.round, raceName: races.name, circuitId: races.circuitId, session: practiceResults.session, bestLapMs: practiceResults.bestLapMs, laps: practiceResults.laps })
      .from(practiceResults)
      .innerJoin(races, eq(races.id, practiceResults.raceId))
      .innerJoin(seasons, eq(seasons.id, races.seasonId))
      .innerJoin(drivers, eq(drivers.id, practiceResults.driverId))
      .where(and(eq(practiceResults.driverId, driverId), inScope))
      .orderBy(desc(seasons.year), asc(races.round), asc(practiceResults.session)),
    db
      .select({ durationMs: pitStops.durationMs, incidentDelayMs: pitStops.incidentDelayMs, wingChange })
      .from(pitStops)
      .innerJoin(drivers, eq(drivers.id, pitStops.driverId))
      .where(and(eq(pitStops.driverId, driverId), inScope)),
  ]);
  const named = await chosenTracks();
  return { profile: profile?.p, attributes, contract, records, practice: practice.map((r) => ({ ...r, raceName: named.get(r.circuitId ?? -1)?.event ?? r.raceName })), stops };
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
      .select({ teamId: pitStops.teamId, driverId: pitStops.driverId, raceId: pitStops.raceId, durationMs: pitStops.durationMs, incidentDelayMs: pitStops.incidentDelayMs, wingChange })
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
/** Seasons of a career with stored pit stops: the game keeps those of the current one, so several come from several saves. */
export async function seasonsWithStops(sourceId: number): Promise<number[]> {
  const { db, seasonIds } = await scoped();
  const rows = await db.selectDistinct({ id: races.seasonId }).from(pitStops).innerJoin(races, eq(races.id, pitStops.raceId)).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(and(eq(seasons.sourceId, sourceId), inArray(races.seasonId, seasonIds)));
  return rows.map((r) => r.id);
}

export async function listSeasonPitStops(of: number | number[]) {
  const { db, seasonIds } = await scoped();
  const scope = and(inArray(races.seasonId, [of].flat()), inArray(races.seasonId, seasonIds));
  const [stops, awards] = await Promise.all([
    db
      .select({ id: pitStops.id, teamId: pitStops.teamId, driverId: pitStops.driverId, raceId: pitStops.raceId, round: races.round, raceName: races.name, circuitId: races.circuitId, lap: pitStops.lap, durationMs: pitStops.durationMs, incidentDelayMs: pitStops.incidentDelayMs, wingChange })
      .from(pitStops)
      .innerJoin(races, eq(races.id, pitStops.raceId))
      .where(scope),
    db
      .select({ teamId: pitStopAwards.teamId, driverId: pitStopAwards.driverId, raceId: pitStopAwards.raceId, position: pitStopAwards.position, timeMs: pitStopAwards.timeMs, points: pitStopAwards.points })
      .from(pitStopAwards)
      .innerJoin(races, eq(races.id, pitStopAwards.raceId))
      .where(scope),
  ]);
  const named = await chosenTracks();
  return { stops: stops.map((r) => ({ ...r, raceName: named.get(r.circuitId ?? -1)?.event ?? r.raceName })), awards };
}

/** Mean time per stage and team over clean stops (no incident, no wing change): where a stop is won or lost. */
export async function listStageAverages(of: number | number[]) {
  const { db, seasonIds } = await scoped();
  return db
    .select({ teamId: pitStops.teamId, stage: pitStopStages.stage, avgMs: sql<number>`avg(${pitStopStages.durationMs})::float`, n: sql<number>`count(*)::int` })
    .from(pitStopStages)
    .innerJoin(pitStops, eq(pitStops.id, pitStopStages.pitStopId))
    .innerJoin(races, eq(races.id, pitStops.raceId))
    .where(and(inArray(races.seasonId, [of].flat()), inArray(races.seasonId, seasonIds), sql`${pitStopStages.durationMs} > 0`, eq(pitStops.incidentDelayMs, 0), sql`not ${wingChange}`))
    .groupBy(pitStops.teamId, pitStopStages.stage);
}

/** Every stage of some stops, for showing single stops in their parts. */
export async function listStagesOf(stopIds: number[]) {
  const { db, seasonIds } = await scoped();
  if (!stopIds.length) return [];
  return db
    .select({ stopId: pitStopStages.pitStopId, stage: pitStopStages.stage, durationMs: pitStopStages.durationMs })
    .from(pitStopStages)
    .innerJoin(pitStops, eq(pitStops.id, pitStopStages.pitStopId))
    .innerJoin(races, eq(races.id, pitStops.raceId))
    .where(and(inArray(pitStopStages.pitStopId, stopIds), inArray(races.seasonId, seasonIds)));
}

// --- Dated states ----------------------------------------------------------------------------------

/** Every stored state of a career, oldest first. */
export async function listSnapshots(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select({
      id: careerSnapshots.id,
      asOfDate: careerSnapshots.asOfDate,
      season: careerSnapshots.season,
      completedRounds: careerSnapshots.completedRounds,
      primaryState: careerSnapshots.primaryState,
      importId: careerSnapshots.importId,
      playerTeamId: careerSnapshots.playerTeamId,
    })
    .from(careerSnapshots)
    .where(and(eq(careerSnapshots.sourceId, sourceId), inArray(careerSnapshots.sourceId, sourceIds)))
    .orderBy(asc(careerSnapshots.asOfDate), asc(careerSnapshots.completedRounds));
}
export type SnapshotRow = Awaited<ReturnType<typeof listSnapshots>>[number];

/** One state in the shape the comparison works on. */
export async function getCareerState(snapshotId: number): Promise<CareerState | null> {
  const { db, sourceIds } = await scoped();
  const [head] = await db
    .select({ asOfDate: careerSnapshots.asOfDate })
    .from(careerSnapshots)
    .where(and(eq(careerSnapshots.id, snapshotId), inArray(careerSnapshots.sourceId, sourceIds)));
  if (!head) return null;
  const [driverRows, teamRows] = await Promise.all([
    db.select().from(driverSnapshotStates).where(eq(driverSnapshotStates.snapshotId, snapshotId)),
    db.select().from(teamSnapshotStates).where(eq(teamSnapshotStates.snapshotId, snapshotId)),
  ]);
  return { asOfDate: head.asOfDate, drivers: driverRows, teams: teamRows };
}

/** Stored balance of every team in every state, with the cash its own ledger had booked by then. */
export async function listTeamBalances(sourceId: number) {
  const { db, sourceIds } = await scoped();
  const rows = await db
    .select({ teamId: teamSnapshotStates.teamId, date: careerSnapshots.asOfDate, balance: teamSnapshotStates.balance, ledger: teamSnapshotStates.ledger, ledgerFrom: careerSnapshots.ledgerFrom })
    .from(teamSnapshotStates)
    .innerJoin(careerSnapshots, eq(careerSnapshots.id, teamSnapshotStates.snapshotId))
    .where(and(eq(careerSnapshots.sourceId, sourceId), inArray(careerSnapshots.sourceId, sourceIds)))
    .orderBy(asc(careerSnapshots.asOfDate), asc(careerSnapshots.completedRounds));
  return rows.flatMap((r) => (r.balance == null ? [] : [{ ...r, balance: r.balance }]));
}

/** A driver's stored state at every date: ratings, contract and value over time. */
export async function listDriverStates(driverId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select({ date: careerSnapshots.asOfDate, state: driverSnapshotStates })
    .from(driverSnapshotStates)
    .innerJoin(careerSnapshots, eq(careerSnapshots.id, driverSnapshotStates.snapshotId))
    .where(and(eq(driverSnapshotStates.driverId, driverId), inArray(careerSnapshots.sourceId, sourceIds)))
    .orderBy(asc(careerSnapshots.asOfDate), asc(careerSnapshots.completedRounds));
}

// --- Team records ----------------------------------------------------------------------------------

export async function listBudgets(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(teamBudgets)
    .where(and(eq(teamBudgets.sourceId, sourceId), inArray(teamBudgets.sourceId, sourceIds)))
    .orderBy(asc(teamBudgets.season));
}
export type BudgetRow = Awaited<ReturnType<typeof listBudgets>>[number];

export async function listObjectives(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(teamObjectives)
    .where(and(eq(teamObjectives.sourceId, sourceId), inArray(teamObjectives.sourceId, sourceIds)))
    .orderBy(asc(teamObjectives.season));
}

/** Parts fitted to each car with the design they come from. */
export async function listCarParts(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select({ teamId: carParts.teamId, car: carParts.car, partType: carParts.partType, condition: carParts.condition, fault: carParts.fault, designId: carParts.designId, designNumber: partDesigns.designNumber })
    .from(carParts)
    .leftJoin(partDesigns, eq(partDesigns.id, carParts.designId))
    .where(and(eq(carParts.sourceId, sourceId), inArray(carParts.sourceId, sourceIds)));
}

export async function listPowertrain(seasonId: number) {
  const { db, seasonIds } = await scoped();
  return db
    .select({ raceId: powertrainUsage.raceId, round: races.round, teamId: powertrainUsage.teamId, car: powertrainUsage.car, engines: powertrainUsage.engines, ers: powertrainUsage.ers, gearboxes: powertrainUsage.gearboxes })
    .from(powertrainUsage)
    .innerJoin(races, eq(races.id, powertrainUsage.raceId))
    .where(and(eq(races.seasonId, seasonId), inArray(races.seasonId, seasonIds)))
    .orderBy(asc(races.round));
}

export async function listExpertise(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(teamExpertise)
    .where(and(eq(teamExpertise.sourceId, sourceId), inArray(teamExpertise.sourceId, sourceIds)));
}

export async function listPitCrewAttributes(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(pitCrewAttributes)
    .where(and(eq(pitCrewAttributes.sourceId, sourceId), inArray(pitCrewAttributes.sourceId, sourceIds)));
}

export async function listFacilityHistory(sourceId: number) {
  const { db, sourceIds } = await scoped();
  return db
    .select()
    .from(facilityHistory)
    .where(and(eq(facilityHistory.sourceId, sourceId), inArray(facilityHistory.sourceId, sourceIds)))
    .orderBy(desc(facilityHistory.completedDate));
}

// --- Races ---------------------------------------------------------------------------------------

export async function getRaceExtended(raceId: number) {
  const { db, raceIds } = await scoped();
  const inScope = (col: Parameters<typeof inArray>[0]) => and(eq(col, raceId), inArray(col, raceIds));
  const [practice, stops, awards, stages] = await Promise.all([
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
    db
      .select({ s: qualifyingStages, driver: drivers, team: teams })
      .from(qualifyingStages)
      .innerJoin(drivers, eq(drivers.id, qualifyingStages.driverId))
      .innerJoin(teams, eq(teams.id, qualifyingStages.teamId))
      .where(inScope(qualifyingStages.raceId))
      .orderBy(asc(qualifyingStages.stage), asc(qualifyingStages.position)),
  ]);
  const stopIds = stops.map((s) => s.s.id);
  const stopStages = stopIds.length
    ? await db
        .select({ pitStopId: pitStopStages.pitStopId, stage: pitStopStages.stage, durationMs: pitStopStages.durationMs })
        .from(pitStopStages)
        .where(inArray(pitStopStages.pitStopId, stopIds))
    : [];
  return { practice, stops, awards, stages, stopStages };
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
