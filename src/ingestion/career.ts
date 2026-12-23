/**
 * Which stored career a file belongs to, and what it may change.
 *
 * Three questions are kept apart: which career is it (the save's own id, confirmed by its races), when is it
 * (in-game date and completed rounds), and when was it uploaded. A career is never recognised by its name: two
 * careers may run the same team, and one career can rename it. The id alone does not prove it either: careers
 * started from one shared file, such as a season mod, all carry the id of that file.
 */
import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { careerSnapshots, circuits, dataSources, drivers, driverSnapshotStates, importProfiles, imports, raceResults, races, seasons, sourceSnapshots, teams, teamSnapshotStates } from "@/db/schema";
import type { CanonicalDataset, CanonicalState } from "./canonical";

/** Oldest-first thinning starts above this number of dated states per career. */
export const MAX_SNAPSHOTS = 40;
/** Descriptions of the raw file are kept for the newest imports of a career only. */
const MAX_PROFILES = 5;

export class ImportLimitError extends Error {}

/**
 * What an import does with what is there already, chosen by the user:
 * - replace: the file takes the place of one stored career, which is removed (the choice on the import page);
 * - merge: the file is added to the career it belongs to, or becomes a new one;
 * - separate: the file becomes a career of its own beside the others, whatever its id says.
 */
export const IMPORT_MODES = ["replace", "merge", "separate"] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];
export type ImportChoice = { mode: ImportMode; /** Career to replace. Null: there is none yet. */ target?: number | null };

/** Database ids of the career that was replaced, by the save's own ids: links and pins of the same career stay valid. */
export type KeptIds = Record<"drivers" | "teams" | "circuits" | "seasons" | "races", Map<string, number>>;

export type CareerMatch = {
  sourceId: number;
  match: "new" | "same" | "adopted" | "timeline" | "apart" | "separate" | "replaced";
  /** The file is at least as recent as everything stored, so it may replace the current state. */
  head: boolean;
  /** Name of the career that made room for this one. */
  replaced?: string;
  kept?: KeptIds;
};

const primaryState = (ds: CanonicalDataset) => ds.states.find((s) => s.primary);
const roundsIn = (ds: CanonicalDataset, date: string | null | undefined) =>
  date ? (ds.seasons.find((s) => s.year === Number(date.slice(0, 4)))?.races.filter((r) => r.completed).length ?? 0) : 0;

type Source = typeof dataSources.$inferSelect;

/**
 * Holds the races of the file against those of a stored career.
 * - shared: races both have run; conflicts: those of them with another result;
 * - apart: the two never ran the same calendar. Either a season has no race in common, or both have run the same
 *   round of a year with a different race, and no race of any season is shared.
 */
async function compareResults(tx: Db, ds: CanonicalDataset, sourceId: number) {
  const calendar = await tx.select({ year: seasons.year, ref: races.sourceRef, round: races.round, completed: races.completed }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(eq(seasons.sourceId, sourceId));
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
  let strangers = false;
  let firstConflict: string | null = null;
  const clash = (date: string | null | undefined) => {
    conflicts++;
    if (date && (!firstConflict || date < firstConflict)) firstConflict = date;
  };
  for (const season of ds.seasons) {
    const theirs = calendar.filter((r) => r.year === season.year);
    if (!theirs.length || !season.races.length) continue;
    const refs = new Set(theirs.map((r) => r.ref));
    if (!season.races.some((r) => refs.has(r.ref))) strangers = true;
    const run = new Map(theirs.filter((r) => r.completed).map((r) => [r.round, r.ref]));
    for (const race of season.races) {
      if (race.completed && run.has(race.round) && run.get(race.round) !== race.ref) clash(race.raceDate);
      const mine = race.results.filter((r) => r.session === "race").map((r) => `${r.driverRef}:${r.finishPosition ?? null}:${r.points}`);
      const other = byRace.get(`${season.year}|${race.ref}`);
      if (!mine.length || !other) continue;
      shared++;
      if (mine.sort().join() !== other.sort().join()) clash(race.raceDate);
    }
  }
  return { shared, conflicts, firstConflict: firstConflict as string | null, apart: !shared && (strangers || conflicts > 0) };
}

/** The career of the save and that of a stored source carry the same id (or, without one, the same fingerprint). */
const sameIdentity = (ds: CanonicalDataset, s: Source) => {
  const { careerGuid, careerFingerprint } = ds.source;
  return (!!careerGuid && s.careerGuid === careerGuid) || (!!careerFingerprint && s.careerFingerprint === careerFingerprint && (!s.careerGuid || !careerGuid));
};

/**
 * Removes the career that the file replaces. If the file is another state of the same career, the database ids of its
 * drivers, constructors, seasons and races are handed on, so that links, pins and the chosen season keep working.
 */
async function makeRoom(tx: Db, ds: CanonicalDataset, old: Source): Promise<KeptIds | undefined> {
  const same = sameIdentity(ds, old) && !(await compareResults(tx, ds, old.id)).apart;
  const ids = async (table: typeof drivers | typeof teams | typeof circuits) =>
    new Map((await tx.select({ id: table.id, ref: table.sourceRef }).from(table).where(eq(table.sourceId, old.id))).map((r) => [r.ref, r.id]));
  const kept: KeptIds | undefined = same
    ? {
        drivers: await ids(drivers),
        teams: await ids(teams),
        circuits: await ids(circuits),
        seasons: new Map((await tx.select({ id: seasons.id, year: seasons.year }).from(seasons).where(eq(seasons.sourceId, old.id))).map((r) => [String(r.year), r.id])),
        races: new Map((await tx.select({ id: races.id, ref: races.sourceRef, year: seasons.year }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(eq(seasons.sourceId, old.id))).map((r) => [`${r.year}|${r.ref}`, r.id])),
      }
    : undefined;
  // The records of its imports stay as history; the descriptions of the raw files belong to the data that goes.
  await tx.delete(importProfiles).where(inArray(importProfiles.importId, tx.select({ id: imports.id }).from(imports).where(eq(imports.sourceId, old.id))));
  await dropSource(tx, old.id);
  return kept;
}

/** Deletes a source and all of its rows. Seasons go first, so that the RESTRICT keys from results to drivers and teams hold. */
export async function dropSource(tx: Db, id: number) {
  await tx.delete(seasons).where(eq(seasons.sourceId, id));
  await tx.delete(dataSources).where(eq(dataSources.id, id));
}

/**
 * Finds or creates the career. Order when merging: the save's own id, then its weaker fingerprint, both only when the
 * races do not speak against it, then careers stored before ids were read (only when shared races agree).
 * Contradicting results of the same career mean that an older save was loaded and played differently: that becomes a
 * timeline of its own, nothing is overwritten.
 */
export async function resolveCareer(tx: Db, ds: CanonicalDataset, workspaceId: number, maxSources: number | null, choice: ImportChoice = { mode: "merge" }): Promise<CareerMatch> {
  const { careerGuid = null, careerFingerprint = null, named, ...source } = ds.source;
  let all = await tx.select().from(dataSources).where(eq(dataSources.workspaceId, workspaceId)).orderBy(asc(dataSources.id));
  let hit: Source | undefined;
  let match: CareerMatch["match"] = "new";
  let parent: { source: Source; since: string | null } | null = null;
  let replaced: Source | undefined;
  let kept: KeptIds | undefined;
  /** Timelines that point to the career which is replaced by a newer state of itself. */
  let children: number[] = [];

  if (choice.mode === "replace" && choice.target != null) {
    replaced = all.find((s) => s.id === choice.target && s.game === source.game && s.kind === source.kind);
    if (!replaced) throw new ImportLimitError("The career to replace is no longer in this workspace. Choose again what the save should do.");
    children = all.filter((s) => s.parentSourceId === replaced!.id).map((s) => s.id);
    kept = await makeRoom(tx, ds, replaced);
    all = all.filter((s) => s.id !== replaced!.id);
    match = "replaced";
  }
  const peers = all.filter((s) => s.game === source.game && s.kind === source.kind);
  const kin = peers.filter((s) => sameIdentity(ds, s));

  if (choice.mode === "separate") {
    match = "separate";
  } else if (choice.mode === "replace") {
    // Nothing to look for: the file starts a career of its own in the place that was made.
  } else if (careerGuid || careerFingerprint) {
    const compared = [];
    for (const s of kin) compared.push({ s, ...(await compareResults(tx, ds, s.id)) });
    const related = compared.filter((c) => !c.apart);
    const fit = related.filter((c) => !c.conflicts).sort((a, b) => b.shared - a.shared || a.s.branch - b.s.branch)[0];
    if (fit) {
      hit = fit.s;
      match = "same";
    } else if (related.length) {
      const nearest = related.sort((a, b) => a.conflicts - b.conflicts)[0];
      parent = { source: nearest.s, since: nearest.firstConflict };
      match = "timeline";
    } else if (compared.length) {
      match = "apart";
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
    if (maxSources != null && all.length >= maxSources) throw new ImportLimitError(`This workspace already holds ${maxSources} careers. Delete one under Data sources first, or let the save replace one.`);
    const taken = new Set(all.map((s) => s.slug));
    let slug = source.slug;
    for (let i = 2; taken.has(slug); i++) slug = `${source.slug.slice(0, 58)}-${i}`;
    // The number tells careers with one id apart, whether they are timelines of each other or not.
    const used = [...kin, ...(parent ? [parent.source] : [])].map((s) => s.branch);
    const branch = kept && !used.includes(replaced!.branch) ? replaced!.branch : used.length ? Math.max(...used) + 1 : 0;
    const again = kept && replaced ? { id: replaced.id, createdAt: replaced.createdAt, parentSourceId: replaced.parentSourceId, branchedAt: replaced.branchedAt } : null;
    [hit] = await tx
      .insert(dataSources)
      .values({
        ...source,
        slug,
        name: parent ? `${source.name.slice(0, 100)} (timeline ${branch + 1})` : source.name,
        workspaceId,
        careerGuid,
        careerFingerprint,
        branch,
        parentSourceId: parent?.source.id ?? null,
        branchedAt: parent?.since ?? null,
        ...again,
      })
      .returning();
    if (again && children.length) await tx.update(dataSources).set({ parentSourceId: hit.id }).where(inArray(dataSources.id, children));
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
  return { sourceId: hit.id, match, head, ...(replaced ? { replaced: replaced.name } : {}), ...(kept ? { kept } : {}) };
}

/** Careers of real saves in a workspace, newest import first, with how many files each was put together from. */
export async function listCareers(db: Db, workspaceId: number) {
  const list = await db.select({ id: dataSources.id, name: dataSources.name, date: sourceSnapshots.asOfDate }).from(dataSources).leftJoin(sourceSnapshots, eq(sourceSnapshots.sourceId, dataSources.id)).where(and(eq(dataSources.workspaceId, workspaceId), ne(dataSources.kind, "dev_fixture")));
  if (!list.length) return [];
  const ids = list.map((s) => s.id);
  const years = await db.select({ sourceId: seasons.sourceId, year: seasons.year }).from(seasons).where(inArray(seasons.sourceId, ids)).orderBy(asc(seasons.year));
  const files = await db.select({ sourceId: imports.sourceId, n: sql<number>`count(distinct ${imports.fileSha256})::int`, last: sql<number>`max(${imports.id})::int` }).from(imports).where(and(inArray(imports.sourceId, ids), eq(imports.status, "succeeded"))).groupBy(imports.sourceId);
  const of = new Map(files.map((f) => [f.sourceId, f]));
  return list
    .map((s) => ({ ...s, years: years.filter((y) => y.sourceId === s.id).map((y) => y.year), files: of.get(s.id)?.n ?? 0, last: of.get(s.id)?.last ?? 0 }))
    .sort((a, b) => b.last - a.last);
}
export type StoredCareer = Awaited<ReturnType<typeof listCareers>>[number];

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
