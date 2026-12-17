import type { CanonicalDatasetInput } from "../canonical";

/** Messages between the import page and the save-parsing Web Worker. */
export type ParseRequest = { file: File; careerName?: string };
export type ParseMessage =
  | { type: "progress"; step: "hashing" | "unpacking" | "reading"; fraction?: number }
  | { type: "done"; dataset: CanonicalDatasetInput; sha256: string }
  | { type: "error"; message: string; details: string[] };
