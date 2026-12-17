"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { buildDevFixture, FIXTURE_SOURCE_SLUG } from "@/ingestion/adapters/dev-fixture";
import { gunzipSync } from "node:zlib";
import { importDataset, importParsedDataset, type ImportOutcome } from "@/ingestion/import-service";
import { deleteSource } from "@/ingestion/sources";
import { webMutationsEnabled } from "@/lib/mutations";

const DISABLED = "Web imports are disabled on this deployment. Use the local import helper (npm run import:save).";

export type UploadState = { outcome?: ImportOutcome; error?: string };

/** Compressed payload cap: well under Vercel's 4.5 MB function request limit. */
const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
/** Decompressed cap (decompression-bomb guard). A multi-season career is a few MB of JSON. */
const MAX_JSON_BYTES = 64 * 1024 * 1024;

/**
 * Receives a dataset that the browser extracted from a save (gzip JSON), never the save itself.
 * The save stays on the user's device; the payload is validated like any server-side import.
 */
export async function importParsedAction(_prev: UploadState, form: FormData): Promise<UploadState> {
  if (!webMutationsEnabled()) return { error: DISABLED };
  const payload = form.get("dataset");
  const sha = form.get("sha256");
  const filename = form.get("filename");
  const fileBytes = Number(form.get("fileBytes"));
  if (!(payload instanceof Blob) || payload.size === 0 || typeof sha !== "string" || typeof filename !== "string") {
    return { error: "Choose a save file to import." };
  }
  if (payload.size > MAX_PAYLOAD_BYTES) return { error: "The extracted data is too large to upload." };
  let dataset: unknown;
  try {
    dataset = JSON.parse(gunzipSync(new Uint8Array(await payload.arrayBuffer()), { maxOutputLength: MAX_JSON_BYTES }).toString("utf8"));
  } catch {
    return { error: "The extracted data could not be read." };
  }
  const db = await getDb();
  const outcome = await importParsedDataset(db, dataset, { filename, fileSha256: sha, fileBytes });
  refresh();
  return { outcome };
}

export async function loadFixtureAction(): Promise<void> {
  if (!webMutationsEnabled()) throw new Error(DISABLED);
  const db = await getDb();
  await importDataset(db, buildDevFixture(), "development-fixture");
  redirect("/dashboard");
}

/** Deletes ONLY the fictional development fixture source (cascades to its rows). */
export async function removeFixtureAction(): Promise<void> {
  if (!webMutationsEnabled()) throw new Error(DISABLED);
  const db = await getDb();
  await deleteSource(db, FIXTURE_SOURCE_SLUG);
  redirect("/data/sources");
}
