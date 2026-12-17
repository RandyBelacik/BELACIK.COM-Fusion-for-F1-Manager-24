import initSqlJs, { type SqlJsStatic } from "sql.js";
import { openerFor } from "../sqlite";

/** Path of the WASM binary copied into public/ by scripts/copy-sqljs-wasm.mjs. */
export const SQLJS_WASM_URL = "/sqljs/sql-wasm-browser.wasm";

let sqlPromise: Promise<SqlJsStatic> | undefined;

export function loadSqlJsWeb(): Promise<SqlJsStatic> {
  sqlPromise ??= initSqlJs({ locateFile: () => SQLJS_WASM_URL });
  return sqlPromise;
}

export const openSqliteWeb = openerFor(loadSqlJsWeb);
