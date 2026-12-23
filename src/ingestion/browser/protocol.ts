import type { CanonicalDatasetInput } from "../canonical";
import type { ExtractStep } from "../adapters/f1m24/adapter";

/** Messages between the import page and the save-parsing Web Worker. `done` counts finished pieces of the step. */
export type ParseStep = "opening" | "hashing" | ExtractStep;
export type ParseRequest = { file: File; careerName?: string };
export type ParseMessage =
  | { type: "progress"; step: ParseStep; done?: number; total?: number }
  | { type: "done"; dataset: CanonicalDatasetInput; sha256: string }
  | { type: "error"; message: string; details: string[] };
