/**
 * Read-only access to the raw tables of an opened save, for the Data Explorer. Works on databases held in
 * memory: in the browser inside a Web Worker (the file never leaves the device), in Node for tests.
 * Values are returned as stored; interpretation comes from the field registry.
 */
import type { Database, SqlValue } from "sql.js";
import { columnInfo, foreignKeys, profileTable, quoteIdent, tableNames, type ColumnInfo, type RawForeignKey, type RawTableProfile } from "./profile";

export type RawValue = string | number | null;
export type RawFilter = { column: string; op: "eq" | "ne" | "gt" | "lt" | "contains" | "null" | "notnull"; value?: RawValue; /** Ids whose readable name fits the value; matched as well. */ ids?: RawValue[] };
/** The words of a search; more than six are ignored. */
export const searchWords = (search?: string) => (search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 6);

export type RawRowsQuery = { table: string; /** One record only. */ rowid?: number; /** Per word of the search and column: ids whose readable name fits. */ searchIds?: Record<string, RawValue[]>[]; offset?: number; limit?: number; sort?: { column: string; dir: "asc" | "desc" } | null; search?: string; filters?: RawFilter[] };
export type RawRows = { columns: string[]; rows: RawValue[][]; /** SQLite rowid per row, null for WITHOUT ROWID tables. */ ids: (number | null)[]; total: number };
export type RawColumnStats = { nulls: number; distinct: number; min: RawValue; max: RawValue; mean: number | null; top: { value: RawValue; count: number }[] };
export type RawRelation = { table: string; column: string; value: RawValue; rows: number };
export type RawTableDiff = {
  key: string[];
  added: number;
  removed: number;
  changed: number;
  columns: { name: string; changed: number }[];
  sample: { key: RawValue[]; column: string; before: RawValue; after: RawValue }[];
  /** The first rows only the newer state has, with all shared columns. */
  addedRows: { columns: string[]; rows: RawValue[][] };
  /** Set when rows cannot be matched because the table has no primary key. */
  unkeyed?: boolean;
};

export const MAX_ROWS = 500;
/** Names can fit many ids; SQLite limits the number of parameters. */
const MAX_IDS = 1000;
/** Longer text (images encoded as text, for example) is shortened before it leaves the worker. */
export const MAX_TEXT = 2000;

export class ExplorerError extends Error {}

function clip(v: SqlValue): RawValue {
  if (v instanceof Uint8Array) return `[binary, ${v.length} bytes]`;
  if (typeof v === "string" && v.length > MAX_TEXT) return `${v.slice(0, MAX_TEXT)}… [${v.length} characters]`;
  return v as RawValue;
}

export class RawExplorer {
  private readonly names: string[];
  private readonly cols = new Map<string, ColumnInfo[]>();
  private readonly profiles = new Map<string, RawTableProfile>();
  private fks: Map<string, RawForeignKey[]> | null = null;

  constructor(readonly db: Database) {
    this.names = tableNames(db);
  }

  tables(): { name: string; rows: number; columns: ColumnInfo[]; foreignKeys: RawForeignKey[] }[] {
    return this.names.map((name) => ({
      name,
      rows: Number(this.db.exec(`SELECT COUNT(*) FROM ${quoteIdent(name)}`)[0]?.values[0][0] ?? 0),
      columns: this.columns(name),
      foreignKeys: this.keys().get(name) ?? [],
    }));
  }

  columns(table: string): ColumnInfo[] {
    this.assertTable(table);
    return this.cols.get(table) ?? this.cols.set(table, columnInfo(this.db, table)).get(table)!;
  }

  profile(table: string): RawTableProfile {
    this.assertTable(table);
    return this.profiles.get(table) ?? this.profiles.set(table, profileTable(this.db, table)).get(table)!;
  }

  rows(q: RawRowsQuery): RawRows {
    const cols = this.columns(q.table);
    const names = cols.map((c) => c.name);
    const one = q.rowid != null && this.hasRowid(q.table);
    const { where, params } = one ? { where: " WHERE rowid = ?", params: [q.rowid!] } : this.where(q.table, q.filters ?? [], q.search, q.searchIds);
    const from = `${quoteIdent(q.table)}${where}`;
    const total = Number(this.exec(`SELECT COUNT(*) FROM ${from}`, params)[0]?.[0] ?? 0);
    const order = q.sort ? ` ORDER BY ${this.column(q.table, q.sort.column)} IS NULL, ${this.column(q.table, q.sort.column)} ${q.sort.dir === "desc" ? "DESC" : "ASC"}` : "";
    const limit = Math.min(Math.max(1, Math.floor(q.limit ?? 100)), MAX_ROWS);
    const offset = Math.max(0, Math.floor(q.offset ?? 0));
    const list = names.map(quoteIdent).join(", ");
    const tail = `${order} LIMIT ${limit} OFFSET ${offset}`;
    if (this.hasRowid(q.table)) {
      const rows = this.exec(`SELECT rowid, ${list} FROM ${from}${tail}`, params);
      return { columns: names, rows: rows.map((r) => r.slice(1).map(clip)), ids: rows.map((r) => Number(r[0])), total };
    }
    const rows = this.exec(`SELECT ${list} FROM ${from}${tail}`, params);
    return { columns: names, rows: rows.map((r) => r.map(clip)), ids: rows.map(() => null), total };
  }

  stats(table: string, column: string): RawColumnStats {
    const c = this.column(table, column);
    const t = quoteIdent(table);
    const [r] = this.exec(`SELECT COUNT(*) - COUNT(${c}), COUNT(DISTINCT ${c}), MIN(${c}), MAX(${c}), AVG(CASE WHEN typeof(${c}) IN ('integer','real') THEN ${c} END) FROM ${t}`);
    const top = this.exec(`SELECT ${c}, COUNT(*) AS n FROM ${t} GROUP BY ${c} ORDER BY n DESC, ${c} LIMIT 12`);
    return { nulls: Number(r[0]), distinct: Number(r[1]), min: clip(r[2]), max: clip(r[3]), mean: r[4] == null ? null : Number(r[4]), top: top.map(([v, n]) => ({ value: clip(v), count: Number(n) })) };
  }

  /**
   * Records in other tables that refer to a value of this table's column, following the foreign keys declared
   * in the save. Only declared keys are used, so a relation shown here is a fact of the file.
   */
  referencedBy(table: string, column: string, value: RawValue): RawRelation[] {
    this.column(table, column);
    if (value == null) return [];
    const out: RawRelation[] = [];
    for (const [name, keys] of this.keys()) {
      for (const k of keys) {
        if (k.table !== table || (k.to && k.to !== column)) continue;
        const n = Number(this.exec(`SELECT COUNT(*) FROM ${quoteIdent(name)} WHERE ${quoteIdent(k.from)} = ?`, [value])[0]?.[0] ?? 0);
        if (n > 0) out.push({ table: name, column: k.from, value, rows: n });
      }
    }
    return out.sort((a, b) => a.table.localeCompare(b.table));
  }

  /** Runs one read-only statement (developer mode). The database is an in-memory copy, so the file is never at risk. */
  query(sql: string, limit = MAX_ROWS): { columns: string[]; rows: RawValue[][]; truncated: boolean } {
    const text = sql.trim().replace(/;+\s*$/, "");
    if (!/^(select|with|explain|pragma\s+(table_info|foreign_key_list|index_list|table_list))\b/i.test(text)) throw new ExplorerError("Only SELECT, WITH, EXPLAIN and schema PRAGMA statements can run here.");
    this.db.run("PRAGMA query_only = ON");
    const stmt = this.db.prepare(text);
    try {
      const rows: RawValue[][] = [];
      let truncated = false;
      while (stmt.step()) {
        if (rows.length >= limit) {
          truncated = true;
          break;
        }
        rows.push(stmt.get().map(clip));
      }
      return { columns: stmt.getColumnNames(), rows, truncated };
    } finally {
      stmt.free();
    }
  }

  private where(table: string, filters: RawFilter[], search?: string, searchIds: Record<string, RawValue[]>[] = []): { where: string; params: RawValue[] } {
    const parts: string[] = [];
    const params: RawValue[] = [];
    const among = (c: string, ids: RawValue[] | undefined) => {
      const list = (ids ?? []).slice(0, MAX_IDS);
      params.push(...list);
      return list.length ? ` OR ${c} IN (${list.map(() => "?").join(", ")})` : "";
    };
    for (const f of filters) {
      const c = this.column(table, f.column);
      if (f.op === "null" || (f.op === "eq" && f.value === null)) parts.push(`${c} IS NULL`);
      else if (f.op === "notnull") parts.push(`${c} IS NOT NULL`);
      else if (f.op === "contains") {
        params.push(like(String(f.value ?? "")));
        parts.push(`(${c} LIKE ? ESCAPE '\\'${among(c, f.ids)})`);
      } else if (f.op === "eq" || f.op === "ne") {
        params.push(f.value ?? null);
        parts.push(`${f.op === "ne" ? "NOT " : ""}(${c} IS ?${among(c, f.ids)})`);
      } else {
        parts.push(`${c} ${f.op === "gt" ? ">" : "<"} ?`);
        params.push(f.value ?? null);
      }
    }
    // Every word has to fit somewhere in the row, so "austrian lindblad" finds one driver in one race.
    for (const [i, word] of searchWords(search).entries()) {
      const any = this.columns(table).map((c) => {
        params.push(like(word));
        return `${quoteIdent(c.name)} LIKE ? ESCAPE '\\'${among(quoteIdent(c.name), searchIds[i]?.[c.name])}`;
      });
      parts.push(`(${any.join(" OR ")})`);
    }
    return { where: parts.length ? ` WHERE ${parts.join(" AND ")}` : "", params };
  }

  private keys(): Map<string, RawForeignKey[]> {
    this.fks ??= new Map(
      this.names.map((n) => [
        n,
        // A foreign key may omit the target column, which means the target's primary key.
        foreignKeys(this.db, n)
          .filter((k) => this.names.includes(k.table))
          .map((k) => ({ ...k, to: k.to || this.columns(k.table).find((c) => c.pk === 1)?.name || "" })),
      ]),
    );
    return this.fks;
  }

  private hasRowid(table: string): boolean {
    try {
      this.db.exec(`SELECT rowid FROM ${quoteIdent(table)} LIMIT 0`);
      return true;
    } catch {
      return false;
    }
  }

  private exec(sql: string, params: RawValue[] = []): SqlValue[][] {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const out: SqlValue[][] = [];
      while (stmt.step()) out.push(stmt.get());
      return out;
    } finally {
      stmt.free();
    }
  }

  /** Quoted column name after checking that it exists, so no caller-provided text reaches SQL unchecked. */
  private column(table: string, name: string): string {
    if (!this.columns(table).some((c) => c.name === name)) throw new ExplorerError(`Unknown column ${table}.${name}`);
    return quoteIdent(name);
  }

  private assertTable(name: string) {
    if (!this.names.includes(name)) throw new ExplorerError(`Unknown table ${name}`);
  }
}

const like = (text: string) => `%${text.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

/** Row-level comparison of one table between two states of a career, matched on the primary key. */
export function diffTable(before: RawExplorer, after: RawExplorer, table: string, sampleSize = 60): RawTableDiff {
  const cols = after.columns(table);
  const old = new Set(before.columns(table).map((c) => c.name));
  const names = cols.map((c) => c.name).filter((n) => old.has(n));
  const key = cols
    .filter((c) => c.pk > 0 && old.has(c.name))
    .sort((a, b) => a.pk - b.pk)
    .map((c) => c.name);
  const result: RawTableDiff = { key, added: 0, removed: 0, changed: 0, columns: [], sample: [], addedRows: { columns: names, rows: [] } };
  if (!key.length) return { ...result, unkeyed: true };
  const read = (x: RawExplorer) => {
    const rows = x.db.exec(`SELECT ${names.map(quoteIdent).join(", ")} FROM ${quoteIdent(table)}`)[0]?.values ?? [];
    const idx = key.map((k) => names.indexOf(k));
    return new Map(rows.map((r) => [JSON.stringify(idx.map((i) => r[i])), r]));
  };
  const a = read(before);
  const b = read(after);
  const perColumn = new Map<string, number>();
  for (const [k, row] of b) {
    const prev = a.get(k);
    if (!prev) {
      result.added++;
      if (result.addedRows.rows.length < sampleSize) result.addedRows.rows.push(row.map(clip));
      continue;
    }
    let changed = false;
    for (let i = 0; i < names.length; i++) {
      if (same(prev[i], row[i])) continue;
      changed = true;
      perColumn.set(names[i], (perColumn.get(names[i]) ?? 0) + 1);
      if (result.sample.length < sampleSize) result.sample.push({ key: (JSON.parse(k) as RawValue[]).map((v) => clip(v)), column: names[i], before: clip(prev[i]), after: clip(row[i]) });
    }
    if (changed) result.changed++;
  }
  for (const k of a.keys()) if (!b.has(k)) result.removed++;
  result.columns = [...perColumn].map(([name, changed]) => ({ name, changed })).sort((x, y) => y.changed - x.changed);
  return result;
}

function same(a: SqlValue, b: SqlValue): boolean {
  if (a instanceof Uint8Array && b instanceof Uint8Array) return a.length === b.length && a.every((v, i) => v === b[i]);
  return a === b;
}
