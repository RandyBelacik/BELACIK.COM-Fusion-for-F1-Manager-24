/** Opens SQLite bytes with sql.js (WebAssembly): no native build, runs in Node and serverless alike. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";

let sqlPromise: Promise<SqlJsStatic> | undefined;

export function loadSqlJs(): Promise<SqlJsStatic> {
  sqlPromise ??= (async () => {
    // Load the WASM binary ourselves so the bundler never processes the .wasm file. require.resolve
    // is rewritten to a module id inside Next.js server bundles, so the path is built from the
    // project root; next.config.ts includes the file in serverless output tracing.
    const wasmPath = process.env.SQLJS_WASM_PATH ?? path.join(process.cwd(), "node_modules", "sql.js", "dist", "sql-wasm.wasm");
    const wasm = await readFile(/* turbopackIgnore: true */ wasmPath);
    return initSqlJs({ wasmBinary: new Uint8Array(wasm).buffer as ArrayBuffer });
  })();
  return sqlPromise;
}

export async function openSqlite(bytes: Uint8Array): Promise<Database> {
  const SQL = await loadSqlJs();
  return new SQL.Database(bytes);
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
