import { searchWords, type RawFilter, type RawValue } from "@/ingestion/raw/explorer";

type Labels = Record<string, Record<string, string>>;

/** Lower case without accents, so "Perez" finds "Pérez". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const toRaw = (id: string): RawValue => (/^-?\d+$/.test(id) ? Number(id) : id);

/** Ids of a column whose name fits a text: the grid shows names beside ids, so both can be searched. */
export function idsNamed(labels: Labels, column: string, text: string, exact = false): RawValue[] {
  const q = plain(text.trim());
  if (!q || /^-?\d+$/.test(q)) return [];
  const names = Object.entries(labels[column] ?? {});
  const fits = names.filter(([, name]) => plain(name).includes(q));
  const same = names.filter(([, name]) => plain(name) === q);
  return (exact && same.length ? same : fits).map(([id]) => toRaw(id));
}

export const searchIds = (labels: Labels, search: string): Record<string, RawValue[]>[] =>
  searchWords(search).map((word) => Object.fromEntries(Object.keys(labels).flatMap((c) => ((ids) => (ids.length ? [[c, ids]] : []))(idsNamed(labels, c, word)))));

/** Adds the ids behind a typed name to the filters that compare with text. */
export const withNames = (labels: Labels, filters: RawFilter[]): RawFilter[] =>
  filters.map((f) => (typeof f.value === "string" && ["eq", "ne", "contains"].includes(f.op) ? { ...f, ids: idsNamed(labels, f.column, f.value, f.op !== "contains") } : f));
