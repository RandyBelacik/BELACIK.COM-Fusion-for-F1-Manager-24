/**
 * What is read once and kept: a kept graph must never outlive an import or a new name, and must never be given to
 * another workspace. The calendar of a whole career is the calendars of its seasons.
 */
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { dataSources, imports, workspaces } from "@/db/schema";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { importDataset } from "@/ingestion/import-service";
import { createWorkspace, touchWorkspace, visitWorkspace, type Workspace } from "@/ingestion/workspaces";
import "./helpers/request";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));

const { listCareerRaces, listRaces, listSeasons } = await import("@/services/data");
const { careerGraph, careerText } = await import("@/services/core");

let a: Workspace;
let b: Workspace;
let source: number;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  const db = await getDb();
  await runMigrations(db);
  a = await createWorkspace(db);
  b = await createWorkspace(db);
  expect((await importDataset(db, a.id, buildDevFixture(), "fixture")).status).toBe("succeeded");
  current = a;
  source = (await listSeasons())[0].sourceId;
});
afterAll(() => closeDb());

describe("the text of a career for the Core", () => {
  it("is the graph, and is kept for the next time", async () => {
    current = a;
    const text = (await careerText(source))!;
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(await careerGraph(source))));
    const db = await getDb();
    // Nothing but an import writes results, so a change behind its back is not looked for: this shows that the text was kept.
    await db.execute(sql`update drivers set last_name = 'Changed' where source_id = ${source}`);
    expect(await careerText(source)).toBe(text);
    await db.update(imports).set({ finishedAt: new Date() }).where(eq(imports.sourceId, source));
    expect(await careerText(source)).toContain("Changed");
  });

  it("follows a new name of the career", async () => {
    current = a;
    const db = await getDb();
    await db.update(dataSources).set({ name: "Another name" }).where(eq(dataSources.id, source));
    expect(await careerText(source)).toContain("Another name");
  });

  it("is never given to another workspace, kept or not", async () => {
    current = b;
    expect(await careerText(source)).toBeNull();
    current = undefined;
    expect(await careerText(source)).toBeNull();
  });
});

describe("the calendar of a career", () => {
  it("holds the races of every season in their order", async () => {
    current = a;
    const seasons = (await listSeasons()).toSorted((x, y) => x.year - y.year);
    const single = (await Promise.all(seasons.map((s) => listRaces(s.id)))).flat();
    expect((await listCareerRaces(source)).map((r) => r.race.id)).toEqual(single.map((r) => r.race.id));
    current = b;
    expect(await listCareerRaces(source)).toEqual([]);
  });
});

describe("the visit of a workspace", () => {
  it("is noted again only after an hour", async () => {
    const db = await getDb();
    expect((await visitWorkspace(db, a.publicId))?.due).toBe(false);
    await db.update(workspaces).set({ lastSeenAt: new Date(Date.now() - 2 * 3600_000) }).where(eq(workspaces.id, a.id));
    expect((await visitWorkspace(db, a.publicId))?.due).toBe(true);
    await touchWorkspace(db, a.id);
    expect((await visitWorkspace(db, a.publicId))?.due).toBe(false);
    expect(await visitWorkspace(db, "not a key")).toBeUndefined();
  });
});
