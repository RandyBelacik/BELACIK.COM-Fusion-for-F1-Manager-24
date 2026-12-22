/**
 * Global search index: it must only list entities of the visitor's own workspace, because the
 * ids it returns are guessable integers used in URLs.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { importDataset } from "@/ingestion/import-service";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));

const { importedEntities, importedFiles, listSeasons, searchIndex } = await import("@/services/data");

let a: Workspace;
let b: Workspace;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  const db = await getDb();
  await runMigrations(db);
  a = await createWorkspace(db);
  b = await createWorkspace(db);
  expect((await importDataset(db, a.id, buildDevFixture(), "fixture")).status).toBe("succeeded");
});
afterAll(() => closeDb());

describe("search index", () => {
  it("lists seasons, races, drivers and constructors of the current workspace", async () => {
    current = a;
    const items = await searchIndex();
    const kinds = new Set(items.map((i) => i.kind));
    expect([...kinds].sort()).toEqual(["driver", "race", "season", "team"]);
    expect(items.filter((i) => i.kind === "driver")).toHaveLength(21);
    for (const i of items.filter((x) => !x.href.startsWith("/report/"))) expect(i.href).toBe(`/${{ season: "seasons", race: "races", driver: "drivers", team: "teams" }[i.kind]}/${i.id}`);
  });

  it("returns nothing from another workspace", async () => {
    current = b;
    expect(await searchIndex()).toEqual([]);
    current = undefined;
    expect(await searchIndex()).toEqual([]);
  });

  it("gives page ids for the game's ids only to the workspace that owns the career", async () => {
    current = a;
    const source = (await listSeasons())[0].sourceId;
    const pages = (await importedEntities(source))!;
    expect(Object.keys(pages.drivers)).toHaveLength(21);
    expect(Object.values(await importedFiles())).toEqual([source]);
    current = b;
    expect(await importedEntities(source)).toBeNull();
    expect(await importedFiles()).toEqual({});
  });
});
