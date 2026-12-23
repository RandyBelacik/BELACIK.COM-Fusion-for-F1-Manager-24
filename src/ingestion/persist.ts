/**
 * Writes a validated CanonicalDataset into PostgreSQL inside ONE transaction.
 * Either every row of an import is stored, or none is.
 *
 * Counting rules (shown in the import summary):
 * - inserted: the row did not exist (matched on its natural key).
 * - updated:  the row existed and at least one stored value changed.
 * - skipped:  the row existed with identical values (no write).
 *
 * What a file may change (a save is a dated, partial view of a career, never the whole truth):
 * - the newest state replaces what it delivers, race by race and kind by kind. What it does not deliver is
 *   kept: the game clears qualifying, practice, pit stops, designs and transactions at the turn of the year;
 * - an older state only fills gaps. It never updates or deletes.
 */
import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import {
  circuits,
  drivers,
  qualifyingResults,
  qualifyingStages,
  raceResults,
  races,
  seasons,
  teams,
  type ImportSummaryJson,
} from "@/db/schema";
import type { CanonicalDataset } from "./canonical";
import { resolveCareer, writeSnapshots, type CareerMatch, type ImportChoice } from "./career";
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
  update: boolean,
): Promise<Counts> {
  const counts: Counts = { extracted: rows.length, inserted: 0, updated: 0, skipped: 0 };
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const set = Object.fromEntries(updateCols.map((c) => [toKey(table, c), sql`excluded.${sql.identifier(c.name)}`]));
    const insert = tx.insert(table).values(chunk as never);
    const returned = (await (update ? insert.onConflictDoUpdate({ target, set: set as never, setWhere: changed(updateCols) }) : insert.onConflictDoNothing()).returning({
      inserted: sql<boolean>`(xmax = 0)`,
    })) as { inserted: boolean }[];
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

export type PersistResult = { career: CareerMatch; entities: ImportSummaryJson["entities"]; totals: Counts };

/** An older file can still plan a race for a round that was run with another one since. The newer calendar stands. */
async function withoutMovedRaces(tx: Db, ds: CanonicalDataset, sourceId: number): Promise<CanonicalDataset> {
  const stored = await tx.select({ year: seasons.year, ref: races.sourceRef, round: races.round }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(eq(seasons.sourceId, sourceId));
  const at = new Map(stored.map((r) => [`${r.year}|${r.round}`, r.ref]));
  const known = new Set(stored.map((r) => `${r.year}|${r.ref}`));
  return { ...ds, seasons: ds.seasons.map((s) => ({ ...s, races: s.races.filter((r) => known.has(`${s.year}|${r.ref}`) || !at.has(`${s.year}|${r.round}`)) })) };
}

/** Runs inside the caller's transaction, which also holds the workspace lock (see career.ts). */
export async function persistDataset(tx: Db, given: CanonicalDataset, importId: number, workspaceId: number, maxSources: number | null, choice?: ImportChoice): Promise<PersistResult> {
  const career = await resolveCareer(tx, given, workspaceId, maxSources, choice);
  const { sourceId, head, kept: was } = career;
  const ds = head ? given : await withoutMovedRaces(tx, given, sourceId);
  /** The database id a row had in the replaced state of the same career. */
  const id = (kind: keyof NonNullable<typeof was>, ref: string) => {
    const old = was?.[kind].get(ref);
    return old === undefined ? {} : { id: old };
  };
  const entities: ImportSummaryJson["entities"] = {};

  entities.drivers = await upsert(
    tx,
    drivers,
    ds.drivers.map((d) => ({
      ...id("drivers", d.ref),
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
    head,
  );
  entities.teams = await upsert(
    tx,
    teams,
    ds.teams.map((t) => ({ ...id("teams", t.ref), sourceId, sourceRef: t.ref, name: t.name, nationality: t.nationality ?? null, color: t.color ?? null })),
    [teams.sourceId, teams.sourceRef],
    [teams.name, teams.nationality, teams.color],
    head,
  );
  entities.circuits = await upsert(
    tx,
    circuits,
    ds.circuits.map((c) => ({ ...id("circuits", c.ref), sourceId, sourceRef: c.ref, name: c.name, country: c.country ?? null, raceLaps: c.raceLaps ?? null, lengthKm: c.lengthKm ?? null, layout: c.layout ?? null, lapRecordMs: c.lapRecordMs ?? null, lapRecordYear: c.lapRecordYear ?? null, firstRaceYear: c.firstRaceYear ?? null })),
    [circuits.sourceId, circuits.sourceRef],
    [circuits.name, circuits.country, circuits.raceLaps, circuits.lengthKm, circuits.layout, circuits.lapRecordMs, circuits.lapRecordYear, circuits.firstRaceYear],
    head,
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
  let stageCounts = zero();
  const allRaceIds = new Map<string, number>();

  for (const season of ds.seasons) {
    seasonCounts = add(
      seasonCounts,
      await upsert(tx, seasons, [{ ...id("seasons", String(season.year)), sourceId, year: season.year, status: season.status, lastImportId: importId }], [seasons.sourceId, seasons.year], [seasons.status], head),
    );
    const [{ id: seasonId }] = await tx
      .update(seasons)
      .set(head ? { lastImportId: importId, ...(season.rules ? { rules: { ...season.rules, spendingCap: season.rules.spendingCap ?? null, engineLimit: season.rules.engineLimit ?? null, ersLimit: season.rules.ersLimit ?? null, gearboxLimit: season.rules.gearboxLimit ?? null } } : {}), ...(season.boardConfidence != null ? { boardConfidence: season.boardConfidence } : {}) } : { year: season.year, ...(season.boardConfidence != null ? { boardConfidence: sql`coalesce(${seasons.boardConfidence}, ${season.boardConfidence})` } : {}) })
      .where(and(eq(seasons.sourceId, sourceId), eq(seasons.year, season.year)))
      .returning({ id: seasons.id });

    const stored = await tx.select().from(races).where(eq(races.seasonId, seasonId));
    const kept = new Map(stored.map((r) => [r.sourceRef, r]));
    if (head) {
      const incoming = new Map(season.races.map((r) => [r.ref, r.round]));
      // Calendar changes: drop scheduled races that vanished, then move rounds out of each other's way.
      const gone = stored.filter((r) => !incoming.has(r.sourceRef) && !r.completed).map((r) => r.id);
      if (gone.length) await tx.delete(races).where(inArray(races.id, gone));
      const moved = stored.filter((r) => incoming.has(r.sourceRef) && incoming.get(r.sourceRef) !== r.round).map((r) => r.id);
      if (moved.length) await tx.update(races).set({ round: sql`${races.round} + 1000` }).where(inArray(races.id, moved));
    }
    raceCounts = add(
      raceCounts,
      await upsert(
        tx,
        races,
        season.races.map((r) => {
          // A race whose results the game no longer keeps stays completed.
          const known = r.completed ? undefined : kept.get(r.ref);
          const c = known?.completed ? known : r.conditions;
          return {
          ...id("races", `${season.year}|${r.ref}`),
          seasonId,
          sourceRef: r.ref,
          round: r.round,
          name: r.name,
          country: r.country ?? null,
          circuitId: r.circuitRef ? need(circuitIds, r.circuitRef, "circuit") : null,
          raceDate: r.raceDate ?? null,
          hasSprint: r.hasSprint || !!known?.hasSprint,
          completed: r.completed || !!known?.completed,
          practiceTempC: c?.practiceTempC ?? null,
          qualifyingTempC: c?.qualifyingTempC ?? null,
          raceTempC: c?.raceTempC ?? null,
          practiceRain: c?.practiceRain ?? null,
          qualifyingRain: c?.qualifyingRain ?? null,
          raceRain: c?.raceRain ?? null,
          safetyCars: c?.safetyCars ?? null,
          virtualSafetyCars: c?.virtualSafetyCars ?? null,
          };
        }),
        [races.seasonId, races.sourceRef],
        [races.round, races.name, races.country, races.circuitId, races.raceDate, races.hasSprint, races.completed, races.practiceTempC, races.qualifyingTempC, races.raceTempC, races.practiceRain, races.qualifyingRain, races.raceRain, races.safetyCars, races.virtualSafetyCars],
        head,
      ),
    );
    const raceIds = new Map(
      (await tx.select({ id: races.id, ref: races.sourceRef }).from(races).where(eq(races.seasonId, seasonId))).map((r) => [r.ref, r.id]),
    );

    for (const [ref, id] of raceIds) allRaceIds.set(`${season.year}|${ref}`, id);

    let resultRows: (typeof raceResults.$inferInsert)[] = [];
    let qualiRows: (typeof qualifyingResults.$inferInsert)[] = [];
    let stageRows: (typeof qualifyingStages.$inferInsert)[] = [];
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
          totalTimeMs: r.totalTimeMs ?? null,
          bestLapMs: r.bestLapMs ?? null,
          overtakesWon: r.overtakesWon ?? null,
          overtakesLost: r.overtakesLost ?? null,
          defencesWon: r.defencesWon ?? null,
          defencesLost: r.defencesLost ?? null,
          performance: r.performance ?? null,
          targetPosition: r.target?.position ?? null,
          targetLevel: r.target?.level ?? null,
          targetMet: r.target?.met ?? null,
        });
      }
      for (const q of race.stages) stageRows.push({ raceId, driverId: need(driverIds, q.driverRef, "driver"), teamId: need(teamIds, q.teamRef, "team"), shootout: q.shootout, stage: q.stage, position: q.position, lapMs: q.lapMs ?? null, laps: q.laps ?? null });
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
    // Per race and kind: the newest state replaces what it delivers, an older one only fills gaps.
    const ids = [...raceIds.values()];
    if (ids.length) {
      const have = await tx.select({ id: raceResults.id, raceId: raceResults.raceId, session: raceResults.session, driverId: raceResults.driverId }).from(raceResults).where(inArray(raceResults.raceId, ids));
      const haveQ = await tx.select({ id: qualifyingResults.id, raceId: qualifyingResults.raceId, driverId: qualifyingResults.driverId }).from(qualifyingResults).where(inArray(qualifyingResults.raceId, ids));
      const haveS = await tx.selectDistinct({ raceId: qualifyingStages.raceId }).from(qualifyingStages).where(inArray(qualifyingStages.raceId, ids));
      if (head) {
        // Rows of a delivered race that the file no longer contains (a changed driver set) are stale.
        const incoming = new Set(resultRows.map((r) => `${r.raceId}|${r.session}|${r.driverId}`));
        const delivered = new Set(resultRows.map((r) => r.raceId));
        const stale = have.filter((e) => delivered.has(e.raceId) && !incoming.has(`${e.raceId}|${e.session}|${e.driverId}`)).map((e) => e.id);
        if (stale.length) await tx.delete(raceResults).where(inArray(raceResults.id, stale));
        const incomingQ = new Set(qualiRows.map((q) => `${q.raceId}|${q.driverId}`));
        const deliveredQ = new Set(qualiRows.map((q) => q.raceId));
        const staleQ = haveQ.filter((e) => deliveredQ.has(e.raceId) && !incomingQ.has(`${e.raceId}|${e.driverId}`)).map((e) => e.id);
        if (staleQ.length) await tx.delete(qualifyingResults).where(inArray(qualifyingResults.id, staleQ));
        const deliveredS = [...new Set(stageRows.map((r) => r.raceId))];
        if (deliveredS.length) await tx.delete(qualifyingStages).where(inArray(qualifyingStages.raceId, deliveredS));
      } else {
        const lacking = <R extends { raceId: number }>(rows: R[], present: { raceId: number }[]) => {
          const seen = new Set(present.map((p) => p.raceId));
          return rows.filter((r) => !seen.has(r.raceId));
        };
        resultRows = lacking(resultRows, have);
        qualiRows = lacking(qualiRows, haveQ);
        stageRows = lacking(stageRows, haveS);
      }
    }
    resultCounts = add(
      resultCounts,
      await upsert(
        tx,
        raceResults,
        resultRows,
        [raceResults.raceId, raceResults.session, raceResults.driverId],
        [raceResults.teamId, raceResults.gridPosition, raceResults.finishPosition, raceResults.status, raceResults.points, raceResults.lapsCompleted, raceResults.fastestLap, raceResults.totalTimeMs, raceResults.bestLapMs, raceResults.overtakesWon, raceResults.overtakesLost, raceResults.defencesWon, raceResults.defencesLost, raceResults.performance, raceResults.targetPosition, raceResults.targetLevel, raceResults.targetMet],
        head,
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
        head,
      ),
    );
    for (let i = 0; i < stageRows.length; i += CHUNK) await tx.insert(qualifyingStages).values(stageRows.slice(i, i + CHUNK));
    stageCounts = add(stageCounts, { extracted: stageRows.length, inserted: stageRows.length, updated: 0, skipped: 0 });
  }

  entities.seasons = seasonCounts;
  entities.races = raceCounts;
  entities.raceResults = resultCounts;
  entities.qualifyingResults = qualiCounts;
  entities.qualifyingStages = stageCounts;
  Object.assign(entities, await persistExtras(tx, ds, sourceId, { driverIds, teamIds, raceIds: allRaceIds }, head));
  entities.careerSnapshots = await writeSnapshots(tx, ds, sourceId, importId, { driverIds, teamIds }, head);
  const totals = Object.values(entities).reduce(add, zero());
  return { career, entities, totals };
}
