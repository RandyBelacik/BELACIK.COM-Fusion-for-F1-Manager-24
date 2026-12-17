/**
 * Import pipeline: receive -> validate format -> detect source -> extract -> validate -> detect
 * duplicates -> persist (one transaction) -> record import -> return summary.
 */
import { createHash } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { imports, type ImportSummaryJson } from "@/db/schema";
import { detectAdapter } from "./adapters";
import { SchemaMismatchError, type AdapterOptions } from "./adapters/types";
import { canonicalDataset, findConsistencyErrors, type CanonicalDatasetInput } from "./canonical";
import { persistDataset } from "./persist";
import { UnsupportedFileError } from "./adapters/f1m24/unpack";

export const MAX_IMPORT_BYTES = Number(process.env.MAX_IMPORT_BYTES ?? 200 * 1024 * 1024);

export type ImportOutcome =
  | { status: "succeeded"; importId: number; summary: ImportSummaryJson; totals: Totals }
  | { status: "duplicate"; importId: number; duplicateOf: number }
  | { status: "failed"; importId: number | null; error: string; details: string[] };

type Totals = { extracted: number; inserted: number; updated: number; skipped: number };

export class ImportValidationError extends Error {
  constructor(message: string, readonly details: string[]) {
    super(message);
  }
}

/** Validates an adapter's output; throws with every problem listed. */
export function validateDataset(input: CanonicalDatasetInput) {
  const parsed = canonicalDataset.safeParse(input);
  if (!parsed.success) {
    throw new ImportValidationError(
      "Extracted data failed validation.",
      parsed.error.issues.slice(0, 50).map((i) => `${i.path.join(".")}: ${i.message}`),
    );
  }
  const errors = findConsistencyErrors(parsed.data);
  if (errors.length) throw new ImportValidationError("Extracted data is inconsistent.", errors.slice(0, 50));
  return parsed.data;
}

const safeName = z.string().trim().min(1).max(255);

export async function importFile(
  db: Db,
  file: { name: string; bytes: Uint8Array },
  options: AdapterOptions = {},
): Promise<ImportOutcome> {
  const filename = safeName.catch("upload").parse(file.name.replace(/[\\/]/g, "_"));
  if (file.bytes.byteLength === 0) return { status: "failed", importId: null, error: "The file is empty.", details: [] };
  if (file.bytes.byteLength > MAX_IMPORT_BYTES) {
    return { status: "failed", importId: null, error: `File exceeds the ${Math.round(MAX_IMPORT_BYTES / 1048576)} MB limit.`, details: [] };
  }
  const adapter = detectAdapter(file.bytes.subarray(0, 64), filename);
  if (!adapter) {
    return { status: "failed", importId: null, error: "Unrecognised file format. Expected an F1 Manager 24 save (.sav) or its SQLite database.", details: [] };
  }
  const sha = createHash("sha256").update(file.bytes).digest("hex");
  return runImport(db, { adapter: adapter.id, filename, sha, bytes: file.bytes.byteLength }, () => adapter.extract(file.bytes, filename, options));
}

/**
 * Imports a dataset that the user's browser extracted from a save (see src/ingestion/browser).
 * The payload is untrusted: it goes through the same validation as server-side extraction, and the
 * source kind is fixed to a game save so a client cannot create or overwrite the fixture.
 */
export async function importParsedDataset(
  db: Db,
  dataset: unknown,
  meta: { filename: string; fileSha256: string; fileBytes: number },
): Promise<ImportOutcome> {
  const filename = safeName.catch("upload").parse(meta.filename.replace(/[\\/]/g, "_"));
  if (!/^[0-9a-f]{64}$/.test(meta.fileSha256) || !Number.isSafeInteger(meta.fileBytes) || meta.fileBytes <= 0) {
    return { status: "failed", importId: null, error: "Invalid upload metadata.", details: [] };
  }
  const parsed = canonicalDataset.safeParse(dataset);
  if (!parsed.success || parsed.data.source.game !== "f1m24") {
    return { status: "failed", importId: null, error: "The extracted data is not a valid F1 Manager 24 dataset.", details: [] };
  }
  const input: CanonicalDatasetInput = { ...parsed.data, source: { ...parsed.data.source, kind: "game_save", game: "f1m24" } };
  return runImport(db, { adapter: "f1m24", filename, sha: meta.fileSha256, bytes: meta.fileBytes }, async () => input);
}

/** Imports an already-built canonical dataset (used by the development fixture). */
export async function importDataset(db: Db, dataset: CanonicalDatasetInput, label: string): Promise<ImportOutcome> {
  const json = JSON.stringify(dataset);
  const sha = createHash("sha256").update(json).digest("hex");
  return runImport(db, { adapter: dataset.source.game, filename: label, sha, bytes: Buffer.byteLength(json) }, async () => dataset);
}

async function runImport(
  db: Db,
  meta: { adapter: string; filename: string; sha: string; bytes: number },
  extract: () => Promise<CanonicalDatasetInput>,
): Promise<ImportOutcome> {
  const [prior] = await db
    .select({ id: imports.id })
    .from(imports)
    // A prior import only counts while its source still exists (a deleted source nulls sourceId).
    .where(and(eq(imports.fileSha256, meta.sha), eq(imports.status, "succeeded"), isNotNull(imports.sourceId)))
    .limit(1);
  if (prior) {
    const [dup] = await db
      .insert(imports)
      .values({ adapter: meta.adapter, filename: meta.filename, fileSha256: meta.sha, fileBytes: meta.bytes, status: "duplicate", finishedAt: new Date(), error: `Identical to import #${prior.id}; nothing changed.` })
      .returning({ id: imports.id });
    return { status: "duplicate", importId: dup.id, duplicateOf: prior.id };
  }

  const [rec] = await db
    .insert(imports)
    .values({ adapter: meta.adapter, filename: meta.filename, fileSha256: meta.sha, fileBytes: meta.bytes, status: "running" })
    .returning({ id: imports.id });

  try {
    const dataset = validateDataset(await extract());
    const result = await persistDataset(db, dataset, rec.id);
    await db
      .update(imports)
      .set({
        status: "succeeded",
        sourceId: result.sourceId,
        finishedAt: new Date(),
        recordsExtracted: result.totals.extracted,
        recordsInserted: result.totals.inserted,
        recordsUpdated: result.totals.updated,
        recordsSkipped: result.totals.skipped,
        summary: result.summary,
      })
      .where(eq(imports.id, rec.id));
    return { status: "succeeded", importId: rec.id, summary: result.summary, totals: result.totals };
  } catch (err) {
    const known = err instanceof ImportValidationError || err instanceof SchemaMismatchError || err instanceof UnsupportedFileError;
    const error = known ? (err as Error).message : "Import failed due to an internal error.";
    const details = err instanceof ImportValidationError || err instanceof SchemaMismatchError ? err.details : [];
    if (!known) console.error("[import] unexpected error", err);
    await db
      .update(imports)
      .set({ status: "failed", finishedAt: new Date(), error: [error, ...details].join("\n").slice(0, 8000) })
      .where(eq(imports.id, rec.id));
    return { status: "failed", importId: rec.id, error, details };
  }
}
