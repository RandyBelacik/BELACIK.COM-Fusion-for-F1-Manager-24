import { readFileSync } from "node:fs";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { F1M24_COLUMNS, F1M24_TABLES } from "@/ingestion/adapters/f1m24/mapping";
import { dictionaryMarkdown } from "@/ingestion/registry/dictionary";
import { loadRegistry } from "@/ingestion/registry";
import { LINEAGE, LINEAGE_PAGES, NOT_IMPORTED, lineageOf, tablesRead } from "@/ingestion/registry/lineage";

const registry = await loadRegistry();
const stored = new Set(
  Object.values(schema).flatMap((t) => {
    if (!(t instanceof PgTable)) return [];
    const c = getTableConfig(t);
    return c.columns.map((x) => `${c.name}.${x.name}`);
  }),
);

describe("field registry and lineage", () => {
  it("lists only raw fields that exist in a real save", () => {
    const unknown = LINEAGE.filter((l) => {
      const [table, column] = l.raw.split(".");
      return !registry[table]?.columns[column];
    }).map((l) => l.raw);
    expect(unknown).toEqual([]);
  });
  it("names only stored columns that exist in the database", () => {
    expect(LINEAGE.flatMap((l) => l.stored).filter((c) => !stored.has(c))).toEqual([]);
  });
  it("lists each raw field once", () => {
    expect(new Set(LINEAGE.map((l) => l.raw)).size).toBe(LINEAGE.length);
  });
  it("covers every column of the adapter's mapping", () => {
    const missing = Object.entries(F1M24_COLUMNS).flatMap(([key, cols]) => {
      const table = F1M24_TABLES[key as keyof typeof F1M24_TABLES].table;
      return Object.values(cols as Record<string, readonly string[]>).flatMap((names) => names.filter((n) => registry[table]?.columns[n] && !lineageOf(table, n)).map((n) => `${table}.${n}`));
    });
    expect(missing).toEqual([]);
  });
  it("covers every table and column the extended extraction asks for", () => {
    const code = ["adapter", "extras", "before"].map((f) => readFileSync(`src/ingestion/adapters/f1m24/${f}.ts`, "utf8")).join("\n");
    const asked = [...code.matchAll(/(?:need|has)\((?:tables, )?"([A-Za-z_]+)", \[([^\]]*)\]/g)].flatMap(([, table, cols]) => [...cols.matchAll(/"(\w+)"/g)].map(([, c]) => `${table}.${c}`));
    expect(asked.length).toBeGreaterThan(60);
    expect([...new Set(asked)].filter((f) => !lineageOf(...(f.split(".") as [string, string])))).toEqual([]);
  });
  it("uses known pages and gives a reason only for tables that exist", () => {
    expect(LINEAGE.flatMap((l) => l.pages).filter((p) => !(p in LINEAGE_PAGES))).toEqual([]);
    expect(Object.keys(NOT_IMPORTED).filter((t) => !registry[t])).toEqual([]);
    expect(Object.keys(NOT_IMPORTED).filter((t) => t !== "Player" && tablesRead().has(t))).toEqual([]);
  });
  it("is what docs/DATA_DICTIONARY.md says (npm run docs:dictionary)", () => {
    expect(readFileSync("docs/DATA_DICTIONARY.md", "utf8") === dictionaryMarkdown(registry)).toBe(true);
  });
});
