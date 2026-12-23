/**
 * Reading report of an import: what the file contained against what is known and what is used. Built on the
 * server from the validated dataset, never taken from the client as is.
 */
import type { ImportReport } from "@/db/schema";
import type { CanonicalDataset } from "./canonical";
import type { CareerMatch } from "./career";
import { fnv1a } from "./raw/profile";
import { loadRegistry } from "./registry";
import { tablesRead } from "./registry/lineage";

const MAX_LISTED = 100;

export async function buildReport(ds: CanonicalDataset, career: CareerMatch): Promise<ImportReport | undefined> {
  if (!ds.report && !ds.profile) return undefined;
  const registry = await loadRegistry();
  const read = tablesRead();
  const tables = ds.profile ?? [];
  const unknownColumns = tables.flatMap(([table, , , columns]) => (Object.hasOwn(registry, table) ? columns.filter(([c]) => !Object.hasOwn(registry[table].columns, c)).map(([c]) => `${table}.${c}`) : []));
  return {
    gameVersion: ds.report?.gameVersion ?? null,
    editedByTool: ds.report?.editedByTool ?? null,
    durationMs: ds.report?.durationMs ?? null,
    states: ds.states.map((s) => ({ asOfDate: s.asOfDate, season: s.season, completedRounds: s.completedRounds, primary: s.primary })),
    tables: {
      total: tables.length,
      empty: tables.filter(([, rows]) => rows === 0).length,
      read: tables.filter(([t]) => read.has(t)).length,
      unknown: tables.filter(([t]) => !Object.hasOwn(registry, t)).map(([t]) => t).slice(0, MAX_LISTED),
    },
    columns: { total: tables.reduce((n, t) => n + t[3].length, 0), unknown: unknownColumns.slice(0, MAX_LISTED) },
    missing: ds.report?.missing ?? [],
    checks: ds.report?.checks ?? [],
    match: career.match,
    ...(career.replaced ? { replaced: career.replaced } : {}),
    older: !career.head,
  };
}

/** Equal for two files whose databases have the same tables, columns and types. */
export function schemaHash(ds: CanonicalDataset): string {
  return fnv1a((ds.profile ?? []).map(([t, , , cols]) => `${t}(${cols.map((c) => `${c[0]} ${c[1]}`).join(",")})`).join(";"));
}
