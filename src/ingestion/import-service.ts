/**
 * Import pipeline: receive -> validate format -> detect source -> extract -> validate -> detect
 * duplicates -> persist -> record import -> return summary. Everything from the duplicate check on happens in
 * one transaction under a lock per workspace, so two uploads at once cannot double a career or a limit.
 */
import { createHash } from "node:crypto";
import { and, countDistinct, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { imports, type ImportSummaryJson } from "@/db/schema";
import { detectAdapter } from "./adapters";
import { F1M24_ADAPTER_VERSION } from "./adapters/f1m24/adapter";
import { SchemaMismatchError, type AdapterOptions } from "./adapters/types";
import { canonicalDataset, findConsistencyErrors, type CanonicalDatasetInput } from "./canonical";
import { ImportLimitError, importsToday, lockWorkspace, writeProfile, type ImportChoice } from "./career";
import { persistDataset } from "./persist";
import { buildReport, schemaHash } from "./report";
import { UnsupportedFileError } from "./adapters/f1m24/unpack";

export const MAX_IMPORT_BYTES = Number(process.env.MAX_IMPORT_BYTES ?? 200 * 1024 * 1024);
/** Abuse limits for public use; the CLI is not subject to them. */
export const LIMITS = {
  sourcesPerWorkspace: Number(process.env.MAX_SOURCES_PER_WORKSPACE ?? 10),
  importsPerWorkspacePerDay: Number(process.env.MAX_IMPORTS_PER_DAY ?? 30),
};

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

/** Records of one dataset that are stored as rows. A career of three seasons has about 18,000. */
const MAX_RECORDS = 250_000;

function countRecords(value: unknown): number {
  if (!value || typeof value !== "object") return 0;
  let n = 0;
  for (const v of Object.values(value)) n += countRecords(v) + (Array.isArray(value) && typeof v === "object" ? 1 : 0);
  return n;
}

/** Validates an adapter's output; throws with the problems listed. */
export function validateDataset(input: CanonicalDatasetInput) {
  const parsed = canonicalDataset.safeParse(input);
  if (!parsed.success) {
    throw new ImportValidationError(
      "Extracted data failed validation.",
      parsed.error.issues.slice(0, 50).map((i) => `${i.path.join(".")}: ${i.message}`),
    );
  }
  const records = countRecords({ ...parsed.data, profile: null });
  if (records > MAX_RECORDS) throw new ImportValidationError(`The data holds too many records (${records}, at most ${MAX_RECORDS}).`, []);
  const errors = findConsistencyErrors(parsed.data);
  if (errors.length) throw new ImportValidationError("Extracted data is inconsistent.", errors.slice(0, 50));
  return parsed.data;
}

const safeName = z.string().trim().min(1).max(255);
const cleanName = (name: string) => safeName.catch("upload").parse(name.replace(/[\\/\u0000-\u001f\u007f]/g, "_"));

/** What a log may hold of a database error: its text contains the query's values, such as names. */
function errorFacts(err: unknown) {
  const e = err instanceof Error ? err : new Error("unknown");
  const c = (e.cause ?? {}) as Record<string, unknown>;
  const known = { code: c.code, table: c.table_name ?? c.table, constraint: c.constraint_name ?? c.constraint, column: c.column_name ?? c.column };
  return { type: e.name, ...known, at: e.stack?.split("\n").filter((l) => /^\s+at /.test(l)).slice(0, 6).map((l) => l.trim()) };
}

export async function importFile(
  db: Db,
  workspaceId: number,
  file: { name: string; bytes: Uint8Array },
  options: AdapterOptions = {},
  choice?: ImportChoice,
): Promise<ImportOutcome> {
  const filename = cleanName(file.name);
  if (file.bytes.byteLength === 0) return { status: "failed", importId: null, error: "The file is empty.", details: [] };
  if (file.bytes.byteLength > MAX_IMPORT_BYTES) {
    return { status: "failed", importId: null, error: `File exceeds the ${Math.round(MAX_IMPORT_BYTES / 1048576)} MB limit.`, details: [] };
  }
  const adapter = detectAdapter(file.bytes.subarray(0, 64), filename);
  if (!adapter) {
    return { status: "failed", importId: null, error: "Unrecognised file format. Expected an F1 Manager 24 save (.sav) or its SQLite database.", details: [] };
  }
  const sha = createHash("sha256").update(file.bytes).digest("hex");
  return runImport(db, { workspaceId, adapter: adapter.id, version: adapter.version, filename, sha, bytes: file.bytes.byteLength, choice }, () => adapter.extract(file.bytes, filename, options));
}

/**
 * Imports a dataset that the user's browser extracted from a save (see src/ingestion/browser).
 * The payload is untrusted: it goes through the same validation as server-side extraction, and the
 * source kind is fixed to a game save so a client cannot create or overwrite the fixture.
 */
export async function importParsedDataset(
  db: Db,
  workspaceId: number,
  dataset: unknown,
  meta: { filename: string; fileSha256: string; fileBytes: number },
  choice?: ImportChoice,
): Promise<ImportOutcome> {
  const filename = cleanName(meta.filename);
  if (!/^[0-9a-f]{64}$/.test(meta.fileSha256) || !Number.isSafeInteger(meta.fileBytes) || meta.fileBytes <= 0 || meta.fileBytes > MAX_IMPORT_BYTES) {
    return { status: "failed", importId: null, error: "Invalid upload metadata.", details: [] };
  }
  if ((await importsToday(db, workspaceId)) >= LIMITS.importsPerWorkspacePerDay) {
    return { status: "failed", importId: null, error: `Import limit reached (${LIMITS.importsPerWorkspacePerDay} per day). Try again tomorrow.`, details: [] };
  }
  // Read inside the recorded import, so that rejected uploads count towards the daily limit too.
  return runImport(db, { workspaceId, adapter: "f1m24", version: F1M24_ADAPTER_VERSION, filename, sha: meta.fileSha256, bytes: meta.fileBytes, limited: true, choice }, async () => {
    const input = dataset as CanonicalDatasetInput | null;
    if (input?.source?.game !== "f1m24") throw new ImportValidationError("The extracted data is not a valid F1 Manager 24 dataset.", []);
    return { ...input, source: { ...input.source, kind: "game_save" } };
  });
}

/** Imports an already-built canonical dataset (used by the development fixture). */
export async function importDataset(db: Db, workspaceId: number, dataset: CanonicalDatasetInput, label: string): Promise<ImportOutcome> {
  const json = JSON.stringify(dataset);
  const sha = createHash("sha256").update(json).digest("hex");
  return runImport(db, { workspaceId, adapter: dataset.source.game, version: 1, filename: label, sha, bytes: Buffer.byteLength(json) }, async () => dataset);
}

type Meta = { workspaceId: number; adapter: string; version: number; filename: string; sha: string; bytes: number; /** Public upload: the career limit applies. */ limited?: boolean; /** Without one, a file is added to the career it belongs to. */ choice?: ImportChoice };

/** An earlier import of the same bytes, read by the same or a newer version of the adapter, that makes this one needless. */
async function findPrior(db: Db, meta: Meta): Promise<number | undefined> {
  const priors = await db
    .select({ id: imports.id, sourceId: imports.sourceId })
    .from(imports)
    // A prior import only counts while its source still exists (a deleted or replaced source nulls sourceId).
    .where(and(eq(imports.workspaceId, meta.workspaceId), eq(imports.fileSha256, meta.sha), eq(imports.status, "succeeded"), isNotNull(imports.sourceId), gte(imports.adapterVersion, meta.version)));
  if (!priors.length || !meta.choice || meta.choice.mode === "merge") return priors[0]?.id;
  // To replace or to keep apart asks for a career made of this file alone. A career that other files were added to is not that.
  for (const p of priors) {
    const [{ files }] = await db.select({ files: countDistinct(imports.fileSha256) }).from(imports).where(and(eq(imports.sourceId, p.sourceId!), eq(imports.status, "succeeded")));
    if (files === 1) return p.id;
  }
  return undefined;
}
const duplicateNote = (id: number) => ({ status: "duplicate" as const, finishedAt: new Date(), error: `Identical to import #${id}; nothing changed.` });

async function runImport(db: Db, meta: Meta, extract: () => Promise<CanonicalDatasetInput>): Promise<ImportOutcome> {
  const row = { workspaceId: meta.workspaceId, adapter: meta.adapter, adapterVersion: meta.version, filename: meta.filename, fileSha256: meta.sha, fileBytes: meta.bytes };
  const prior = await findPrior(db, meta);
  if (prior) {
    const [dup] = await db.insert(imports).values({ ...row, ...duplicateNote(prior) }).returning({ id: imports.id });
    return { status: "duplicate", importId: dup.id, duplicateOf: prior };
  }
  // A process that was stopped mid-import leaves its record behind; its data was rolled back.
  await db
    .update(imports)
    .set({ status: "failed", finishedAt: new Date(), error: "The import was interrupted. Nothing was saved." })
    .where(and(eq(imports.workspaceId, meta.workspaceId), eq(imports.status, "running"), lt(imports.startedAt, sql`now() - interval '15 minutes'`)));

  const [rec] = await db.insert(imports).values({ ...row, status: "running" }).returning({ id: imports.id });

  try {
    const dataset = validateDataset(await extract());
    return await db.transaction(async (tx0): Promise<ImportOutcome> => {
      const tx = tx0 as unknown as Db;
      await lockWorkspace(tx, meta.workspaceId);
      const same = await findPrior(tx, meta);
      if (same) {
        await tx.update(imports).set(duplicateNote(same)).where(eq(imports.id, rec.id));
        return { status: "duplicate", importId: rec.id, duplicateOf: same };
      }
      const { career, entities, totals } = await persistDataset(tx, dataset, rec.id, meta.workspaceId, meta.limited ? LIMITS.sourcesPerWorkspace : null, meta.choice);
      const report = await buildReport(dataset, career);
      const summary: ImportSummaryJson = { entities, warnings: dataset.warnings, ...(report ? { report } : {}) };
      await tx
        .update(imports)
        .set({
          status: "succeeded",
          sourceId: career.sourceId,
          finishedAt: new Date(),
          recordsExtracted: totals.extracted,
          recordsInserted: totals.inserted,
          recordsUpdated: totals.updated,
          recordsSkipped: totals.skipped,
          summary,
        })
        .where(eq(imports.id, rec.id));
      await writeProfile(tx, dataset, career.sourceId, rec.id, schemaHash(dataset));
      return { status: "succeeded", importId: rec.id, summary, totals };
    });
  } catch (err) {
    const known = err instanceof ImportValidationError || err instanceof SchemaMismatchError || err instanceof UnsupportedFileError || err instanceof ImportLimitError;
    const error = known ? (err as Error).message : "Import failed due to an internal error.";
    const details = err instanceof ImportValidationError || err instanceof SchemaMismatchError ? err.details : [];
    if (!known) console.error("[import] unexpected error", errorFacts(err));
    await db
      .update(imports)
      .set({ status: "failed", finishedAt: new Date(), error: [error, ...details].join("\n").replaceAll("\0", "").slice(0, 8000) })
      .where(eq(imports.id, rec.id));
    return { status: "failed", importId: rec.id, error, details };
  }
}
