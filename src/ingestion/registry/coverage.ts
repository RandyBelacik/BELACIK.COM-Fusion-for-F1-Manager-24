/**
 * How far each field of the save has come: found, understood, read, checked, stored, used, shown, documented. The
 * stages are counted apart and never merged into one figure. Tables without rows in the save are counted on their
 * own: the game has not filled them, so they are neither progress nor a gap.
 */
import { lineageOf, NOT_IMPORTED, tablesRead } from "./lineage";
import type { Domain, Registry, RegistryColumn, RegistryTable, TableScope } from "./types";

export const STAGES = [
  { id: "discovered", label: "Discovered", hint: "Found in the save and listed in the field registry" },
  { id: "interpreted", label: "Interpreted", hint: "The meaning is confirmed or probable" },
  { id: "extracted", label: "Extracted", hint: "Read when a save is imported" },
  { id: "validated", label: "Validated", hint: "An automatic check covers it" },
  { id: "stored", label: "Stored", hint: "Kept in the database" },
  { id: "analysed", label: "Analysed", hint: "Goes into a calculated figure" },
  { id: "presented", label: "Presented", hint: "Shown on a page, as it is or in a figure" },
  { id: "documented", label: "Documented", hint: "Its meaning is written down in the data reference" },
] as const;
export type Stage = (typeof STAGES)[number]["id"];
export type StageCounts = Record<Stage, number>;

/** [table, rows, hash, [[column, type, …], …]] as an import stores it. */
export type StoredProfile = [string, number, string, [string, ...unknown[]][]][];

export type TableCoverage = {
  table: string;
  domain: Domain | "other";
  scope: TableScope | null;
  summary: string;
  /** Rows in the save; null when no save is at hand and the registry alone is counted. */
  rows: number | null;
  fields: number;
  stages: StageCounts;
  /** Confirmed fields that are not read. */
  unused: number;
  reason: string | null;
};
export type DomainCoverage = { domain: Domain | "other"; tables: number; empty: number; fields: number; stages: StageCounts };

const zero = (): StageCounts => ({ discovered: 0, interpreted: 0, extracted: 0, validated: 0, stored: 0, analysed: 0, presented: 0, documented: 0 });

function stagesOf(table: string, column: string, known: RegistryColumn | undefined): Record<Stage, boolean> {
  const l = lineageOf(table, column);
  return {
    discovered: !!known,
    interpreted: known?.status === "confirmed" || known?.status === "probable",
    extracted: !!l,
    validated: !!l?.check,
    stored: !!l?.stored.length,
    analysed: !!l?.metrics.length,
    presented: !!l?.pages.length,
    documented: !!known?.meaning,
  };
}

function tableCoverage(table: string, rows: number | null, columns: string[], entry: RegistryTable | undefined): TableCoverage {
  const stages = zero();
  let unused = 0;
  for (const c of columns) {
    const s = stagesOf(table, c, entry?.columns[c]);
    for (const { id } of STAGES) if (s[id]) stages[id]++;
    if (entry?.columns[c]?.status === "confirmed" && !s.extracted) unused++;
  }
  return { table, domain: entry?.domain ?? "other", scope: entry?.scope ?? null, summary: entry?.summary ?? "Not described yet", rows, fields: columns.length, stages, unused, reason: NOT_IMPORTED[table] ?? null };
}

/** Coverage of one save, or of everything ever seen when `profile` is null. */
export function coverage(registry: Registry, profile: StoredProfile | null): { tables: TableCoverage[]; empty: TableCoverage[]; domains: DomainCoverage[] } {
  const all = profile
    ? profile.map(([t, rows, , cols]) => tableCoverage(t, rows, cols.map((c) => c[0]), registry[t]))
    : Object.entries(registry).map(([t, e]) => tableCoverage(t, null, Object.keys(e.columns), e));
  const tables = all.filter((t) => t.rows !== 0);
  const empty = all.filter((t) => t.rows === 0);
  const domains = new Map<Domain | "other", DomainCoverage>();
  const of = (d: Domain | "other") => domains.get(d) ?? domains.set(d, { domain: d, tables: 0, empty: 0, fields: 0, stages: zero() }).get(d)!;
  for (const t of tables) {
    const d = of(t.domain);
    d.tables++;
    d.fields += t.fields;
    for (const { id } of STAGES) d.stages[id] += t.stages[id];
  }
  for (const t of empty) of(t.domain).empty++;
  return { tables, empty, domains: [...domains.values()] };
}

/** Domains that hold nothing about the championship: lists, running sessions, mail, tools. */
const SIDE: ReadonlySet<string> = new Set(["reference", "session", "media", "mod", "system", "player", "other"]);
const ORDER: TableScope[] = ["history", "season", "snapshot"];

/**
 * What to read next. A table qualifies when the save fills it, its fields are confirmed, nothing of it is read and it
 * was not left out on purpose. History comes first, because it covers whole seasons, then the current season, which
 * the game deletes at the turn of the year, then the current state.
 */
export function nextUp(tables: TableCoverage[]): TableCoverage[] {
  const read = tablesRead();
  const rank = (t: TableCoverage) => ORDER.indexOf(t.scope!);
  return tables
    .filter((t) => !read.has(t.table) && !t.reason && !SIDE.has(t.domain) && t.unused > 0 && ORDER.includes(t.scope!))
    .sort((a, b) => rank(a) - rank(b) || b.unused - a.unused || a.table.localeCompare(b.table));
}
