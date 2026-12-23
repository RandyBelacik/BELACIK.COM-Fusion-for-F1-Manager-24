/**
 * Writes the extended data of a dataset (see the "Extended save data" block in src/db/schema.ts).
 *
 * Three kinds of facts, three rules:
 * - current state (ratings, contracts, staff, balances, facilities, fitted parts, expertise, pit crews): replaced by the
 *   newest state only, because the game overwrites it too. Earlier states live on in the career snapshots;
 * - session detail of a race (practice, pit stops, awards, power units): per race and kind, the newest state
 *   replaces what it delivers and an older one fills what is missing. Nothing is deleted for being absent: the
 *   game clears this detail at the turn of the year;
 * - dated records (transactions, part designs, budgets, objectives, season records, facility upgrades): the file
 *   is authoritative for the period it covers, everything before that is kept.
 * Runs inside the import transaction.
 */
import { and, eq, gte, inArray, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  carParts,
  circuits,
  contracts,
  driverAttributes,
  driverCareerRecords,
  driverProfiles,
  facilityHistory,
  financeTransactions,
  partDesigns,
  partDesignStats,
  pastRaces,
  pastResults,
  pastStandings,
  pastTeamTotals,
  pitCrewAttributes,
  pitStopAwards,
  pitStops,
  pitStopStages,
  powertrainUsage,
  practiceResults,
  sourceSnapshots,
  staffAttributes,
  staffMembers,
  teamBudgets,
  teamExpertise,
  teamFacilities,
  teamFinances,
  teamObjectives,
} from "@/db/schema";
import type { CanonicalBefore, CanonicalDataset } from "./canonical";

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

export async function persistExtras(tx: Db, ds: CanonicalDataset, sourceId: number, ids: IdMaps, head: boolean): Promise<Record<string, Counts>> {
  const need = (m: Map<string, number>, ref: string, what: string) => {
    const id = m.get(ref);
    if (id === undefined) throw new Error(`Unresolved ${what} ref ${ref}`);
    return id;
  };
  const driver = (ref: string) => need(ids.driverIds, ref, "driver");
  const team = (ref: string) => need(ids.teamIds, ref, "team");
  const entities: Record<string, Counts> = {};

  // Session detail of races --------------------------------------------------------------------
  const practiceRows: (typeof practiceResults.$inferInsert)[] = [];
  const awardRows: (typeof pitStopAwards.$inferInsert)[] = [];
  const powertrainRows: (typeof powertrainUsage.$inferInsert)[] = [];
  const stopRows: { row: typeof pitStops.$inferInsert; stages: { stage: string; durationMs: number }[] }[] = [];
  for (const season of ds.seasons) {
    for (const race of season.races) {
      if (!race.practice.length && !race.pitStops.length && !race.pitStopAwards.length && !race.powertrain.length) continue;
      const raceId = need(ids.raceIds, `${season.year}|${race.ref}`, "race");
      for (const p of race.practice) practiceRows.push({ sourceId, raceId, session: p.session, driverId: driver(p.driverRef), teamId: team(p.teamRef), bestLapMs: p.bestLapMs ?? null, laps: p.laps ?? null, timeOnTrackS: p.timeOnTrackS ?? null, tyreCode: p.tyreCode ?? null });
      for (const s of race.pitStops) {
        stopRows.push({
          row: { sourceId, raceId, driverId: driver(s.driverRef), teamId: team(s.teamRef), stop: s.stop, lap: s.lap ?? null, durationMs: s.durationMs, incidentDelayMs: s.incidentDelayMs },
          stages: s.stages,
        });
      }
      for (const a of race.pitStopAwards) awardRows.push({ sourceId, raceId, teamId: team(a.teamRef), driverId: a.driverRef ? driver(a.driverRef) : null, position: a.position, timeMs: a.timeMs ?? null, points: a.points });
      for (const p of race.powertrain) powertrainRows.push({ sourceId, raceId, teamId: team(p.teamRef), car: p.car, engines: p.engines, ers: p.ers, gearboxes: p.gearboxes });
    }
  }
  /** Clears the races a kind is delivered for (newest state) or returns only rows of races that lack it. */
  const settle = async <R,>(table: typeof practiceResults | typeof pitStops | typeof pitStopAwards | typeof powertrainUsage, rows: R[], raceOf: (row: R) => number): Promise<R[]> => {
    const raceIds = [...new Set(rows.map(raceOf))];
    if (!raceIds.length) return rows;
    if (head) {
      await tx.delete(table).where(inArray(table.raceId, raceIds));
      return rows;
    }
    const have = new Set((await tx.selectDistinct({ id: table.raceId }).from(table).where(inArray(table.raceId, raceIds))).map((r) => r.id));
    return rows.filter((r) => !have.has(raceOf(r)));
  };
  const practice = await settle(practiceResults, practiceRows, (r) => r.raceId);
  const awards = await settle(pitStopAwards, awardRows, (r) => r.raceId);
  const powertrain = await settle(powertrainUsage, powertrainRows, (r) => r.raceId);
  const stops = await settle(pitStops, stopRows, (r) => r.row.raceId);
  entities.practiceResults = await insertAll(tx, practiceResults, practice);
  entities.pitStopAwards = await insertAll(tx, pitStopAwards, awards);
  entities.powertrainUsage = await insertAll(tx, powertrainUsage, powertrain);
  let stageCount = 0;
  for (let i = 0; i < stops.length; i += CHUNK) {
    const chunk = stops.slice(i, i + CHUNK);
    const inserted = await tx.insert(pitStops).values(chunk.map((c) => c.row)).returning({ id: pitStops.id });
    const stages = chunk.flatMap((c, j) => c.stages.map((s) => ({ pitStopId: inserted[j].id, stage: s.stage, durationMs: s.durationMs })));
    stageCount += stages.length;
    for (let k = 0; k < stages.length; k += CHUNK) await tx.insert(pitStopStages).values(stages.slice(k, k + CHUNK));
  }
  entities.pitStops = { extracted: stops.length, inserted: stops.length, updated: 0, skipped: 0 };
  entities.pitStopStages = { extracted: stageCount, inserted: stageCount, updated: 0, skipped: 0 };

  if (!ds.extras) return entities;
  const x = { ...ds.extras };
  if (head) {
    // Child rows (attributes, stats) cascade from their parents.
    for (const t of [sourceSnapshots, driverProfiles, driverAttributes, contracts, staffMembers, teamFinances, teamFacilities, teamExpertise, pitCrewAttributes, carParts]) {
      await tx.delete(t).where(eq(t.sourceId, sourceId));
    }
    await tx.insert(sourceSnapshots).values({ sourceId, asOfDate: x.asOfDate ?? null, playerTeamId: x.playerTeamRef ? team(x.playerTeamRef) : null });
  } else {
    Object.assign(x, { driverProfiles: [], staff: [], contracts: [], teamFinances: [], facilities: [], expertise: [], pitCrews: [], carParts: [] });
  }

  // Dated records: the file is authoritative from its first transaction on.
  const from = x.transactions.reduce<string | null>((m, t) => (m === null || t.date < m ? t.date : m), null);
  if (from) {
    if (head) await tx.delete(financeTransactions).where(and(eq(financeTransactions.sourceId, sourceId), gte(financeTransactions.txnDate, from)));
    else {
      const covered = await tx.selectDistinct({ y: sql<string>`to_char(${financeTransactions.txnDate}, 'YYYY')` }).from(financeTransactions).where(eq(financeTransactions.sourceId, sourceId));
      const years = new Set(covered.map((r) => r.y));
      x.transactions = x.transactions.filter((t) => !years.has(t.date.slice(0, 4)));
    }
  }
  if (head) {
    const refs = x.partDesigns.map((d) => d.ref);
    for (let i = 0; i < refs.length; i += CHUNK) await tx.delete(partDesigns).where(and(eq(partDesigns.sourceId, sourceId), inArray(partDesigns.sourceRef, refs.slice(i, i + CHUNK))));
    if (from) await tx.delete(partDesigns).where(and(eq(partDesigns.sourceId, sourceId), gte(partDesigns.createdDate, from)));
    await tx.update(partDesigns).set({ fitted: 0 }).where(eq(partDesigns.sourceId, sourceId));
  } else if (x.partDesigns.length) {
    const have = new Set((await tx.select({ ref: partDesigns.sourceRef }).from(partDesigns).where(eq(partDesigns.sourceId, sourceId))).map((r) => r.ref));
    x.partDesigns = x.partDesigns.filter((d) => !have.has(d.ref)).map((d) => ({ ...d, fitted: 0 }));
  }

  // Per-season records: the newest state replaces the seasons it delivers, an older one adds missing seasons.
  const seasonRows = async <R extends { season: number }>(table: typeof teamBudgets | typeof teamObjectives, rows: R[]): Promise<R[]> => {
    if (!rows.length) return rows;
    if (head) {
      await tx.delete(table).where(and(eq(table.sourceId, sourceId), inArray(table.season, [...new Set(rows.map((r) => r.season))])));
      return rows;
    }
    const have = new Set((await tx.selectDistinct({ s: table.season }).from(table).where(eq(table.sourceId, sourceId))).map((r) => r.s));
    return rows.filter((r) => !have.has(r.season));
  };
  const budgets = await seasonRows(teamBudgets, x.budgets);
  const objectives = await seasonRows(teamObjectives, x.objectives);
  if (x.careerRecords.length) {
    const mine = eq(driverCareerRecords.sourceId, sourceId);
    if (head) {
      const years = [...new Set(x.careerRecords.flatMap((r) => (r.season ? [r.season] : [])))];
      await tx.delete(driverCareerRecords).where(and(mine, or(eq(driverCareerRecords.scope, "before_game"), years.length ? inArray(driverCareerRecords.season, years) : undefined)));
    } else {
      const have = new Set((await tx.selectDistinct({ s: driverCareerRecords.season }).from(driverCareerRecords).where(mine)).map((r) => r.s));
      x.careerRecords = x.careerRecords.filter((r) => r.scope === "season" && !have.has(r.season ?? null));
    }
  }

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
      mentality: p.mentality ?? null,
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
          progress: d.progress ?? null,
          season: x.asOfDate ? Number(x.asOfDate.slice(0, 4)) : null,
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
  entities.carParts = await insertAll(
    tx,
    carParts,
    x.carParts.map((p) => ({ teamId: team(p.teamRef), sourceId, car: p.car, partType: p.partType, designId: p.designRef ? need(designIds, p.designRef, "part design") : null, condition: p.condition ?? null, fault: p.fault ?? null })),
  );
  entities.teamExpertise = await insertAll(tx, teamExpertise, x.expertise.map((e) => ({ teamId: team(e.teamRef), sourceId, partType: e.partType, stat: e.stat, value: e.value, seasonStart: e.seasonStart })));
  entities.pitCrewAttributes = await insertAll(tx, pitCrewAttributes, x.pitCrews.map((p) => ({ teamId: team(p.teamRef), sourceId, attribute: p.attribute, value: p.value, monthStart: p.monthStart ?? null })));
  entities.teamBudgets = await insertAll(tx, teamBudgets, budgets.map((b) => ({ teamId: team(b.teamRef), sourceId, season: b.season, openingBalance: b.openingBalance, income: b.income, spending: b.spending, categories: b.categories })));
  entities.teamObjectives = await insertAll(tx, teamObjectives, objectives.map((o) => ({ teamId: team(o.teamRef), sourceId, season: o.season, targetPosition: o.targetPosition, outcome: o.outcome ?? null })));
  const events = x.facilityHistory.map((f) => ({ teamId: team(f.teamRef), sourceId, facility: f.facility, level: f.level, completedDate: f.completedDate }));
  let added = 0;
  for (let i = 0; i < events.length; i += CHUNK) added += (await tx.insert(facilityHistory).values(events.slice(i, i + CHUNK)).onConflictDoNothing().returning({ id: facilityHistory.id })).length;
  if (x.before) Object.assign(entities, await persistBefore(tx, x.before, sourceId, ids));
  entities.facilityHistory = { extracted: events.length, inserted: added, updated: 0, skipped: events.length - added };
  return entities;
}

/**
 * The time before the career never changes, so nothing is replaced: every save adds the rows that are still missing. The
 * game drops people who left it, and a later save therefore holds fewer of them. A person who joins the career afterwards
 * gets the link to their driver.
 */
async function persistBefore(tx: Db, b: CanonicalBefore, sourceId: number, ids: IdMaps): Promise<Record<string, Counts>> {
  const link = (m: Map<string, number>, ref: string | null | undefined) => (ref == null ? null : (m.get(ref) ?? null));
  const counts = (extracted: number, inserted: number): Counts => ({ extracted, inserted, updated: 0, skipped: extracted - inserted });
  const circuitIds = new Map((await tx.select({ id: circuits.id, ref: circuits.sourceRef }).from(circuits).where(eq(circuits.sourceId, sourceId))).map((r) => [r.ref, r.id]));

  const finals = b.finals.map((f) => ({ sourceId, season: f.season, championship: f.table, sourceRef: f.ref, name: f.name, driverId: link(ids.driverIds, f.driverRef), teamId: link(ids.teamIds, f.teamRef), position: f.position, points: f.points, engine: f.engine ?? null }));
  let addedFinals = 0;
  for (let i = 0; i < finals.length; i += CHUNK)
    addedFinals += (await tx.insert(pastStandings).values(finals.slice(i, i + CHUNK))
      .onConflictDoUpdate({ target: [pastStandings.sourceId, pastStandings.season, pastStandings.championship, pastStandings.sourceRef], set: { driverId: sql`coalesce(excluded.driver_id, ${pastStandings.driverId})` } })
      .returning({ fresh: sql<boolean>`(xmax = 0)` })).filter((r) => r.fresh).length;

  let addedRaces = 0;
  let addedResults = 0;
  let resultCount = 0;
  for (let i = 0; i < b.races.length; i += CHUNK) {
    const chunk = b.races.slice(i, i + CHUNK);
    const rows = await tx.insert(pastRaces)
      .values(chunk.map((r) => ({ sourceId, sourceRef: r.ref, season: r.season, name: r.name, raceDate: r.raceDate ?? null, circuitId: link(circuitIds, r.circuitRef) })))
      .onConflictDoUpdate({ target: [pastRaces.sourceId, pastRaces.season, pastRaces.sourceRef], set: { circuitId: sql`coalesce(excluded.circuit_id, ${pastRaces.circuitId})` } })
      .returning({ id: pastRaces.id, ref: pastRaces.sourceRef, season: pastRaces.season, fresh: sql<boolean>`(xmax = 0)` });
    addedRaces += rows.filter((r) => r.fresh).length;
    const at = new Map(rows.map((r) => [`${r.season}|${r.ref}`, r.id]));
    const results = chunk.flatMap((r) => r.results.map((x) => ({ raceId: at.get(`${r.season}|${r.ref}`)!, sourceRef: x.ref, name: x.name, driverId: link(ids.driverIds, x.driverRef), teamId: link(ids.teamIds, x.teamRef), position: x.position, grid: x.grid ?? null, points: x.points ?? null, retired: x.retired })));
    resultCount += results.length;
    for (let k = 0; k < results.length; k += CHUNK)
      addedResults += (await tx.insert(pastResults).values(results.slice(k, k + CHUNK))
        .onConflictDoUpdate({ target: [pastResults.raceId, pastResults.sourceRef], set: { driverId: sql`coalesce(excluded.driver_id, ${pastResults.driverId})` } })
        .returning({ fresh: sql<boolean>`(xmax = 0)` })).filter((r) => r.fresh).length;
  }
  const totals = b.teams.flatMap(({ teamRef, ...t }) => (ids.teamIds.has(teamRef) ? [{ teamId: ids.teamIds.get(teamRef)!, sourceId, ...t }] : []));
  const addedTotals = totals.length ? (await tx.insert(pastTeamTotals).values(totals).onConflictDoNothing().returning({ id: pastTeamTotals.teamId })).length : 0;
  return { pastStandings: counts(finals.length, addedFinals), pastRaces: counts(b.races.length, addedRaces), pastResults: counts(resultCount, addedResults), pastTeamTotals: counts(totals.length, addedTotals) };
}
