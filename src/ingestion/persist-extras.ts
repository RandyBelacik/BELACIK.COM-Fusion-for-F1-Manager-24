/**
 * Writes the extended data of a dataset (see the "Extended save data" block in src/db/schema.ts).
 *
 * Snapshot data is replaced as a whole on every import of the source: the game overwrites it too,
 * so keeping old rows would show contracts, ratings or balances that no longer exist. Practice and pit
 * stop rows of the imported races are replaced the same way. Runs inside the import transaction.
 */
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  contracts,
  driverAttributes,
  driverCareerRecords,
  driverProfiles,
  financeTransactions,
  partDesigns,
  partDesignStats,
  pitStopAwards,
  pitStops,
  pitStopStages,
  practiceResults,
  sourceSnapshots,
  staffAttributes,
  staffMembers,
  teamFacilities,
  teamFinances,
} from "@/db/schema";
import type { CanonicalDataset } from "./canonical";

type Counts = { extracted: number; inserted: number; updated: number; skipped: number };
const CHUNK = 500;

async function insertAll<T extends { $inferInsert: unknown }>(tx: Db, table: T, rows: T["$inferInsert"][]): Promise<Counts> {
  for (let i = 0; i < rows.length; i += CHUNK) await tx.insert(table as never).values(rows.slice(i, i + CHUNK) as never);
  return { extracted: rows.length, inserted: rows.length, updated: 0, skipped: 0 };
}

export type IdMaps = {
  driverIds: Map<string, number>;
  teamIds: Map<string, number>;
  /** key `${year}|${raceRef}` */
  raceIds: Map<string, number>;
};

export async function persistExtras(tx: Db, ds: CanonicalDataset, sourceId: number, ids: IdMaps): Promise<Record<string, Counts>> {
  const need = (m: Map<string, number>, ref: string, what: string) => {
    const id = m.get(ref);
    if (id === undefined) throw new Error(`Unresolved ${what} ref ${ref}`);
    return id;
  };
  const driver = (ref: string) => need(ids.driverIds, ref, "driver");
  const team = (ref: string) => need(ids.teamIds, ref, "team");
  const entities: Record<string, Counts> = {};

  // Replace: everything of this source in the extended tables. Child tables (attributes, stages,
  // design stats) cascade from their parents.
  for (const t of [sourceSnapshots, driverProfiles, driverAttributes, contracts, staffMembers, driverCareerRecords, teamFinances, financeTransactions, teamFacilities, partDesigns, practiceResults, pitStops, pitStopAwards]) {
    await tx.delete(t).where(eq(t.sourceId, sourceId));
  }

  // Session detail of races --------------------------------------------------------------------
  const practiceRows: (typeof practiceResults.$inferInsert)[] = [];
  const awardRows: (typeof pitStopAwards.$inferInsert)[] = [];
  const stopRows: { row: typeof pitStops.$inferInsert; stages: { stage: string; durationMs: number }[] }[] = [];
  for (const season of ds.seasons) {
    for (const race of season.races) {
      if (!race.practice.length && !race.pitStops.length && !race.pitStopAwards.length) continue;
      const raceId = need(ids.raceIds, `${season.year}|${race.ref}`, "race");
      for (const p of race.practice) practiceRows.push({ sourceId, raceId, session: p.session, driverId: driver(p.driverRef), teamId: team(p.teamRef), bestLapMs: p.bestLapMs ?? null, laps: p.laps ?? null, timeOnTrackS: p.timeOnTrackS ?? null });
      for (const s of race.pitStops) {
        stopRows.push({
          row: { sourceId, raceId, driverId: driver(s.driverRef), teamId: team(s.teamRef), stop: s.stop, lap: s.lap ?? null, durationMs: s.durationMs, incidentDelayMs: s.incidentDelayMs },
          stages: s.stages,
        });
      }
      for (const a of race.pitStopAwards) awardRows.push({ sourceId, raceId, teamId: team(a.teamRef), driverId: a.driverRef ? driver(a.driverRef) : null, position: a.position, timeMs: a.timeMs ?? null, points: a.points });
    }
  }
  entities.practiceResults = await insertAll(tx, practiceResults, practiceRows);
  entities.pitStopAwards = await insertAll(tx, pitStopAwards, awardRows);
  let stageCount = 0;
  for (let i = 0; i < stopRows.length; i += CHUNK) {
    const chunk = stopRows.slice(i, i + CHUNK);
    const inserted = await tx.insert(pitStops).values(chunk.map((c) => c.row)).returning({ id: pitStops.id });
    const stages = chunk.flatMap((c, j) => c.stages.map((s) => ({ pitStopId: inserted[j].id, stage: s.stage, durationMs: s.durationMs })));
    stageCount += stages.length;
    for (let k = 0; k < stages.length; k += CHUNK) await tx.insert(pitStopStages).values(stages.slice(k, k + CHUNK));
  }
  entities.pitStops = { extracted: stopRows.length, inserted: stopRows.length, updated: 0, skipped: 0 };
  entities.pitStopStages = { extracted: stageCount, inserted: stageCount, updated: 0, skipped: 0 };

  const x = ds.extras;
  if (!x) return entities;

  await tx.insert(sourceSnapshots).values({ sourceId, asOfDate: x.asOfDate ?? null, playerTeamId: x.playerTeamRef ? team(x.playerTeamRef) : null });

  entities.driverProfiles = await insertAll(
    tx,
    driverProfiles,
    x.driverProfiles.map((p) => ({
      driverId: driver(p.driverRef),
      sourceId,
      marketability: p.marketability ?? null,
      aggression: p.aggression ?? null,
      improvability: p.improvability ?? null,
      retirementAge: p.retirementAge ?? null,
      retired: p.retired ?? null,
      superLicence: p.superLicence ?? null,
    })),
  );
  entities.driverAttributes = await insertAll(
    tx,
    driverAttributes,
    x.driverProfiles.flatMap((p) => p.attributes.map((a) => ({ driverId: driver(p.driverRef), sourceId, attribute: a.key, value: Math.round(a.value), max: a.max ?? null }))),
  );

  const staffIds = new Map<string, number>();
  if (x.staff.length) {
    for (let i = 0; i < x.staff.length; i += CHUNK) {
      const chunk = x.staff.slice(i, i + CHUNK);
      const rows = await tx
        .insert(staffMembers)
        .values(chunk.map((s) => ({ sourceId, sourceRef: s.ref, role: s.role, firstName: s.firstName, lastName: s.lastName, nationality: s.nationality ?? null, dateOfBirth: s.dateOfBirth ?? null })))
        .returning({ id: staffMembers.id, ref: staffMembers.sourceRef });
      for (const r of rows) staffIds.set(r.ref, r.id);
    }
  }
  entities.staffMembers = { extracted: x.staff.length, inserted: x.staff.length, updated: 0, skipped: 0 };
  entities.staffAttributes = await insertAll(
    tx,
    staffAttributes,
    x.staff.flatMap((s) => s.attributes.map((a) => ({ staffId: need(staffIds, s.ref, "staff"), sourceId, attribute: a.key, value: Math.round(a.value), max: a.max ?? null }))),
  );
  entities.contracts = await insertAll(
    tx,
    contracts,
    x.contracts.map((c) => ({
      sourceId,
      teamId: team(c.teamRef),
      driverId: c.driverRef ? driver(c.driverRef) : null,
      staffId: c.staffRef ? need(staffIds, c.staffRef, "staff") : null,
      positionInTeam: c.positionInTeam,
      startDate: c.startDate ?? null,
      endSeason: c.endSeason ?? null,
      salary: c.salary ?? null,
      startingBonus: c.startingBonus ?? null,
      raceBonus: c.raceBonus ?? null,
      raceBonusTargetPosition: c.raceBonusTargetPosition ?? null,
    })),
  );
  entities.careerRecords = await insertAll(
    tx,
    driverCareerRecords,
    x.careerRecords.map((r) => ({
      sourceId,
      driverId: driver(r.driverRef),
      scope: r.scope,
      series: r.series,
      season: r.season ?? null,
      teamId: r.teamRef ? team(r.teamRef) : null,
      starts: r.starts,
      finishes: r.finishes ?? null,
      wins: r.wins,
      podiums: r.podiums,
      poles: r.poles ?? null,
      points: r.points,
      pointsFinishes: r.pointsFinishes ?? null,
      fastestLaps: r.fastestLaps ?? null,
      sprintWins: r.sprintWins ?? null,
      championships: r.championships ?? null,
      bestChampionshipPosition: r.bestChampionshipPosition ?? null,
      bestFinish: r.bestFinish ?? null,
      firstRaceYear: r.firstRaceYear ?? null,
      firstWinYear: r.firstWinYear ?? null,
    })),
  );
  entities.teamFinances = await insertAll(tx, teamFinances, x.teamFinances.map((f) => ({ teamId: team(f.teamRef), sourceId, balance: f.balance })));
  entities.financeTransactions = await insertAll(
    tx,
    financeTransactions,
    x.transactions.map((t) => ({ sourceId, teamId: team(t.teamRef), txnDate: t.date, amount: t.amount, category: t.category, affectsCostCap: t.affectsCostCap ?? null })),
  );
  entities.teamFacilities = await insertAll(tx, teamFacilities, x.facilities.map((f) => ({ teamId: team(f.teamRef), sourceId, facility: f.facility, level: f.level, condition: f.condition ?? null })));

  const designIds = new Map<string, number>();
  for (let i = 0; i < x.partDesigns.length; i += CHUNK) {
    const chunk = x.partDesigns.slice(i, i + CHUNK);
    const rows = await tx
      .insert(partDesigns)
      .values(
        chunk.map((d) => ({
          sourceId,
          sourceRef: d.ref,
          teamId: team(d.teamRef),
          partType: d.partType,
          designNumber: d.designNumber,
          createdDate: d.createdDate ?? null,
          completedDate: d.completedDate ?? null,
          designCost: d.designCost ?? null,
          buildCost: d.buildCost ?? null,
          fitted: d.fitted,
        })),
      )
      .returning({ id: partDesigns.id, ref: partDesigns.sourceRef });
    for (const r of rows) designIds.set(r.ref, r.id);
  }
  entities.partDesigns = { extracted: x.partDesigns.length, inserted: x.partDesigns.length, updated: 0, skipped: 0 };
  entities.partDesignStats = await insertAll(
    tx,
    partDesignStats,
    x.partDesigns.flatMap((d) => d.stats.map((s) => ({ designId: need(designIds, d.ref, "part design"), stat: s.stat, value: s.value, unitValue: s.unitValue ?? null }))),
  );
  return entities;
}
