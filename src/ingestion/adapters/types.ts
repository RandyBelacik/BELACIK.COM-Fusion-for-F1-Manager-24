import type { CanonicalDatasetInput } from "../canonical";

export type AdapterOptions = {
  /** Human name for the career/dataset, used to derive the source slug. */
  careerName?: string;
};

/** Converts one kind of source file into the canonical dataset. */
export interface DataSourceAdapter {
  readonly id: string;
  readonly label: string;
  /** Raised when the adapter reads something new; see the duplicate rule in import-service.ts. */
  readonly version: number;
  /** Cheap check on the first bytes; must not parse the whole file. */
  detect(head: Uint8Array, filename: string): boolean;
  extract(bytes: Uint8Array, filename: string, options: AdapterOptions): Promise<CanonicalDatasetInput>;
}

export class SchemaMismatchError extends Error {
  readonly code = "SCHEMA_MISMATCH";
  constructor(message: string, readonly details: string[]) {
    super(message);
  }
}

export function slugify(input: string): string {
  const s = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return s || "career";
}
