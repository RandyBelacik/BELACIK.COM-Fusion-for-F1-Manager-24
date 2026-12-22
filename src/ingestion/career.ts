/**
 * Which stored career a file belongs to, and what it may change.
 *
 * Three questions are kept apart: which career is it (the save's own id), when is it (in-game date and
 * completed rounds), and when was it uploaded. A career is never recognised by its name: two careers may run
 * the same team, and one career can rename it.
 */
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { careerSnapshots, dataSources, drivers, driverSnapshotStates, importProfiles, imports, raceResults, races, seasons, sourceSnapshots, teamSnapshotStates } from "@/db/schema";
import type { CanonicalDataset, CanonicalState } from "./canonical";

/** Oldest-first thinning starts above this number of dated states per career. */
export const MAX_SNAPSHOTS = 40;
/** Descriptions of the raw file are kept for the newest imports of a career only. */
const MAX_PROFILES = 5;

export class ImportLimitError extends Error {}

export type CareerMatch = {
  sourceId: number;
  match: "new" | "same" | "adopted" | "timeline";
  /** The file is at least as recent as everything stored, so it may replace the current state. */
  head: boolean;
};

const primaryState = (ds: CanonicalDataset) => ds.states.find((s) => s.primary);
const roundsIn = (ds: CanonicalDataset, date: string | null | undefined) =>
  date ? (ds.seasons.find((s) => s.year === Number(date.slice(0, 4)))?.races.filter((r) => r.completed).length ?? 0) : 0;

/** Compares the main race results of races present in both the file and a stored career. */
async function compareResults(tx: Db, ds: CanonicalDataset, sourceId: number) {
  const stored = await tx
    .select({ year: seasons.year, race: races.sourceRef, driver: drivers.sourceRef, pos: raceResults.finishPosition, points: raceResults.points })
    .from(raceResults)
    .innerJoin(races, eq(races.id, raceResults.raceId))
    .innerJoin(seasons, eq(seasons.id, races.seasonId))
    .innerJoin(drivers, eq(drivers.id, raceResults.driverId))
    .where(and(eq(seasons.sourceId, sourceId), eq(raceResults.session, "race")));
  const byRace = new Map<string, string[]>();
  for (const r of stored) {
    const key = `${r.year}|${r.race}`;
    (byRace.get(key) ?? byRace.set(key, []).get(key)!).push(`${r.driver}:${r.pos}:${r.points}`);
  }
  let shared = 0;
  let conflicts = 0;
  let firstConflict: string | null = null;
  for (const season of ds.seasons) {
    for (const race of season.races) {
      const mine = race.results.filter((r) => r.session === "race").map((r) => `${r.driverRef}:${r.finishPosition ?? null}:${r.points}`);
      const other = byRace.get(`${season.year}|${race.ref}`);
      if (!mine.length || !other) continue;
      shared++;
      if (mine.sort().join() === other.sort().join()) continue;
      conflicts++;
      if (race.raceDate && (!firstConflict || race.raceDate < firstConflict)) firstConflict = race.raceDate;
    }
  }
  return { shared, conflicts, firstConflict };
}

/**
 * Finds or creates the career. Order: the save's own id, then its weaker fingerprint, then careers stored
 * before ids were read (only when shared races agree). Contradicting results of the same career mean that an
 * older save was loaded and played differently: that becomes a timeline of its own, nothing is overwritten.
 */
export async function resolveCareer(tx: Db, ds: CanonicalDataset, workspaceId: number, maxSources: number | null): Promise<CareerMatch> {
  const { careerGuid = null, careerFingerprint = null, named, ...source } = ds.source;
  const all = await tx.select().from(dataSources).where(eq(dataSources.workspaceId, workspaceId)).orderBy(asc(dataSources.id));
  const peers = all.filter((s) => s.game === source.game && s.kind === source.kind);
  type Source = (typeof all)[number];
  let hit: Source | undefined;
  let match: CareerMatch["match"] = "new";
  let parent: { source: Source; since: string | null } | null = null;

  if (careerGuid || careerFingerprint) {
    const same = peers.filter((s) => (careerGuid && s.careerGuid === careerGuid) || (careerFingerprint && s.careerFingerprint === careerFingerprint && (!s.careerGuid || !careerGuid)));
    const compared = [];
    for (const s of same) compared.push({ s, ...(await compareResults(tx, ds, s.id)) });
    const fit = compared.filter((c) => !c.conflicts).sort((a, b) => b.shared - a.shared || a.s.branch - b.s.branch)[0];
    if (fit) {
      hit = fit.s;
      match = "same";
    } else if (compared.length) {
      const nearest = compared.sort((a, b) => a.conflicts - b.conflicts)[0];
      parent = { source: nearest.s, since: nearest.firstConflict };
      match = "timeline";
    } else if (careerFingerprint) {
      for (const s of peers.filter((p) => !p.careerGuid && !p.careerFingerprint)) {
        const c = await compareResults(tx, ds, s.id);
        if (!c.shared || c.conflicts) continue;
        hit = s;
        match = "adopted";
        break;
      }
    }
  } else {
    // Sources without any identity (the demo, datasets) are addressed by their slug.
    hit = all.find((s) => s.slug === source.slug);
    if (hit && (hit.game !== source.game || hit.kind !== source.kind)) throw new Error(`Source '${source.slug}' already exists for ${hit.game}/${hit.kind}; refusing to mix sources.`);
    if (hit) match = "same";
  }

  if (!hit) {
    if (maxSources != null && all.length >= maxSources) throw new ImportLimitError(`This workspace already holds ${maxSources} careers. Delete one under Data sources first.`);
    const taken = new Set(all.map((s) => s.slug));
    let slug = source.slug;
    for (let i = 2; taken.has(slug); i++) slug = `${source.slug.slice(0, 58)}-${i}`;
    const branch = parent ? Math.max(...peers.filter((s) => (careerGuid && s.careerGuid === careerGuid) || s.id === parent.source.id).map((s) => s.branch)) + 1 : 0;
    [hit] = await tx
      .insert(dataSources)
      .values({
        ...source,
        slug,
        name: branch ? `${source.name.slice(0, 100)} (timeline ${branch + 1})` : source.name,
        workspaceId,
        careerGuid,
        careerFingerprint,
        branch,
        parentSourceId: parent?.source.id ?? null,
        branchedAt: parent?.since ?? null,
      })
      .returning();
  } else {
    const set = {
      ...(named || (!careerGuid && !careerFingerprint) ? { name: source.name } : {}),
      ...(careerGuid && !hit.careerGuid ? { careerGuid } : {}),
      ...(careerFingerprint && !hit.careerFingerprint ? { careerFingerprint } : {}),
    };
    if (Object.keys(set).length) await tx.update(dataSources).set(set).where(eq(dataSources.id, hit.id));
  }

  const [current] = await tx
    .select({ date: sourceSnapshots.asOfDate, rounds: careerSnapshots.completedRounds })
    .from(sourceSnapshots)
    .leftJoin(careerSnapshots, eq(careerSnapshots.id, sourceSnapshots.snapshotId))
    .where(eq(sourceSnapshots.sourceId, hit.id));
  const mine = primaryState(ds)?.asOfDate ?? ds.extras?.asOfDate;
  const head = !mine || !current?.date || mine > current.date || (mine === current.date && roundsIn(ds, mine) >= (current.rounds ?? 0));
  return { sourceId: hit.id, match, head };
}

type Ids = { driverIds: Map<string, number>; teamIds: Map<string, number> };

/** Stores every dated state of the file. A state that is already stored is refreshed, never duplicated. */
export async function writeSnapshots(tx: Db, ds: CanonicalDataset, sourceId: number, importId: number, ids: Ids, head: boolean) {
  const counts = { extracted: ds.states.length, inserted: 0, updated: 0, skipped: 0 };
  for (const state of ds.states) {
    const key = and(eq(careerSnapshots.sourceId, sourceId), eq(careerSnapshots.asOfDate, state.asOfDate), eq(careerSnapshots.completedRounds, state.completedRounds));
    const [existing] = await tx.select({ id: careerSnapshots.id, primary: careerSnapshots.primaryState }).from(careerSnapshots).where(key);
    if (existing?.primary && !state.primary) {
      counts.skipped++;
      continue;
    }
    const values = {
      sourceId,
      importId,
      asOfDate: state.asOfDate,
      season: state.season,
      completedRounds: state.completedRounds,
      playerTeamId: state.playerTeamRef ? (ids.teamIds.get(state.playerTeamRef) ?? null) : null,
      primaryState: state.primary,
      ledgerFrom: state.ledgerFrom ?? null,
      databaseMd5: state.databaseMd5 ?? null,
      tableHashes: state.tableHashes,
    };
    let id = existing?.id;
    if (id) {
      await tx.update(careerSnapshots).set(values).where(eq(careerSnapshots.id, id));
      await tx.delete(driverSnapshotStates).where(eq(driverSnapshotStates.snapshotId, id));
      await tx.delete(teamSnapshotStates).where(eq(teamSnapshotStates.snapshotId, id));
      counts.updated++;
    } else {
      [{ id }] = await tx.insert(careerSnapshots).values(values).returning({ id: careerSnapshots.id });
      counts.inserted++;
    }
    await writeStateRows(tx, id, state, ids);
    if (state.primary && head) await tx.update(sourceSnapshots).set({ snapshotId: id }).where(eq(sourceSnapshots.sourceId, sourceId));
  }
  await thinSnapshots(tx, sourceId);
  return counts;
}

async function writeStateRows(tx: Db, snapshotId: number, state: CanonicalState, ids: Ids) {
  const contract = new Map(state.contracts.map((c) => [c.driverRef!, c]));
  const people = state.driverProfiles.flatMap((p) => {
    const driverId = ids.driverIds.get(p.driverRef);
    if (driverId === undefined) return [];
    const c = contract.get(p.driverRef);
    return [
      {
        snapshotId,
        driverId,
        teamId: c ? (ids.teamIds.get(c.teamRef) ?? null) : null,
        positionInTeam: c?.positionInTeam ?? null,
        contractEndSeason: c?.endSeason ?? null,
        salary: c?.salary ?? null,
        mentality: p.mentality ?? null,
        marketability: p.marketability ?? null,
        aggression: p.aggression ?? null,
        improvability: p.improvability ?? null,
        retirementAge: p.retirementAge ?? null,
        retired: p.retired ?? null,
        superLicence: p.superLicence ?? null,
        attributes: Object.fromEntries(p.attributes.map((a) => [a.key, [Math.round(a.value), a.max ?? null] as [number, number | null]])),
      },
    ];
  });
  for (let i = 0; i < people.length; i += 500) await tx.insert(driverSnapshotStates).values(people.slice(i, i + 500));
  const finance = new Map(state.teamFinances.map((f) => [f.teamRef, f]));
  const facilities = new Map<string, Record<string, [number, number | null]>>();
  for (const f of state.facilities) (facilities.get(f.teamRef) ?? facilities.set(f.teamRef, {}).get(f.teamRef)!)[f.facility] = [f.level, f.condition ?? null];
  const teamRows = [...new Set([...finance.keys(), ...facilities.keys()])].flatMap((ref) => {
    const teamId = ids.teamIds.get(ref);
    return teamId === undefined ? [] : [{ snapshotId, teamId, balance: finance.get(ref)?.balance ?? null, ledger: finance.get(ref)?.ledger ?? null, facilities: facilities.get(ref) ?? {} }];
  });
  if (teamRows.length) await tx.insert(teamSnapshotStates).values(teamRows);
}

/** Above the limit, drops the state closest in time to its neighbours; never the current one or a season's first. */
async function thinSnapshots(tx: Db, sourceId: number) {
  const rows = await tx
    .select({ id: careerSnapshots.id, date: careerSnapshots.asOfDate, season: careerSnapshots.season })
    .from(careerSnapshots)
    .where(eq(careerSnapshots.sourceId, sourceId))
    .orderBy(asc(careerSnapshots.asOfDate), asc(careerSnapshots.completedRounds));
  const drop: number[] = [];
  while (rows.length > MAX_SNAPSHOTS) {
    let best = -1;
    let gap = Infinity;
    for (let i = 1; i < rows.length - 1; i++) {
      if (rows[i].season !== rows[i - 1].season) continue;
      const g = Date.parse(rows[i + 1].date) - Date.parse(rows[i - 1].date);
      if (g < gap) [best, gap] = [i, g];
    }
    if (best < 0) break;
    drop.push(rows.splice(best, 1)[0].id);
  }
  if (drop.length) await tx.delete(careerSnapshots).where(inArray(careerSnapshots.id, drop));
}

export async function writeProfile(tx: Db, ds: CanonicalDataset, sourceId: number, importId: number, schemaHash: string) {
  if (!ds.profile) return;
  await tx.insert(importProfiles).values({ importId, schemaHash, tableCount: ds.profile.length, columnCount: ds.profile.reduce((n, t) => n + t[3].length, 0), profile: ds.profile });
  const old = await tx
    .select({ id: importProfiles.importId })
    .from(importProfiles)
    .innerJoin(imports, eq(imports.id, importProfiles.importId))
    .where(eq(imports.sourceId, sourceId))
    .orderBy(desc(importProfiles.importId))
    .offset(MAX_PROFILES);
  const drop = old.map((o) => o.id);
  if (drop.length) await tx.delete(importProfiles).where(inArray(importProfiles.importId, drop));
}

/** One import at a time per workspace: duplicate check, limits and "which state is newer" stay exact. */
export async function lockWorkspace(tx: Db, workspaceId: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(4124, ${workspaceId})`);
}

export async function importsToday(tx: Db, workspaceId: number): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(imports).where(and(eq(imports.workspaceId, workspaceId), sql`${imports.startedAt} > now() - interval '1 day'`));
  return n;
}
