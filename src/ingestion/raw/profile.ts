/**
 * Raw profile of one SQLite database inside a save: every table and column with its declared type and
 * simple statistics. It describes the file, not its meaning (that is the field registry, see registry/).
 *
 * Privacy: a profile is sent to the server with an import, so it never contains text from the save. Numeric
 * columns carry minimum and maximum; text columns only counts. The player's own tables (Player*) have one row,
 * where a minimum would be the value itself, so they carry counts only. Text can be read in the Data Explorer, which
 * works on the user's own device.
 *
 * Platform-neutral like the rest of the adapter code.
 */
import type { Database, SqlValue } from "sql.js";

export type RawColumnProfile = {
  name: string;
  /** Type as declared in the save's CREATE TABLE statement ("" when none). */
  type: string;
  /** 1-based position in the primary key, 0 when not part of it. */
  pk: number;
  nonNull: number;
  distinct: number;
  /** Smallest and largest value, numeric columns only. */
  min: number | null;
  max: number | null;
};
export type RawTableProfile = { name: string; rows: number; columns: RawColumnProfile[]; /** FNV-1a of the numeric aggregates; equal hashes mean "no change seen". */ hash: string };
export type RawForeignKey = { from: string; table: string; to: string };

export const quoteIdent = (name: string) => `"${name.replaceAll('"', '""')}"`;

const TABLE_LIST = "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name";

export function tableNames(db: Database): string[] {
  return (db.exec(TABLE_LIST)[0]?.values ?? []).map(([n]) => String(n));
}

export type ColumnInfo = { name: string; type: string; pk: number; notNull: boolean };

export function columnInfo(db: Database, table: string): ColumnInfo[] {
  return (db.exec(`PRAGMA table_info(${quoteIdent(table)})`)[0]?.values ?? []).map((r) => ({
    name: String(r[1]),
    type: String(r[2] ?? "").toUpperCase(),
    notNull: Number(r[3]) === 1,
    pk: Number(r[5] ?? 0),
  }));
}

export function foreignKeys(db: Database, table: string): RawForeignKey[] {
  return (db.exec(`PRAGMA foreign_key_list(${quoteIdent(table)})`)[0]?.values ?? []).map((r) => ({ table: String(r[2]), from: String(r[3]), to: String(r[4] ?? "") }));
}

const finite = (v: SqlValue | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function profileTable(db: Database, table: string): RawTableProfile {
  const t = quoteIdent(table);
  const cols = columnInfo(db, table);
  // One scan per table: count, non-null, distinct, and numeric range and sum of every column. SUM is only
  // used for the change hash: it catches edits that leave counts and range untouched.
  const parts = cols.flatMap(({ name }) => {
    const c = quoteIdent(name);
    const number = `CASE WHEN typeof(${c}) IN ('integer','real') THEN ${c} END`;
    return [`COUNT(${c})`, `COUNT(DISTINCT ${c})`, `MIN(${number})`, `MAX(${number})`, `TOTAL(${number})`, `TOTAL(LENGTH(${c}))`];
  });
  // SQLite allows 2,000 result columns by default; the widest save table stays far below 333 columns.
  const row = db.exec(`SELECT COUNT(*)${parts.length ? `, ${parts.join(", ")}` : ""} FROM ${t}`)[0]?.values[0] ?? [];
  const rows = Number(row[0] ?? 0);
  const personal = /^Player/.test(table);
  const columns = cols.map((c, i): RawColumnProfile => {
    const o = 1 + i * 6;
    return { name: c.name, type: c.type, pk: c.pk, nonNull: Number(row[o] ?? 0), distinct: Number(row[o + 1] ?? 0), min: personal ? null : finite(row[o + 2]), max: personal ? null : finite(row[o + 3]) };
  });
  return { name: table, rows, columns, hash: fnv1a(JSON.stringify(row)) };
}

export function profileDatabase(db: Database, read?: (table: string) => void): RawTableProfile[] {
  return tableNames(db).map((t) => {
    const p = profileTable(db, t);
    read?.(t);
    return p;
  });
}

export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Tables added, removed or changed between two profiles of the same career (older first). */
export function diffProfiles(before: RawTableProfile[], after: RawTableProfile[]) {
  const old = new Map(before.map((t) => [t.name, t]));
  const now = new Map(after.map((t) => [t.name, t]));
  return {
    added: after.filter((t) => !old.has(t.name)).map((t) => t.name),
    removed: before.filter((t) => !now.has(t.name)).map((t) => t.name),
    changed: after
      .filter((t) => old.has(t.name) && old.get(t.name)!.hash !== t.hash)
      .map((t) => ({ name: t.name, rowsBefore: old.get(t.name)!.rows, rowsAfter: t.rows })),
  };
}
