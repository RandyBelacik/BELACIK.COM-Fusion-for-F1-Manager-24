/** The time before the career: read without believing what contradicts itself, stored apart, and never lost or doubled. */
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb, type Db } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { dataSources, pastRaces, pastResults, pastStandings, pastTeamTotals, raceResults, seasons } from "@/db/schema";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { readBefore } from "@/ingestion/adapters/f1m24/before";
import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { importParsedDataset, validateDataset } from "@/ingestion/import-service";
import { loadSqlJs } from "@/ingestion/platform/sqlite-node";
import { listTables } from "@/ingestion/sqlite";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";
import { parseBefore } from "@/lib/appearance";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));
const { listPastResults, listPastStandings } = await import("@/services/before");

describe("history in a save", () => {
  type Line = [race: number, place: number, driver: number, team: number, points: number];
  const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0];
  const race = (id: number, change: (l: Line, i: number) => Line = (l) => l): Line[] => POINTS.map((p, i) => change([id, i + 1, i + 1, Math.floor(i / 2) + 1, p], i));
  async function read(lines: Line[]) {
    const SQL = await loadSqlJs();
    const db = new SQL.Database();
    db.run(`CREATE TABLE Races (RaceID INTEGER, TrackID INTEGER, Day INTEGER);
      CREATE TABLE Races_Results (Season INTEGER, RaceID INTEGER, FinishingPos INTEGER, DriverID INTEGER, TeamID INTEGER, Points INTEGER, DNF INTEGER, StartingPos INTEGER);
      CREATE TABLE Teams (TeamID INTEGER, SeasonsEnteredBeforeGameStart INTEGER);
      INSERT INTO Teams VALUES (1, 12), (2, 0);`);
    for (const id of new Set(lines.map((l) => l[0]))) db.run(`INSERT INTO Races VALUES (${id}, 1, ${45000 + id})`);
    for (const [r, place, driver, team, points] of lines) db.run(`INSERT INTO Races_Results VALUES (2023, ${r}, ${place}, ${driver}, ${team}, ${points}, 0, ${place})`);
    const refs = new Set(["1", "2", "3", "4", "5", "6"]);
    const out = readBefore({ db, tables: listTables(db), first: 2024, person: (r) => (Number(r) <= 12 ? `Driver ${r}` : null), team: (r) => `Team ${r}`, isF1Team: () => true, driverRefs: new Set(["1", "2"]), teamRefs: refs, circuitRefs: new Set(["1"]), track: () => "Bahrain" });
    db.close();
    return out;
  }

  it("keeps a whole race, and the name of someone who is no driver of the career", async () => {
    const { before } = await read(race(1));
    expect(before.races[0].results).toHaveLength(12);
    expect(before.races[0].results[0]).toMatchObject({ name: "Driver 1", driverRef: "1", teamRef: "1", position: 1, points: 25 });
    expect(before.races[0].results[4]).toMatchObject({ name: "Driver 5", driverRef: null, points: 10 });
    expect(before.teams).toEqual([expect.objectContaining({ teamRef: "1", seasonsEntered: 12, wins: null })]);
  });

  it("leaves points and constructors empty where the save contradicts itself, and says so", async () => {
    const { before, notes } = await read([
      ...race(1, (l, i) => (i === 7 ? [l[0], l[1], l[2], l[3], 25] : l)),
      ...race(2, (l, i) => (i === 5 ? [l[0], l[1], l[2], 1, l[4]] : l)),
      ...race(3).slice(0, 2),
    ]);
    expect(before.races.map((r) => [r.results.length, r.results.every((x) => x.points == null), r.results.every((x) => x.teamRef == null)])).toEqual([[12, true, false], [12, false, true], [2, false, false]]);
    expect(notes[0]).toMatch(/3 race\(s\).*1 hold only the first places, 1 no usable points, and in 1 the constructors/);
  });
});

describe("history in the database", () => {
  let db: Db;
  let ws: Workspace;
  const save = (more: (d: CanonicalDatasetInput) => void = () => {}) => {
    const d = structuredClone(buildDevFixture());
    d.source = { ...d.source, game: "f1m24", kind: "game_save", slug: "career", careerGuid: "C".repeat(32) };
    more(d);
    return d;
  };
  const load = async (d: CanonicalDatasetInput, n: string) => {
    const out = await importParsedDataset(db, ws.id, d, { filename: `${n}.sav`, fileSha256: n.repeat(64), fileBytes: 1 });
    expect(out, JSON.stringify(out).slice(0, 600)).toMatchObject({ status: "succeeded" });
  };
  const counts = async () => Promise.all([pastStandings, pastRaces, pastResults, pastTeamTotals, raceResults].map(async (t) => (await db.select().from(t)).length));
  beforeAll(async () => {
    delete process.env.DATABASE_URL;
    process.env.PGLITE_DIR = "memory://";
    db = await getDb();
    await runMigrations(db);
    ws = await createWorkspace(db);
  });
  afterAll(() => closeDb());

  it("adds it to a career that was imported without it, once, and touches no result", async () => {
    const bare = save((d) => { d.extras!.before = null; });
    await load(bare, "1");
    const [, , , , results] = await counts();
    expect(await counts()).toEqual([0, 0, 0, 0, results]);
    await load(save(), "2");
    const full = await counts();
    expect(full[0]).toBeGreaterThan(80);
    expect(full.slice(1)).toEqual([36, 702, 10, results]);
    // A later save that lost part of its history takes nothing away.
    const less = save((d) => { d.extras!.before!.finals = d.extras!.before!.finals!.slice(0, 3); d.extras!.before!.races = []; });
    await load(less, "3");
    expect(await counts()).toEqual(full);
  });

  it("is read only by its owner, and never for a season the career has raced", async () => {
    const [source] = await db.select().from(dataSources).where(eq(dataSources.workspaceId, ws.id));
    current = ws;
    expect(new Set((await listPastStandings(source.id)).map((r) => r.season))).toEqual(new Set([2021, 2022, 2023]));
    expect(await listPastResults(source.id)).toHaveLength(702);
    current = await createWorkspace(db);
    expect(await listPastStandings(source.id)).toEqual([]);
    expect(await listPastResults(source.id)).toEqual([]);
    expect((await db.select().from(seasons)).map((s) => s.year).sort()).toEqual([2024, 2025]);
  });

  it("refuses history that names someone who does not exist", () => {
    expect(() => validateDataset(save((d) => { d.extras!.before!.finals![0].driverRef = "nobody"; }))).toThrow();
  });
});

describe("switch", () => {
  it("takes only a clear yes or no from the browser's storage", () => {
    expect([true, false, "false", null, 0, {}].map((v) => parseBefore(v, true))).toEqual([true, false, true, true, true, true]);
  });
});
