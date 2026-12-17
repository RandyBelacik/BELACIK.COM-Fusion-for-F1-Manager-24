"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { buildDevFixture, FIXTURE_SOURCE_SLUG } from "@/ingestion/adapters/dev-fixture";
import { importDataset, importFile, MAX_IMPORT_BYTES, type ImportOutcome } from "@/ingestion/import-service";
import { deleteSource } from "@/ingestion/sources";
import { webMutationsEnabled } from "@/lib/mutations";

const DISABLED = "Web imports are disabled on this deployment. Use the local import helper (npm run import:save).";

export type UploadState = { outcome?: ImportOutcome; error?: string };

export async function uploadSaveAction(_prev: UploadState, form: FormData): Promise<UploadState> {
  if (!webMutationsEnabled()) return { error: DISABLED };
  const file = form.get("file");
  const career = form.get("career");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a save file to import." };
  if (file.size > MAX_IMPORT_BYTES) return { error: `File is larger than ${Math.round(MAX_IMPORT_BYTES / 1048576)} MB.` };
  const careerName = typeof career === "string" && career.trim() ? career.trim().slice(0, 80) : undefined;
  const db = await getDb();
  const outcome = await importFile(db, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, { careerName });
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
