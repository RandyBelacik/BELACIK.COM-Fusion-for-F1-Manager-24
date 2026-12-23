/**
 * Several saves of one career: which career a file belongs to, what a newer or older file may change, and
 * that no stored detail is lost because the game no longer keeps it.
 */
import { and, asc, count, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb, type Db } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { careerSnapshots, contracts, dataSources, drivers, driverSnapshotStates, financeTransactions, importProfiles, imports, partDesigns, pitStops, qualifyingResults, raceResults, races, seasons, sourceSnapshots, teams } from "@/db/schema";
import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { listCareers, MAX_SNAPSHOTS, type ImportChoice } from "@/ingestion/career";
import { importParsedDataset, LIMITS } from "@/ingestion/import-service";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";

const GUID_A = "A".repeat(32);
const GUID_B = "B".repeat(32);

type Options = { guid?: string | null; fingerprint?: string | null; seasons?: Record<number, number>; date: string; name?: string; named?: boolean; winner?: Record<string, string>; keepDetail?: (year: number) => boolean; salary?: number; calendar?: (year: number) => number[]; teamTwo?: string };

/** A two-driver career. `seasons` maps a year to its completed races out of three. */
function save(o: Options): CanonicalDatasetInput {
  const year = Number(o.date.slice(0, 4));
  const seasonsIn = Object.entries(o.seasons ?? { [year]: 1 }).map(([y, done]) => ({ year: Number(y), done }));
  const detail = o.keepDetail ?? ((y: number) => y === year);
  const salary = o.salary ?? 100;
  const state = {
    asOfDate: o.date,
    season: year,
    completedRounds: seasonsIn.find((s) => s.year === year)?.done ?? 0,
    primary: true,
    playerTeamRef: "t1",
    driverProfiles: [{ driverRef: "d1", attributes: [{ key: "braking", value: 70, max: 90 }] }],
    contracts: [{ teamRef: "t1", driverRef: "d1", positionInTeam: 1, salary }],
    teamFinances: [{ teamRef: "t1", balance: 1000 }],
    facilities: [{ teamRef: "t1", facility: "Factory", level: 2 }],
    tableHashes: { Races: [3, "0123abcd"] as [number, string] },
  };
  return {
    source: { slug: "my-career", name: o.name ?? "My career", named: o.named, game: "f1m24", kind: "game_save", careerGuid: o.guid === undefined ? GUID_A : o.guid, careerFingerprint: o.fingerprint === undefined ? "42:45292" : o.fingerprint },
    drivers: [{ ref: "d1", firstName: "Ann", lastName: "One" }, { ref: "d2", firstName: "Bob", lastName: "Two" }],
    teams: [{ ref: "t1", name: "Team one" }, { ref: "t2", name: o.teamTwo ?? "Team two" }],
    circuits: [1, 2, 3, 4, 5, 6].map((n) => ({ ref: `c${n}`, name: `Circuit ${n}` })),
    seasons: seasonsIn.map(({ year: y, done }) => ({
      year: y,
      status: done === 3 ? "completed" as const : "in_progress" as const,
      races: (o.calendar?.(y) ?? [1, 2, 3]).map((n, i) => {
        const completed = i < done;
        const first = o.winner?.[`${y}-${n}`] ?? "d1";
        const order = [first, first === "d1" ? "d2" : "d1"];
        const team = (d: string) => (d === "d1" ? "t1" : "t2");
        const full = completed && detail(y);
        return {
          ref: `r${n}`,
          round: i + 1,
          name: `GP ${n}`,
          circuitRef: `c${n}`,
          raceDate: `${y}-0${i + 3}-10`,
          hasSprint: false,
          completed,
          results: completed ? order.map((d, p) => ({ session: "race" as const, driverRef: d, teamRef: team(d), gridPosition: p + 1, finishPosition: p + 1, status: "finished" as const, points: p ? 18 : 25 })) : [],
          qualifying: full ? order.map((d, p) => ({ driverRef: d, teamRef: team(d), position: p + 1, bestLapMs: 80_000 + p })) : [],
          pitStops: full ? [{ driverRef: "d1", teamRef: "t1", stop: 1, durationMs: 2300, incidentDelayMs: 0 }] : [],
        };
      }),
    })),
    extras: {
      asOfDate: o.date,
      playerTeamRef: "t1",
      contracts: state.contracts,
      driverProfiles: state.driverProfiles,
      teamFinances: state.teamFinances,
      facilities: state.facilities,
      transactions: [{ teamRef: "t1", date: `${year}-01-01`, amount: -5, category: "wages" }, { teamRef: "t1", date: o.date, amount: 7, category: "prize" }],
      partDesigns: [{ ref: `design-${year}`, teamRef: "t1", partType: "floor", designNumber: 1, createdDate: `${year}-02-01`, fitted: 2 }],
    },
    states: [state],
    profile: [["Races", 3, "0123abcd", [["RaceID", "INTEGER", 1, 3, 3, 1, 3]]]],
    report: { gameVersion: "1.11.0" },
  };
}

let db: Db;
let ws: Workspace;
let serial = 0;
const sha = () => (++serial).toString(16).padStart(64, "0");
const load = async (ds: CanonicalDatasetInput, hash = sha(), choice?: ImportChoice) => {
  const out = await importParsedDataset(db, ws.id, ds, { filename: "x.sav", fileSha256: hash, fileBytes: 10 }, choice);
  if (out.status === "failed") throw new Error([out.error, ...out.details].join("\n"));
  return out;
};
const match = (out: Awaited<ReturnType<typeof load>>) => (out.status === "succeeded" ? out.summary.report?.match : out.status);
const sources = () => db.select().from(dataSources).where(eq(dataSources.workspaceId, ws.id)).orderBy(asc(dataSources.id));
const rows = async (table: typeof qualifyingResults | typeof raceResults | typeof pitStops, sourceId: number, year: number) =>
  (await db.select({ n: count() }).from(table).innerJoin(races, eq(races.id, table.raceId)).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(and(eq(seasons.sourceId, sourceId), eq(seasons.year, year))))[0].n;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  db = await getDb();
  await runMigrations(db);
});
afterAll(() => closeDb());
beforeEach(async () => {
  ws = await createWorkspace(db);
});

describe("career identity", () => {
  it("keeps two careers apart that have the same name and team", async () => {
    await load(save({ date: "2024-03-11" }));
    expect(match(await load(save({ date: "2024-03-12", guid: GUID_B, fingerprint: "43:45292" })))).toBe("new");
    expect((await sources()).map((s) => s.slug)).toEqual(["my-career", "my-career-2"]);
  });

  it("recognises a career by its id after its name changed, and keeps the stored name", async () => {
    await load(save({ date: "2024-03-11", name: "First name" }));
    const next = save({ date: "2024-03-12", name: "Second name" });
    next.source.slug = "second-name";
    expect(match(await load(next))).toBe("same");
    expect((await sources()).map((s) => s.name)).toEqual(["First name"]);
    await load(save({ date: "2024-03-13", name: "Typed by the user", named: true }));
    expect((await sources()).map((s) => s.name)).toEqual(["Typed by the user"]);
  });

  it("matches a bare database without an id by its fingerprint", async () => {
    await load(save({ date: "2024-03-11", guid: null }));
    expect(match(await load(save({ date: "2024-03-12" })))).toBe("same");
    expect(await sources()).toMatchObject([{ careerGuid: GUID_A, careerFingerprint: "42:45292" }]);
  });

  it("adopts a career stored before ids were read, only when its races agree", async () => {
    await load(save({ date: "2024-03-11", guid: null, fingerprint: null }));
    expect(match(await load(save({ date: "2024-04-11", seasons: { 2024: 2 } })))).toBe("adopted");
    expect((await sources())[0]).toMatchObject({ careerGuid: GUID_A });

    ws = await createWorkspace(db);
    await load(save({ date: "2024-03-11", guid: null, fingerprint: null }));
    expect(match(await load(save({ date: "2024-04-11", winner: { "2024-1": "d2" } })))).toBe("new");
    expect(await sources()).toHaveLength(2);
  });

  it("stores a reloaded and differently played save as its own timeline", async () => {
    await load(save({ date: "2024-04-11", seasons: { 2024: 2 } }));
    expect(match(await load(save({ date: "2024-04-11", seasons: { 2024: 2 }, winner: { "2024-2": "d2" } })))).toBe("timeline");
    const [main, other] = await sources();
    expect(other).toMatchObject({ branch: 1, parentSourceId: main.id, branchedAt: "2024-04-10", name: "My career (timeline 2)" });
    // The next save of that timeline finds it again.
    expect(match(await load(save({ date: "2024-05-11", seasons: { 2024: 3 }, winner: { "2024-2": "d2" } })))).toBe("same");
    expect(await rows(raceResults, main.id, 2024)).toBe(4);
    expect(await rows(raceResults, other.id, 2024)).toBe(6);
  });
});

describe("careers started from one shared file", () => {
  // Two players start from the same season mod: both saves carry its CareerID and seed, but nothing else is shared.
  const mine = () => save({ date: "2025-04-11", seasons: { 2024: 3, 2025: 2 }, name: "Mine", teamTwo: "Praga" });
  const theirs = () => save({ date: "2025-03-11", seasons: { 2024: 3, 2025: 1 }, name: "Theirs", teamTwo: "Cadillac", calendar: () => [4, 5, 6] });
  const eleventh = async (sourceId: number) => (await db.select({ name: teams.name }).from(teams).where(and(eq(teams.sourceId, sourceId), eq(teams.sourceRef, "t2"))))[0].name;

  it("keeps them apart although the id is the same, whichever comes first", async () => {
    for (const [first, second] of [[mine, theirs], [theirs, mine]]) {
      ws = await createWorkspace(db);
      await load(first());
      expect(match(await load(second()))).toBe("apart");
      const list = await sources();
      expect(list.map((s) => [s.branch, s.parentSourceId, s.name.includes("timeline")])).toEqual([[0, null, false], [1, null, false]]);
      expect((await Promise.all(list.map((s) => eleventh(s.id)))).sort()).toEqual(["Cadillac", "Praga"]);
      // Later saves find their own career again.
      expect(match(await load({ ...first(), profile: null }))).toBe("same");
      expect(match(await load({ ...second(), profile: null }))).toBe("same");
      expect(await sources()).toHaveLength(2);
    }
  });

  it("does not stop at an older plan of the calendar", async () => {
    await load(save({ date: "2024-04-11", seasons: { 2024: 2 }, calendar: () => [1, 3, 2] }));
    const out = await load(save({ date: "2024-03-11", seasons: { 2024: 1 }, calendar: () => [1, 4, 5] }));
    expect(match(out)).toBe("same");
    const [src] = await sources();
    expect(await rows(raceResults, src.id, 2024)).toBe(4);
  });
});

describe("what a new save does with the career that is there", () => {
  const replace = (target: number | null): ImportChoice => ({ mode: "replace", target });
  it("replaces it and leaves nothing of it behind", async () => {
    await load(save({ date: "2025-04-11", seasons: { 2024: 3, 2025: 2 }, teamTwo: "Praga" }));
    const [old] = await sources();
    const out = await load(save({ date: "2024-03-11", guid: GUID_B, fingerprint: "7:7", name: "Other" }), undefined, replace(old.id));
    expect(out.status === "succeeded" && out.summary.report).toMatchObject({ match: "replaced", replaced: "My career", older: false });
    const [now, ...rest] = await sources();
    expect(rest).toHaveLength(0);
    expect(now).toMatchObject({ name: "Other", careerGuid: GUID_B, branch: 0, slug: "my-career" });
    expect(now.id).not.toBe(old.id);
    expect((await db.select().from(seasons).where(eq(seasons.sourceId, now.id))).map((s) => s.year)).toEqual([2024]);
    expect(await db.select().from(seasons).where(eq(seasons.sourceId, old.id))).toHaveLength(0);
    // The record of the first import stays, without a career.
    expect((await db.select().from(imports).where(eq(imports.workspaceId, ws.id))).map((i) => i.sourceId).sort()).toEqual([now.id, null]);
  });

  it("keeps the addresses of a career that is replaced by another state of itself", async () => {
    const years = { 2024: 3, 2025: 1 };
    await load(save({ date: "2024-12-01", seasons: { 2024: 3 } }));
    await load(save({ date: "2025-03-11", seasons: years }), undefined);
    const [old] = await sources();
    const ids = async () => ({
      drivers: (await db.select().from(drivers).where(eq(drivers.sourceId, old.id)).orderBy(asc(drivers.sourceRef))).map((d) => d.id),
      seasons: (await db.select().from(seasons).where(eq(seasons.sourceId, old.id)).orderBy(asc(seasons.year))).map((d) => d.id),
      races: (await db.select({ id: races.id }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(eq(seasons.sourceId, old.id)).orderBy(asc(races.raceDate))).map((d) => d.id),
    });
    const before = await ids();
    expect((await listCareers(db, ws.id))[0]).toMatchObject({ files: 2, years: [2024, 2025], date: "2025-03-11" });
    await load(save({ date: "2025-04-11", seasons: { 2024: 3, 2025: 2 }, salary: 5 }), undefined, replace(old.id));
    expect((await sources()).map((s) => [s.id, s.branch])).toEqual([[old.id, 0]]);
    expect(await ids()).toEqual(before);
    // Only what the new file holds is there: the qualifying of 2024 came from the older save.
    expect(await rows(qualifyingResults, old.id, 2024)).toBe(0);
    expect(await rows(qualifyingResults, old.id, 2025)).toBe(4);
    expect((await listCareers(db, ws.id))[0].files).toBe(1);
  });

  it("takes a file again that was mixed into another career, and only then", async () => {
    const file = sha();
    await load(save({ date: "2024-03-11" }), file);
    const [src] = await sources();
    expect((await load(save({ date: "2024-03-11" }), file, replace(src.id))).status).toBe("duplicate");
    await load(save({ date: "2024-04-11", seasons: { 2024: 2 } }));
    expect(match(await load(save({ date: "2024-03-11" }), file, replace(src.id)))).toBe("replaced");
    expect(await rows(raceResults, src.id, 2024)).toBe(2);
  });

  it("keeps a save as another career on request", async () => {
    await load(save({ date: "2024-03-11" }));
    expect(match(await load(save({ date: "2024-04-11", seasons: { 2024: 2 } }), undefined, { mode: "separate" }))).toBe("separate");
    expect((await sources()).map((s) => [s.branch, s.parentSourceId])).toEqual([[0, null], [1, null]]);
  });

  it("replaces only a career of this workspace and changes nothing otherwise", async () => {
    await load(save({ date: "2024-03-11" }));
    const [foreign] = await sources();
    const other = ws;
    ws = await createWorkspace(db);
    await load(save({ date: "2024-03-11" }));
    const out = await importParsedDataset(db, ws.id, save({ date: "2024-04-11" }), { filename: "x.sav", fileSha256: sha(), fileBytes: 1 }, replace(foreign.id));
    expect(out).toMatchObject({ status: "failed", error: expect.stringContaining("no longer in this workspace") });
    expect(await sources()).toHaveLength(1);
    ws = other;
    expect((await sources()).map((s) => s.id)).toEqual([foreign.id]);
  });
});

describe("several saves of one career", () => {
  it("keeps last season's session detail that the game cleared", async () => {
    await load(save({ date: "2024-12-01", seasons: { 2024: 3 } }));
    await load(save({ date: "2025-03-11", seasons: { 2024: 3, 2025: 1 }, salary: 200 }));
    const [src] = await sources();
    expect(await rows(qualifyingResults, src.id, 2024)).toBe(6);
    expect(await rows(pitStops, src.id, 2024)).toBe(3);
    expect(await rows(qualifyingResults, src.id, 2025)).toBe(2);
    const ledger = await db.select().from(financeTransactions).where(eq(financeTransactions.sourceId, src.id)).orderBy(asc(financeTransactions.txnDate));
    expect(ledger.map((t) => t.txnDate)).toEqual(["2024-01-01", "2024-12-01", "2025-01-01", "2025-03-11"]);
    const designs = await db.select().from(partDesigns).where(eq(partDesigns.sourceId, src.id)).orderBy(asc(partDesigns.sourceRef));
    expect(designs.map((d) => [d.sourceRef, d.fitted, d.season])).toEqual([["design-2024", 0, 2024], ["design-2025", 2, 2025]]);
    expect((await db.select().from(contracts).where(eq(contracts.sourceId, src.id))).map((c) => c.salary)).toEqual([200]);
  });

  it("lets an older save fill gaps without touching the newer state", async () => {
    await load(save({ date: "2025-03-11", seasons: { 2024: 3, 2025: 1 }, salary: 200 }));
    const [src] = await sources();
    expect(await rows(qualifyingResults, src.id, 2024)).toBe(0);
    const out = await load(save({ date: "2024-12-01", seasons: { 2024: 3 }, salary: 100, name: "Older" }));
    expect(out.status === "succeeded" && out.summary.report?.older).toBe(true);
    expect(await rows(qualifyingResults, src.id, 2024)).toBe(6);
    expect(await rows(pitStops, src.id, 2024)).toBe(3);
    expect(await rows(raceResults, src.id, 2025)).toBe(2);
    expect((await db.select().from(contracts).where(eq(contracts.sourceId, src.id))).map((c) => c.salary)).toEqual([200]);
    expect((await db.select().from(financeTransactions).where(eq(financeTransactions.sourceId, src.id))).length).toBe(4);
    const [current] = await db.select().from(sourceSnapshots).where(eq(sourceSnapshots.sourceId, src.id));
    expect(current.asOfDate).toBe("2025-03-11");
    const states = await db.select().from(careerSnapshots).where(eq(careerSnapshots.sourceId, src.id)).orderBy(asc(careerSnapshots.asOfDate));
    expect(states.map((s) => s.asOfDate)).toEqual(["2024-12-01", "2025-03-11"]);
    expect(current.snapshotId).toBe(states[1].id);
    const salaries = await db.select({ salary: driverSnapshotStates.salary }).from(driverSnapshotStates).innerJoin(careerSnapshots, eq(careerSnapshots.id, driverSnapshotStates.snapshotId)).where(eq(careerSnapshots.sourceId, src.id)).orderBy(asc(careerSnapshots.asOfDate));
    expect(salaries.map((s) => s.salary)).toEqual([100, 200]);
  });

  it("follows a calendar that was reordered or lost a scheduled race", async () => {
    await load(save({ date: "2024-03-11" }));
    await load(save({ date: "2024-03-12", calendar: () => [1, 3, 2] }));
    const [src] = await sources();
    const calendar = async () => (await db.select({ ref: races.sourceRef }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(eq(seasons.sourceId, src.id)).orderBy(asc(races.round))).map((r) => r.ref);
    expect(await calendar()).toEqual(["r1", "r3", "r2"]);
    await load(save({ date: "2024-03-13", calendar: () => [1, 2] }));
    expect(await calendar()).toEqual(["r1", "r2"]);
  });

  it("refreshes a state that is imported again instead of adding one", async () => {
    await load(save({ date: "2024-03-11" }));
    await load(save({ date: "2024-03-11", salary: 300 }));
    const [src] = await sources();
    expect(await db.select().from(careerSnapshots).where(eq(careerSnapshots.sourceId, src.id))).toHaveLength(1);
  });

  it("thins out snapshots above the limit but keeps the first and the current one", async () => {
    const daily = LIMITS.importsPerWorkspacePerDay;
    LIMITS.importsPerWorkspacePerDay = 1000;
    try {
      for (let i = 0; i < MAX_SNAPSHOTS + 3; i++) await load(save({ date: new Date(Date.UTC(2024, 2, 11 + i)).toISOString().slice(0, 10) }));
    } finally {
      LIMITS.importsPerWorkspacePerDay = daily;
    }
    const [src] = await sources();
    const states = await db.select({ d: careerSnapshots.asOfDate }).from(careerSnapshots).where(eq(careerSnapshots.sourceId, src.id)).orderBy(asc(careerSnapshots.asOfDate));
    expect(states).toHaveLength(MAX_SNAPSHOTS);
    expect(states[0].d).toBe("2024-03-11");
    expect(states.at(-1)!.d).toBe("2024-04-22");
    const kept = await db.select({ id: importProfiles.importId }).from(importProfiles).innerJoin(imports, eq(imports.id, importProfiles.importId)).where(eq(imports.sourceId, src.id));
    expect(kept).toHaveLength(5);
  });
});

describe("import bookkeeping", () => {
  it("accepts the same file again after the adapter learned to read more", async () => {
    const file = sha();
    const ds = save({ date: "2024-03-11" });
    await load(ds, file);
    expect((await load(ds, file)).status).toBe("duplicate");
    await db.update(imports).set({ adapterVersion: 1 }).where(eq(imports.fileSha256, file));
    expect(match(await load(ds, file))).toBe("same");
  });

  it("does not create a career or a duplicate when two uploads arrive at once", async () => {
    const file = sha();
    const ds = save({ date: "2024-03-11" });
    const [a, b] = await Promise.all([load(ds, file), load(ds, file)]);
    expect([a.status, b.status].sort()).toEqual(["duplicate", "succeeded"]);
    expect(await sources()).toHaveLength(1);
  });

  it("closes the record of an interrupted import", async () => {
    const [stuck] = await db.insert(imports).values({ workspaceId: ws.id, adapter: "f1m24", filename: "x.sav", fileSha256: sha(), fileBytes: 1, status: "running", startedAt: new Date(Date.now() - 3_600_000) }).returning();
    await load(save({ date: "2024-03-11" }));
    expect((await db.select().from(imports).where(eq(imports.id, stuck.id)))[0]).toMatchObject({ status: "failed" });
  });

  it("reports tables and columns the registry does not know", async () => {
    const ds = save({ date: "2024-03-11" });
    ds.profile!.push(["Brand_New_Table", 1, "0123abcd", [["Id", "INTEGER", 1, 1, 1, 1, 1]]]);
    ds.profile![0][3].push(["NewColumn", "INTEGER", 0, 3, 3, 1, 3]);
    const out = await load(ds);
    expect(out.status === "succeeded" && out.summary.report).toMatchObject({ gameVersion: "1.11.0", tables: { total: 2, unknown: ["Brand_New_Table"] }, columns: { unknown: ["Races.NewColumn"] } });
  });
});
