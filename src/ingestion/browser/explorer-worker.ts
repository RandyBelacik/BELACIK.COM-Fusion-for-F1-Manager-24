/// <reference lib="webworker" />
/**
 * Web Worker behind the Data Explorer: unpacks a save held on this device and answers read-only questions
 * about its raw tables. Nothing here talks to the network except loading the SQLite engine from this site.
 */
import { findSqliteDatabases } from "../adapters/f1m24/unpack";
import { gameDayToIso } from "../adapters/f1m24/mapping";
import { inflateWeb } from "../platform/inflate-web";
import { openSqliteWeb } from "../platform/sqlite-web";
import { diffTable, RawExplorer } from "../raw/explorer";
import { labelsFor } from "../raw/labels";
import { diffProfiles, tableNames } from "../raw/profile";
import type { ExplorerApi, ExplorerMethod, ExplorerRequest, ExplorerResponse, SaveState } from "./explorer-protocol";
import { sha256Hex } from "./local-saves";

let states: RawExplorer[] = [];
const at = (i: number) => {
  const x = states[i];
  if (!x) throw new Error("No save is open.");
  return x;
};

const handlers: { [M in ExplorerMethod]: (a: ExplorerApi[M][0]) => ExplorerApi[M][1] | Promise<ExplorerApi[M][1]> } = {
  async open({ file }) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = await sha256Hex(bytes);
    const found = await findSqliteDatabases(bytes, inflateWeb);
    for (const s of states) s.db.close();
    states = [];
    for (const f of found) states.push(new RawExplorer(await openSqliteWeb(f.bytes)));
    const info = states.map((x): SaveState => {
      const names = tableNames(x.db);
      const day = names.includes("Player_State") ? x.db.exec("SELECT Day FROM Player_State LIMIT 1")[0]?.values[0]?.[0] : null;
      return { index: states.indexOf(x), date: gameDayToIso(day), tables: names.length, rows: x.tables().reduce((n, t) => n + t.rows, 0) };
    });
    return { states: info, sha256 };
  },
  tables: ({ state }) => at(state).tables(),
  rows: ({ state, query }) => at(state).rows(query),
  stats: ({ state, table, column }) => at(state).stats(table, column),
  profile: ({ state, table }) => at(state).profile(table),
  referencedBy: ({ state, table, column, value }) => at(state).referencedBy(table, column, value),
  changedTables: ({ before, after }) => {
    const p = (x: RawExplorer) => tableNames(x.db).map((t) => x.profile(t));
    const d = diffProfiles(p(at(before)), p(at(after)));
    return d.changed;
  },
  diff: ({ before, after, table }) => diffTable(at(before), at(after), table),
  labels: ({ state, table }) => labelsFor(at(state).db, table),
  sql: ({ state, sql }) => {
    const t = performance.now();
    const r = at(state).query(sql);
    return { ...r, ms: Math.round(performance.now() - t) };
  },
};

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async (e: MessageEvent<ExplorerRequest>) => {
  const { id, method, args } = e.data;
  let msg: ExplorerResponse;
  try {
    msg = { id, ok: true, result: await (handlers[method] as (a: unknown) => unknown)(args) };
  } catch (err) {
    msg = { id, ok: false, error: err instanceof Error ? err.message : "The save could not be read." };
  }
  scope.postMessage(msg);
};
