/** SQLite helpers on top of sql.js (WebAssembly). Loading the engine is platform-specific: see platform/. */
import type { Database, SqlJsStatic } from "sql.js";

export type SqliteOpener = (bytes: Uint8Array) => Promise<Database>;

export function openerFor(load: () => Promise<SqlJsStatic>): SqliteOpener {
  return async (bytes) => new (await load()).Database(bytes);
}

export type TableInfo = { name: string; columns: string[]; rowCount: number };

export function listTables(db: Database): TableInfo[] {
  const names = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")[0]?.values ?? [];
  return names.map(([n]) => {
    const name = String(n);
    const quoted = `"${name.replaceAll('"', '""')}"`;
    const columns = (db.exec(`PRAGMA table_info(${quoted})`)[0]?.values ?? []).map((r) => String(r[1]));
    const rowCount = Number(db.exec(`SELECT COUNT(*) FROM ${quoted}`)[0]?.values[0][0] ?? 0);
    return { name, columns, rowCount };
  });
}

export function queryAll(db: Database, sql: string, params: (string | number | null)[] = []): Record<string, unknown>[] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: Record<string, unknown>[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}
