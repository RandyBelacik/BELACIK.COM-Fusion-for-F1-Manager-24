/**
 * Writes a validated CanonicalDataset into PostgreSQL inside ONE transaction.
 * Either every row of an import is stored, or none is.
 *
 * Counting rules (shown in the import summary):
 * - inserted: the row did not exist (matched on its natural key).
 * - updated:  the row existed and at least one stored value changed.
 * - skipped:  the row existed with identical values (no write).
 */
import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import {
  circuits,
  dataSources,
  drivers,
  qualifyingResults,
  raceResults,
  races,
  seasons,
  teams,
  type ImportSummaryJson,
} from "@/db/schema";
import type { CanonicalDataset } from "./canonical";
import { persistExtras } from "./persist-extras";

type Counts = { extracted: number; inserted: number; updated: number; skipped: number };
const CHUNK = 500;

function changed(cols: PgColumn[]): SQL {
  return sql.join(
    cols.map((c) => sql`${c} IS DISTINCT FROM excluded.${sql.identifier(c.name)}`),
    sql` OR `,
  );
}

/**
 * INSERT ... ON CONFLICT DO UPDATE ... WHERE (something changed) RETURNING (xmax = 0).
 * Rows that come back with inserted=true are new, inserted=false were updated, and rows that
 * do not come back were unchanged.
 */
async function upsert<T extends PgTable>(
  tx: Db,
  table: T,
  rows: T["$inferInsert"][],
  target: PgColumn[],
  updateCols: PgColumn[],
): Promise<Counts> {
  const counts: Counts = { extracted: rows.length, inserted: 0, updated: 0, skipped: 0 };
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const set = Object.fromEntries(updateCols.map((c) => [toKey(table, c), sql`excluded.${sql.identifier(c.name)}`]));
    const returned = (await tx
      .insert(table)
      .values(chunk as never)
      .onConflictDoUpdate({ target, set: set as never, setWhere: changed(updateCols) })
      .returning({ inserted: sql<boolean>`(xmax = 0)` })) as { inserted: boolean }[];
    for (const r of returned) {
      if (r.inserted) counts.inserted++;
      else counts.updated++;
    }
    counts.skipped += chunk.length - returned.length;
  }
  return counts;
}

/** Maps a column object back to its property key on the table (drizzle `set` expects keys). */
function toKey(table: PgTable, col: PgColumn): string {
  for (const [key, value] of Object.entries(table)) if (value === col) return key;
  throw new Error(`Column ${col.name} not found on table`);
}

function add(a: Counts, b: Counts): Counts {
  return {
    extracted: a.extracted + b.extracted,
    inserted: a.inserted + b.inserted,
    updated: a.updated + b.updated,
    skipped: a.skipped + b.skipped,
  };
}
const zero = (): Counts => ({ extracted: 0, inserted: 0, updated: 0, skipped: 0 });

export type PersistResult = { sourceId: number; summary: ImportSummaryJson; totals: Counts };

export async function persistDataset(db: Db, ds: CanonicalDataset, importId: number, workspaceId: number): Promise<PersistResult> {
  return db.transaction(async (tx0) => {
    const tx = tx0 as unknown as Db;
    const [src] = await tx
      .insert(dataSources)
      .values({ ...ds.source, workspaceId })
      .onConflictDoUpdate({ target: [dataSources.workspaceId, dataSources.slug], set: { name: ds.source.name } })
      .returning({ id: dataSources.id, game: dataSources.game, kind: dataSources.kind });
    if (src.game !== ds.source.game || src.kind !== ds.source.kind) {
      throw new Error(`Source '${ds.source.slug}' already exists for ${src.game}/${src.kind}; refusing to mix sources.`);
    }
    const sourceId = src.id;
    const entities: ImportSummaryJson["entities"] = {};

    entities.drivers = await upsert(
      tx,
      drivers,
      ds.drivers.map((d) => ({
        sourceId,
        sourceRef: d.ref,
        firstName: d.firstName,
        lastName: d.lastName,
        abbreviation: d.abbreviation ?? null,
        nationality: d.nationality ?? null,
        dateOfBirth: d.dateOfBirth ?? null,
        racingNumber: d.racingNumber ?? null,
      })),
      [drivers.sourceId, drivers.sourceRef],
      [drivers.firstName, drivers.lastName, drivers.abbreviation, drivers.nationality, drivers.dateOfBirth, drivers.racingNumber],
    );
    entities.teams = await upsert(
      tx,
      teams,
      ds.teams.map((t) => ({ sourceId, sourceRef: t.ref, name: t.name, nationality: t.nationality ?? null, color: t.color ?? null })),
      [teams.sourceId, teams.sourceRef],
      [teams.name, teams.nationality, teams.color],
    );
    entities.circuits = await upsert(
      tx,
      circuits,
      ds.circuits.map((c) => ({ sourceId, sourceRef: c.ref, name: c.name, country: c.country ?? null })),
      [circuits.sourceId, circuits.sourceRef],
      [circuits.name, circuits.country],
    );

    const driverIds = new Map(
      (await tx.select({ id: drivers.id, ref: drivers.sourceRef }).from(drivers).where(eq(drivers.sourceId, sourceId))).map((r) => [r.ref, r.id]),
    );
    const teamIds = new Map(
      (await tx.select({ id: teams.id, ref: teams.sourceRef }).from(teams).where(eq(teams.sourceId, sourceId))).map((r) => [r.ref, r.id]),
    );
    const circuitIds = new Map(
      (await tx.select({ id: circuits.id, ref: circuits.sourceRef }).from(circuits).where(eq(circuits.sourceId, sourceId))).map((r) => [r.ref, r.id]),
    );
    const need = (m: Map<string, number>, ref: string, what: string) => {
      const id = m.get(ref);
      if (id === undefined) throw new Error(`Unresolved ${what} ref ${ref}`);
      return id;
    };

    let seasonCounts = zero();
    let raceCounts = zero();
    let resultCounts = zero();
    let qualiCounts = zero();
    const allRaceIds = new Map<string, number>();

    for (const season of ds.seasons) {
      seasonCounts = add(
        seasonCounts,
        await upsert(tx, seasons, [{ sourceId, year: season.year, status: season.status, lastImportId: importId }], [seasons.sourceId, seasons.year], [seasons.status]),
      );
      const [{ id: seasonId }] = await tx
        .update(seasons)
        .set({ lastImportId: importId })
        .where(and(eq(seasons.sourceId, sourceId), eq(seasons.year, season.year)))
        .returning({ id: seasons.id });

      raceCounts = add(
        raceCounts,
        await upsert(
          tx,
          races,
          season.races.map((r) => ({
            seasonId,
            sourceRef: r.ref,
            round: r.round,
            name: r.name,
            country: r.country ?? null,
            circuitId: r.circuitRef ? need(circuitIds, r.circuitRef, "circuit") : null,
            raceDate: r.raceDate ?? null,
            hasSprint: r.hasSprint,
            completed: r.completed,
          })),
          [races.seasonId, races.sourceRef],
          [races.round, races.name, races.country, races.circuitId, races.raceDate, races.hasSprint, races.completed],
        ),
      );
      const raceIds = new Map(
        (await tx.select({ id: races.id, ref: races.sourceRef }).from(races).where(eq(races.seasonId, seasonId))).map((r) => [r.ref, r.id]),
      );

      for (const [ref, id] of raceIds) allRaceIds.set(`${season.year}|${ref}`, id);

      const resultRows: (typeof raceResults.$inferInsert)[] = [];
      const qualiRows: (typeof qualifyingResults.$inferInsert)[] = [];
      for (const race of season.races) {
        const raceId = need(raceIds, race.ref, "race");
        for (const r of race.results) {
          resultRows.push({
            raceId,
            session: r.session,
            driverId: need(driverIds, r.driverRef, "driver"),
            teamId: need(teamIds, r.teamRef, "team"),
            gridPosition: r.gridPosition ?? null,
            finishPosition: r.finishPosition ?? null,
            status: r.status,
            points: r.points,
            lapsCompleted: r.lapsCompleted ?? null,
            fastestLap: r.fastestLap,
          });
        }
        for (const q of race.qualifying) {
          qualiRows.push({
            raceId,
            driverId: need(driverIds, q.driverRef, "driver"),
            teamId: need(teamIds, q.teamRef, "team"),
            position: q.position,
            bestLapMs: q.bestLapMs ?? null,
          });
        }
      }
      // Positions are unique per session in the source; clear stale rows of races being re-imported
      // whose driver set changed, so a corrected source cannot leave orphaned results behind.
      const reimportedRaceIds = [...raceIds.values()];
      if (reimportedRaceIds.length) {
        const incoming = new Set(resultRows.map((r) => `${r.raceId}|${r.session}|${r.driverId}`));
        const existing = await tx
          .select({ id: raceResults.id, raceId: raceResults.raceId, session: raceResults.session, driverId: raceResults.driverId })
          .from(raceResults)
          .where(inArray(raceResults.raceId, reimportedRaceIds));
        const stale = existing.filter((e) => !incoming.has(`${e.raceId}|${e.session}|${e.driverId}`)).map((e) => e.id);
        if (stale.length) await tx.delete(raceResults).where(inArray(raceResults.id, stale));
        const incomingQ = new Set(qualiRows.map((q) => `${q.raceId}|${q.driverId}`));
        const existingQ = await tx
          .select({ id: qualifyingResults.id, raceId: qualifyingResults.raceId, driverId: qualifyingResults.driverId })
          .from(qualifyingResults)
          .where(inArray(qualifyingResults.raceId, reimportedRaceIds));
        const staleQ = existingQ.filter((e) => !incomingQ.has(`${e.raceId}|${e.driverId}`)).map((e) => e.id);
        if (staleQ.length) await tx.delete(qualifyingResults).where(inArray(qualifyingResults.id, staleQ));
      }
      resultCounts = add(
        resultCounts,
        await upsert(
          tx,
          raceResults,
          resultRows,
          [raceResults.raceId, raceResults.session, raceResults.driverId],
          [raceResults.teamId, raceResults.gridPosition, raceResults.finishPosition, raceResults.status, raceResults.points, raceResults.lapsCompleted, raceResults.fastestLap],
        ),
      );
      qualiCounts = add(
        qualiCounts,
        await upsert(
          tx,
          qualifyingResults,
          qualiRows,
          [qualifyingResults.raceId, qualifyingResults.driverId],
          [qualifyingResults.teamId, qualifyingResults.position, qualifyingResults.bestLapMs],
        ),
      );
    }

    entities.seasons = seasonCounts;
    entities.races = raceCounts;
    entities.raceResults = resultCounts;
    entities.qualifyingResults = qualiCounts;
    Object.assign(entities, await persistExtras(tx, ds, sourceId, { driverIds, teamIds, raceIds: allRaceIds }));
    const totals = Object.values(entities).reduce(add, zero());
    return { sourceId, summary: { entities, warnings: ds.warnings }, totals };
  });
}
