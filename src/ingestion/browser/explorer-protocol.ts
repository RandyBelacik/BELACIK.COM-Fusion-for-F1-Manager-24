import type { ColumnInfo, RawForeignKey, RawTableProfile } from "../raw/profile";
import type { RawColumnStats, RawRelation, RawRows, RawRowsQuery, RawTableDiff, RawValue } from "../raw/explorer";

/** One dated career state inside a save file. */
export type SaveState = { index: number; date: string | null; tables: number; rows: number };
export type RawTable = { name: string; rows: number; columns: ColumnInfo[]; foreignKeys: RawForeignKey[] };

/** Calls the explorer worker understands: method name -> [arguments, result]. */
export type ExplorerApi = {
  open: [{ file: Blob }, { states: SaveState[]; sha256: string }];
  tables: [{ state: number }, RawTable[]];
  rows: [{ state: number; query: RawRowsQuery }, RawRows];
  stats: [{ state: number; table: string; column: string }, RawColumnStats];
  profile: [{ state: number; table: string }, RawTableProfile];
  referencedBy: [{ state: number; table: string; column: string; value: RawValue }, RawRelation[]];
  changedTables: [{ before: number; after: number }, { name: string; rowsBefore: number; rowsAfter: number }[]];
  diff: [{ before: number; after: number; table: string }, RawTableDiff];
  /** Readable names for the ids of a table, or null when it has none. */
  labels: [{ state: number; table: string }, Record<string, string> | null];
  sql: [{ state: number; sql: string }, { columns: string[]; rows: RawValue[][]; truncated: boolean; ms: number }];
};
export type ExplorerMethod = keyof ExplorerApi;
export type ExplorerRequest = { [M in ExplorerMethod]: { id: number; method: M; args: ExplorerApi[M][0] } }[ExplorerMethod];
export type ExplorerResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
