/**
 * Integration tests against a real PostgreSQL engine (PGlite, in memory): migrations, constraints,
 * upsert counting, duplicate detection, transactional rollback and historical team affiliation.
 */
import { and, count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb, type Db } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { dataSources, drivers, imports, raceResults, races, seasons, teams } from "@/db/schema";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { importDataset, importFile } from "@/ingestion/import-service";
import { deleteSource } from "@/ingestion/sources";
import { buildSyntheticDb, wrapAsGvas } from "./helpers/synthetic-save";

let db: Db;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  db = await getDb();
  await runMigrations(db);
});
afterAll(() => closeDb());

const clone = <T>(x: T): T => structuredClone(x);

describe("import pipeline", () => {
  it("imports the development fixture with every row counted as inserted", async () => {
    const out = await importDataset(db, buildDevFixture(), "fixture");
    expect(out.status).toBe("succeeded");
    if (out.status !== "succeeded") return;
    expect(out.totals.inserted).toBe(out.totals.extracted);
    expect(out.summary.entities.drivers.inserted).toBe(21);
    const [{ n }] = await db.select({ n: count() }).from(raceResults);
    expect(n).toBe(out.summary.entities.raceResults.extracted);
  });

  it("detects an identical re-import as a duplicate and writes nothing", async () => {
    const before = (await db.select({ n: count() }).from(raceResults))[0].n;
    const out = await importDataset(db, buildDevFixture(), "fixture again");
    expect(out.status).toBe("duplicate");
    expect((await db.select({ n: count() }).from(raceResults))[0].n).toBe(before);
  });

  it("counts updated and unchanged rows when a source changes", async () => {
    const ds = clone(buildDevFixture());
    ds.drivers[0].nationality = "Changed";
    ds.seasons[1].races[0].results[0].points = 26;
    const out = await importDataset(db, ds, "fixture edited");
    expect(out.status).toBe("succeeded");
    if (out.status !== "succeeded") return;
    expect(out.summary.entities.drivers).toMatchObject({ inserted: 0, updated: 1, skipped: 20 });
    expect(out.summary.entities.raceResults).toMatchObject({ inserted: 0, updated: 1 });
  });

  it("keeps the team a driver represented at the time of each result", async () => {
    const [src] = await db.select().from(dataSources).where(eq(dataSources.slug, "dev-fixture"));
    const [d21] = await db.select().from(drivers).where(and(eq(drivers.sourceId, src.id), eq(drivers.sourceRef, "D21")));
    const [d08] = await db.select().from(drivers).where(and(eq(drivers.sourceId, src.id), eq(drivers.sourceRef, "D08")));
    const teamRefs = async (driverId: number) =>
      (
        await db
          .selectDistinct({ ref: teams.sourceRef, year: seasons.year })
          .from(raceResults)
          .innerJoin(teams, eq(teams.id, raceResults.teamId))
          .innerJoin(races, eq(races.id, raceResults.raceId))
          .innerJoin(seasons, eq(seasons.id, races.seasonId))
          .where(eq(raceResults.driverId, driverId))
      ).map((r) => `${r.year}:${r.ref}`).sort();
    expect(await teamRefs(d08.id)).toEqual(["2024:T04", "2025:T08"]);
    expect(await teamRefs(d21.id)).toEqual(["2025:T09"]);
  });

  it("rolls back the whole import when validation fails, and records the failure", async () => {
    const ds: CanonicalDatasetInput = clone(buildDevFixture());
    ds.source = { ...ds.source, slug: "broken-source" };
    ds.seasons[0].races[0].results[1].finishPosition = ds.seasons[0].races[0].results[0].finishPosition; // duplicate position
    const out = await importDataset(db, ds, "broken");
    expect(out.status).toBe("failed");
    if (out.status !== "failed") return;
    expect(out.details.join("\n")).toMatch(/Duplicate 2024 R1 (sprint|race) position/);
    expect(await db.select().from(dataSources).where(eq(dataSources.slug, "broken-source"))).toHaveLength(0);
    const [rec] = await db.select().from(imports).where(eq(imports.id, out.importId!));
    expect(rec.status).toBe("failed");
  });

  it("rejects references to unknown drivers", async () => {
    const ds = clone(buildDevFixture());
    ds.source = { ...ds.source, slug: "bad-refs" };
    ds.seasons[0].races[0].results[0].driverRef = "NOPE";
    const out = await importDataset(db, ds, "bad refs");
    expect(out.status).toBe("failed");
    if (out.status === "failed") expect(out.details.join("\n")).toMatch(/unknown driver NOPE/);
  });

  it("refuses to delete a driver who still has results", async () => {
    const [r] = await db.select().from(raceResults).limit(1);
    await expect(db.delete(drivers).where(eq(drivers.id, r.driverId))).rejects.toThrow();
  });

  it("enforces result consistency at the database level too", async () => {
    const [r] = await db.select().from(raceResults).limit(1);
    await expect(db.update(raceResults).set({ status: "dnf" }).where(eq(raceResults.id, r.id))).rejects.toThrow();
  });

  it("imports a synthetic F1 Manager 24 save end to end and rejects unknown formats", async () => {
    const save = wrapAsGvas(await buildSyntheticDb({ withSprint: true }));
    const ok = await importFile(db, { name: "career.sav", bytes: save }, { careerName: "Test career" });
    expect(ok.status).toBe("succeeded");
    if (ok.status === "succeeded") {
      expect(ok.summary.entities.raceResults.extracted).toBe(12);
      expect(ok.summary.entities.races.extracted).toBe(3);
    }
    const bad = await importFile(db, { name: "career.sav", bytes: Buffer.from("definitely not a save") }, {});
    expect(bad).toMatchObject({ status: "failed", importId: null });
    const empty = await importFile(db, { name: "e.sav", bytes: new Uint8Array() }, {});
    expect(empty.status).toBe("failed");
  });

  it("allows re-importing the fixture after its source was deleted", async () => {
    expect(await deleteSource(db, "dev-fixture")).toBe(true);
    expect(await db.select().from(drivers).where(eq(drivers.sourceRef, "D01"))).toHaveLength(0);
    const out = await importDataset(db, buildDevFixture(), "fixture reloaded");
    expect(out.status).toBe("succeeded");
  });
});
