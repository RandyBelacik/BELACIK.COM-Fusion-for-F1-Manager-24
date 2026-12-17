/**
 * Locates SQLite databases inside an F1 Manager 24 save file.
 *
 * What is established, and how this code relies on it:
 * - Community tools for F1 Manager 22–24 (DatabaseEditor, xAranaktu's save repacker) edit the game
 *   state as an SQLite database extracted from the .sav file, and DatabaseEditor's dependencies
 *   include zlib (pako) and sql.js. The exact byte offsets those tools use were NOT verified here
 *   (see docs/DATA_EXTRACTION.md).
 * - So this unpacker does not hard-code offsets. It:
 *   1. accepts a plain SQLite file directly (e.g. a main.db exported by another tool);
 *   2. for an Unreal Engine save ("GVAS" magic), tries every position that has a valid zlib header,
 *      inflates it with an output cap, and
 *   3. finds SQLite databases in the inflated bytes by their documented 100-byte header
 *      (https://www.sqlite.org/fileformat.html): magic string, page size (offset 16) and
 *      database size in pages (offset 28, valid when offset 92 equals the change counter at 24).
 * Every database found is returned; the adapter chooses the one whose tables match.
 */
import { inflateSync } from "node:zlib";

export const SQLITE_MAGIC = Buffer.from("SQLite format 3\0", "latin1");
export const GVAS_MAGIC = Buffer.from("GVAS", "latin1");

export type UnpackLimits = {
  /** Max bytes one zlib stream may inflate to (decompression-bomb guard). */
  maxInflatedBytes: number;
  /** Max zlib header candidates to try. */
  maxCandidates: number;
};
export const DEFAULT_LIMITS: UnpackLimits = { maxInflatedBytes: 512 * 1024 * 1024, maxCandidates: 4096 };

export class UnsupportedFileError extends Error {
  readonly code = "UNSUPPORTED_FILE";
}

export type FoundDatabase = { bytes: Buffer; container: "raw" | "zlib"; streamOffset: number | null };

export function findSqliteDatabases(input: Uint8Array, limits: UnpackLimits = DEFAULT_LIMITS): FoundDatabase[] {
  const buf = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (buf.subarray(0, SQLITE_MAGIC.length).equals(SQLITE_MAGIC)) {
    return [{ bytes: sliceSqlite(buf, 0), container: "raw", streamOffset: null }];
  }
  if (!buf.subarray(0, 4).equals(GVAS_MAGIC)) {
    throw new UnsupportedFileError("Not an Unreal Engine save (missing GVAS header) and not an SQLite database.");
  }
  const found: FoundDatabase[] = [];
  let tried = 0;
  let pos = 4;
  while (pos < buf.length - 2 && tried < limits.maxCandidates) {
    const off = buf.indexOf(0x78, pos);
    if (off < 0 || off >= buf.length - 2) break;
    pos = off + 1;
    if (!isZlibHeader(buf[off], buf[off + 1])) continue;
    tried++;
    let inflated: Buffer;
    try {
      inflated = inflateSync(buf.subarray(off), { maxOutputLength: limits.maxInflatedBytes });
    } catch {
      continue;
    }
    let dbStart = inflated.indexOf(SQLITE_MAGIC);
    while (dbStart >= 0) {
      const db = sliceSqlite(inflated, dbStart);
      found.push({ bytes: db, container: "zlib", streamOffset: off });
      dbStart = inflated.indexOf(SQLITE_MAGIC, dbStart + db.length);
    }
  }
  if (found.length === 0) {
    throw new UnsupportedFileError(`No embedded SQLite database found (${tried} zlib candidates tried).`);
  }
  return found;
}

/** RFC 1950: CM=8 (deflate), CINFO<=7, and (CMF*256+FLG) divisible by 31. */
export function isZlibHeader(cmf: number, flg: number): boolean {
  return (cmf & 0x0f) === 8 && cmf >> 4 <= 7 && ((cmf << 8) | flg) % 31 === 0;
}

/** Returns exactly one SQLite database starting at `start`, sized from its header when valid. */
export function sliceSqlite(buf: Buffer, start: number): Buffer {
  if (buf.length - start < 100) throw new UnsupportedFileError("Truncated SQLite header.");
  const raw = buf.readUInt16BE(start + 16);
  const pageSize = raw === 1 ? 65536 : raw;
  if (pageSize < 512 || pageSize > 65536 || (pageSize & (pageSize - 1)) !== 0) {
    throw new UnsupportedFileError(`Invalid SQLite page size ${raw}.`);
  }
  const changeCounter = buf.readUInt32BE(start + 24);
  const pages = buf.readUInt32BE(start + 28);
  const versionValidFor = buf.readUInt32BE(start + 92);
  if (pages > 0 && versionValidFor === changeCounter) {
    const size = pages * pageSize;
    if (start + size > buf.length) throw new UnsupportedFileError("SQLite database is truncated.");
    return buf.subarray(start, start + size);
  }
  // Legacy header without a trustworthy size: take whole pages up to the next database or the end.
  const next = buf.indexOf(SQLITE_MAGIC, start + pageSize);
  const end = next < 0 ? buf.length : next;
  return buf.subarray(start, start + Math.floor((end - start) / pageSize) * pageSize);
}
