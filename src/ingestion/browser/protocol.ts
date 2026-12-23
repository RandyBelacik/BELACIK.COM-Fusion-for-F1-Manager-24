import type { CanonicalDatasetInput } from "../canonical";
import type { ExtractStep } from "../adapters/f1m24/adapter";

/** Messages between the import page and the save-parsing Web Worker. `done` counts finished pieces of the step. */
export type ParseStep = "opening" | "hashing" | ExtractStep;
export type ParseRequest = { file: File; careerName?: string };
export type ParseMessage =
  | { type: "progress"; step: ParseStep; done?: number; total?: number }
  /** The tables of the newest state with their rows, once; then the name of each one that has been read. */
  | { type: "tables"; tables: [name: string, rows: number][] }
  | { type: "table"; name: string }
  | { type: "done"; dataset: CanonicalDatasetInput; sha256: string }
  | { type: "error"; message: string; details: string[] };
