"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { buildDevFixture, FIXTURE_SOURCE_SLUG } from "@/ingestion/adapters/dev-fixture";
import { gunzipSync } from "node:zlib";
import { importDataset, importParsedDataset, type ImportOutcome } from "@/ingestion/import-service";
import { deleteSource } from "@/ingestion/sources";
import { webMutationsEnabled } from "@/lib/mutations";
import { deleteWorkspaces } from "@/ingestion/workspaces";
import { ensureWorkspace, forgetWorkspace, getCurrentWorkspace } from "@/lib/workspace";

const DISABLED = "Imports are temporarily disabled on this deployment.";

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
  const ws = await ensureWorkspace();
  const db = await getDb();
  const outcome = await importParsedDataset(db, ws.id, dataset, { filename, fileSha256: sha, fileBytes });
  refresh();
  return { outcome };
}

/** Loads the fictional demo championship into the visitor's own workspace (clearly labelled). */
export async function loadFixtureAction(): Promise<void> {
  if (!webMutationsEnabled()) throw new Error(DISABLED);
  const ws = await ensureWorkspace();
  const db = await getDb();
  await importDataset(db, ws.id, buildDevFixture(), "development-fixture");
  redirect("/dashboard");
}

/** Deletes ONLY the fictional development fixture source of this workspace. */
export async function removeFixtureAction(): Promise<void> {
  const ws = await getCurrentWorkspace();
  if (ws) await deleteSource(await getDb(), ws.id, FIXTURE_SOURCE_SLUG);
  redirect("/data/sources");
}

/** Deletes one career (data source) of this workspace. */
export async function deleteSourceAction(form: FormData): Promise<void> {
  const slug = form.get("slug");
  const ws = await getCurrentWorkspace();
  if (ws && typeof slug === "string") await deleteSource(await getDb(), ws.id, slug);
  refresh();
  redirect("/data/sources");
}

/** Deletes this workspace and everything in it, and forgets it in this browser. */
export async function deleteWorkspaceAction(): Promise<void> {
  const ws = await getCurrentWorkspace();
  if (ws) await deleteWorkspaces(await getDb(), [ws.id]);
  await forgetWorkspace();
  redirect("/dashboard");
}
