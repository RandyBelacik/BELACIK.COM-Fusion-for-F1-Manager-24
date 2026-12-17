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
 *
 * Platform-neutral (Uint8Array only): the same code runs on the server (node:zlib) and in the
 * browser (DecompressionStream), which is how public uploads avoid sending whole saves to a function.
 */
import { indexOf, readU16BE, readU32BE, startsWith } from "../../bytes";

export const SQLITE_MAGIC = new TextEncoder().encode("SQLite format 3\0");
export const GVAS_MAGIC = new TextEncoder().encode("GVAS");

/**
 * Inflates one zlib (RFC 1950) stream that starts at input[0]. Trailing bytes after the stream must
 * be ignored. Returns null when nothing could be inflated or the output would exceed maxBytes.
 */
export type InflateFn = (input: Uint8Array, maxBytes: number) => Promise<Uint8Array | null>;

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

export type FoundDatabase = { bytes: Uint8Array; container: "raw" | "zlib"; streamOffset: number | null };

export function looksLikeSave(head: Uint8Array): boolean {
  return startsWith(head, GVAS_MAGIC) || startsWith(head, SQLITE_MAGIC);
}

export async function findSqliteDatabases(
  input: Uint8Array,
  inflate: InflateFn,
  limits: UnpackLimits = DEFAULT_LIMITS,
  onProgress?: (fraction: number) => void,
): Promise<FoundDatabase[]> {
  if (startsWith(input, SQLITE_MAGIC)) {
    return [{ bytes: sliceSqlite(input, 0), container: "raw", streamOffset: null }];
  }
  if (!startsWith(input, GVAS_MAGIC)) {
    throw new UnsupportedFileError("Not an Unreal Engine save (missing GVAS header) and not an SQLite database.");
  }
  const found: FoundDatabase[] = [];
  let tried = 0;
  let pos = 4;
  while (pos < input.length - 2 && tried < limits.maxCandidates) {
    const off = input.indexOf(0x78, pos);
    if (off < 0 || off >= input.length - 2) break;
    pos = off + 1;
    if (!isZlibHeader(input[off], input[off + 1])) continue;
    tried++;
    onProgress?.(off / input.length);
    const inflated = await inflate(input.subarray(off), limits.maxInflatedBytes);
    if (!inflated) continue;
    let dbStart = indexOf(inflated, SQLITE_MAGIC);
    while (dbStart >= 0) {
      let db: Uint8Array;
      try {
        db = sliceSqlite(inflated, dbStart);
      } catch {
        break; // a truncated or garbage match (e.g. a stream decoded from a wrong offset)
      }
      found.push({ bytes: db, container: "zlib", streamOffset: off });
      dbStart = indexOf(inflated, SQLITE_MAGIC, dbStart + db.length);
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
export function sliceSqlite(buf: Uint8Array, start: number): Uint8Array {
  if (buf.length - start < 100) throw new UnsupportedFileError("Truncated SQLite header.");
  const raw = readU16BE(buf, start + 16);
  const pageSize = raw === 1 ? 65536 : raw;
  if (pageSize < 512 || pageSize > 65536 || (pageSize & (pageSize - 1)) !== 0) {
    throw new UnsupportedFileError(`Invalid SQLite page size ${raw}.`);
  }
  const changeCounter = readU32BE(buf, start + 24);
  const pages = readU32BE(buf, start + 28);
  const versionValidFor = readU32BE(buf, start + 92);
  if (pages > 0 && versionValidFor === changeCounter) {
    const size = pages * pageSize;
    if (start + size > buf.length) throw new UnsupportedFileError("SQLite database is truncated.");
    return buf.subarray(start, start + size);
  }
  // Legacy header without a trustworthy size: take whole pages up to the next database or the end.
  const next = indexOf(buf, SQLITE_MAGIC, start + pageSize);
  const end = next < 0 ? buf.length : next;
  return buf.subarray(start, start + Math.floor((end - start) / pageSize) * pageSize);
}
