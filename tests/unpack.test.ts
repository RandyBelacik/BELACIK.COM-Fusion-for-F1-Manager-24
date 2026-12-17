import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { findSqliteDatabases as find, isZlibHeader, sliceSqlite, UnsupportedFileError, type UnpackLimits } from "@/ingestion/adapters/f1m24/unpack";
import { inflateNode } from "@/ingestion/platform/inflate-node";
import { inflateWeb } from "@/ingestion/platform/inflate-web";
import { buildSyntheticDb, wrapAsGvas } from "./helpers/synthetic-save";

describe.each([
  ["node:zlib", inflateNode],
  ["DecompressionStream", inflateWeb],
] as const)("unpacker (%s)", (_name, inflate) => {
  const findSqliteDatabases = (bytes: Uint8Array, limits?: UnpackLimits) => find(bytes, inflate, limits);

  it("validates zlib headers per RFC 1950", () => {
    expect(isZlibHeader(0x78, 0x9c)).toBe(true);
    expect(isZlibHeader(0x78, 0xda)).toBe(true);
    expect(isZlibHeader(0x78, 0x01)).toBe(true);
    expect(isZlibHeader(0x78, 0x00)).toBe(false);
  });

  it("accepts a raw SQLite database and sizes it from the header", async () => {
    const db = await buildSyntheticDb();
    const withJunk = Buffer.concat([Buffer.from(db), Buffer.alloc(4096, 7)]);
    const [found] = await findSqliteDatabases(withJunk);
    expect(found.container).toBe("raw");
    expect(found.bytes.length).toBe(db.length);
  });

  it("finds a SQLite database inside a zlib stream of a GVAS container, skipping false zlib headers", async () => {
    const db = await buildSyntheticDb();
    const found = await findSqliteDatabases(wrapAsGvas(db));
    expect(found).toHaveLength(1);
    expect(found[0].container).toBe("zlib");
    expect(Buffer.compare(found[0].bytes, Buffer.from(db))).toBe(0);
  });

  it("returns every database when a stream holds more than one", async () => {
    const db = Buffer.from(await buildSyntheticDb());
    const file = Buffer.concat([Buffer.from("GVAS"), Buffer.alloc(8), deflateSync(Buffer.concat([db, db]))]);
    expect(await findSqliteDatabases(file)).toHaveLength(2);
  });

  it("rejects files that are neither GVAS nor SQLite, regardless of extension", async () => {
    await expect(findSqliteDatabases(Buffer.from("PK\u0003\u0004 not a save"))).rejects.toThrow(UnsupportedFileError);
  });

  it("rejects a GVAS file without an embedded database", async () => {
    await expect(findSqliteDatabases(Buffer.concat([Buffer.from("GVAS"), deflateSync(Buffer.from("hello"))]))).rejects.toThrow(/No embedded SQLite/);
  });

  it("enforces the decompression cap", async () => {
    const big = Buffer.concat([Buffer.from("GVAS"), deflateSync(Buffer.alloc(2_000_000))]);
    await expect(findSqliteDatabases(big, { maxInflatedBytes: 1000, maxCandidates: 10 })).rejects.toThrow(UnsupportedFileError);
  });

  it("rejects truncated databases", async () => {
    const db = Buffer.from(await buildSyntheticDb());
    expect(() => sliceSqlite(db.subarray(0, db.length - 100), 0)).toThrow(/truncated/);
  });
});
