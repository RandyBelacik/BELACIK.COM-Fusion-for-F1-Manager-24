import type { Registry, RegistryColumn, RegistryTable } from "./types";

let loading: Promise<Registry> | undefined;

/** The registry is a large file, so pages load it on demand instead of bundling it everywhere. */
export function loadRegistry(): Promise<Registry> {
  loading ??= import("./f1m24.json").then((m) => m.default as unknown as Registry);
  return loading;
}

const UNSEEN: RegistryColumn = { type: null, meaning: null, unit: null, status: "not_investigated", ref: null, enum: null };

/** Entry for a column, with a "not yet investigated" default for fields that no known save contained. */
export function columnEntry(table: RegistryTable | undefined, column: string): RegistryColumn {
  return table?.columns[column] ?? UNSEEN;
}
