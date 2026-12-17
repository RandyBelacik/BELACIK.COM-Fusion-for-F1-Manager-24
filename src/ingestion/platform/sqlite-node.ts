import { readFile } from "node:fs/promises";
import path from "node:path";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { openerFor } from "../sqlite";

let sqlPromise: Promise<SqlJsStatic> | undefined;

/**
 * Loads sql.js on the server. The WASM binary is read from disk so the bundler never processes it;
 * require.resolve is rewritten inside Next.js server bundles, so the path is built from the project
 * root and next.config.ts includes the file in serverless output tracing.
 */
export function loadSqlJs(): Promise<SqlJsStatic> {
  sqlPromise ??= (async () => {
    const wasmPath = process.env.SQLJS_WASM_PATH ?? path.join(process.cwd(), "node_modules", "sql.js", "dist", "sql-wasm.wasm");
    const wasm = await readFile(/* turbopackIgnore: true */ wasmPath);
    return initSqlJs({ wasmBinary: new Uint8Array(wasm).buffer as ArrayBuffer });
  })();
  return sqlPromise;
}

export const openSqliteNode = openerFor(loadSqlJs);
