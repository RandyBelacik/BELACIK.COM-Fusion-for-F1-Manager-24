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
import { TRACKS_COOKIE } from "@/lib/tracks";
import { jar } from "./helpers/request";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));

const { getRace, getRaceNeighbours, importedEntities, importedFiles, listRaces, listSeasons, searchIndex } = await import("@/services/data");
const { careerGraph } = await import("@/services/core");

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

  it("calls a circuit what the visitor says it is, on the pages, in the search and in the Core, and keeps what the save says", async () => {
    current = a;
    const season = (await listSeasons())[0];
    const before = await listRaces(season.id);
    const [monza, own] = [before.find((r) => r.circuitName === "Autodromo Nazionale Monza")!, before.find((r) => r.circuitName === "Silverstone Circuit")!];
    jar.set(TRACKS_COOKIE, encodeURIComponent(JSON.stringify({ [monza.race.circuitId!]: "portimao", [own.race.circuitId!]: "Kalinago Circuit" })));
    const after = await listRaces(season.id);
    expect(after.find((r) => r.race.id === monza.race.id)).toMatchObject({ circuitName: "Algarve International Circuit", saved: "Autodromo Nazionale Monza", race: { name: "Portuguese Grand Prix", country: "Portugal", round: monza.race.round } });
    // Nobody knows this one: it keeps the name it was given and the country of the save.
    expect(after.find((r) => r.race.id === own.race.id)).toMatchObject({ circuitName: "Kalinago Circuit", race: { name: "Kalinago Grand Prix", country: "United Kingdom" } });
    expect(after.filter((r) => r.saved == null).map((r) => r.race.name)).toEqual(before.filter((r) => r !== monza && r !== own).map((r) => r.race.name));
    expect(await getRace(monza.race.id)).toMatchObject({ saved: "Autodromo Nazionale Monza", circuit: { name: "Algarve International Circuit" }, race: { name: "Portuguese Grand Prix" } });
    expect((await getRaceNeighbours(season.id, monza.race.round - 1)).next?.name).toBe("Portuguese Grand Prix");
    expect((await searchIndex()).find((i) => i.kind === "race" && i.id === monza.race.id)?.label).toContain("Portuguese Grand Prix");
    const names = (await careerGraph(season.sourceId))!.nodes.map((n) => n.n);
    expect(names).toEqual(expect.arrayContaining(["Algarve International Circuit", "Kalinago Circuit", `${season.year} Portuguese Grand Prix`]));
    jar.clear();
    expect(await listRaces(season.id)).toEqual(before);
  });
});
