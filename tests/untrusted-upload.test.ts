import { gzipSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getDb, type Db } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { importProfiles, imports } from "@/db/schema";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { canonicalDataset } from "@/ingestion/canonical";
import { importParsedDataset, validateDataset } from "@/ingestion/import-service";
import { decodePayload, MAX_JSON_VALUES, PayloadError } from "@/ingestion/payload";
import { deleteSource } from "@/ingestion/sources";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";

let db: Db;
let ws: Workspace;
beforeAll(async () => {
  db = await getDb();
  await runMigrations(db);
  ws = await createWorkspace(db);
});

const career = () => {
  const ds = structuredClone(buildDevFixture());
  return { ...ds, source: { ...ds.source, slug: "f1m24-career", game: "f1m24" }, profile: [["Races", 24, "0011aabb", [["RaceID", "INTEGER", 1, 24, 24, 1, 24]]]] };
};
const meta = (n: number) => ({ filename: "x.sav", fileSha256: n.toString(16).padStart(64, "0"), fileBytes: 10 });

describe("decoding an upload", () => {
  it("reads what the browser sends", () => {
    expect(decodePayload(gzipSync(JSON.stringify({ a: [1, "ž"] })))).toEqual({ a: [1, "ž"] });
  });
  it("refuses a small file that expands to millions of values, before parsing it", () => {
    const bomb = gzipSync(`{"drivers":[${"0,".repeat(MAX_JSON_VALUES)}0]}`);
    expect(bomb.byteLength).toBeLessThan(10_000);
    const parse = vi.spyOn(JSON, "parse");
    expect(() => decodePayload(bomb)).toThrow(PayloadError);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
  });
  it("refuses broken input and text the database cannot store", () => {
    expect(() => decodePayload(Buffer.from("no gzip"))).toThrow(PayloadError);
    expect(() => decodePayload(gzipSync("{"))).toThrow(PayloadError);
    expect(() => decodePayload(gzipSync(JSON.stringify({ name: "a\0b" })))).toThrow(PayloadError);
  });
});

describe("validating an upload", () => {
  it("stops after a few broken entries instead of reporting each one", () => {
    const r = canonicalDataset.safeParse({ ...career(), drivers: Array(5000).fill(0) });
    expect(r.success).toBe(false);
    expect(r.error!.issues.length).toBeLessThan(50);
    expect(r.error!.issues[0].path).toEqual(["drivers", 0]);
  });
  it("limits the length of lists and the total number of records", () => {
    const [d] = buildDevFixture().drivers;
    const many = Array.from({ length: 5001 }, (_, i) => ({ ...d, ref: `X${i}` }));
    expect(() => validateDataset({ ...buildDevFixture(), drivers: many })).toThrow(/validation/);
    const attributes = Array.from({ length: 60 }, (_, i) => ({ key: `key_${i}`, value: 1 }));
    const staff = many.slice(0, 5000).map((s) => ({ ref: s.ref, role: "race_engineer" as const, firstName: "A", lastName: "B", attributes }));
    expect(() => validateDataset({ ...buildDevFixture(), extras: { staff } })).toThrow(/too many records/);
  });
  it("records a rejected upload, so it counts towards the daily limit", async () => {
    const out = await importParsedDataset(db, ws.id, { nonsense: true }, meta(1));
    expect(out).toMatchObject({ status: "failed", importId: expect.any(Number) });
  });
  it("handles odd metadata without an unhandled error", async () => {
    expect(await importParsedDataset(db, ws.id, career(), { ...meta(2), fileBytes: 3e9 })).toMatchObject({ status: "failed", importId: null });
    const out = await importParsedDataset(db, ws.id, { nonsense: true }, { ...meta(3), filename: "a\0/b.sav" });
    const [row] = await db.select().from(imports).where(eq(imports.id, out.status === "failed" ? out.importId! : -1));
    expect(row.filename).toBe("a__b.sav");
  });
  it("logs no value of a failed query", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const ds = career();
    ds.drivers[0] = { ...ds.drivers[0], lastName: "Typedname", dateOfBirth: "0000-01-01" };
    expect((await importParsedDataset(db, ws.id, ds, meta(4))).status).toBe("failed");
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("Typedname");
    log.mockRestore();
  });
});

describe("deleting a career", () => {
  it("removes the import records and file profiles of its saves", async () => {
    const own = await createWorkspace(db);
    const other = await createWorkspace(db);
    const first = await importParsedDataset(db, own.id, career(), meta(5));
    expect(first).toMatchObject({ status: "succeeded" });
    expect((await importParsedDataset(db, own.id, career(), meta(5))).status).toBe("duplicate");
    expect((await importParsedDataset(db, other.id, career(), meta(5))).status).toBe("succeeded");
    expect(await db.select().from(importProfiles)).toHaveLength(2);
    expect(await deleteSource(db, own.id, "f1m24-career")).toBe(true);
    expect(await db.select().from(imports).where(eq(imports.workspaceId, own.id))).toHaveLength(0);
    expect(await db.select().from(imports).where(eq(imports.workspaceId, other.id))).toHaveLength(1);
    expect(await db.select().from(importProfiles)).toHaveLength(1);
  });
});
