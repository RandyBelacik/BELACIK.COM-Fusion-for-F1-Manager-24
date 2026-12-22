"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { buildDevFixture, FIXTURE_SOURCE_SLUG } from "@/ingestion/adapters/dev-fixture";
import { importDataset, importParsedDataset, type ImportOutcome } from "@/ingestion/import-service";
import { decodePayload, PayloadError } from "@/ingestion/payload";
import { deleteSource } from "@/ingestion/sources";
import { webMutationsEnabled } from "@/lib/mutations";
import { deleteWorkspaces } from "@/ingestion/workspaces";
import { ensureWorkspace, forgetWorkspace, getCurrentWorkspace, openWorkspace } from "@/lib/workspace";

const DISABLED = "Imports are temporarily disabled on this deployment.";

export type UploadState = { outcome?: ImportOutcome; error?: string };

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
  let dataset: unknown;
  try {
    dataset = decodePayload(new Uint8Array(await payload.arrayBuffer()));
  } catch (e) {
    return { error: e instanceof PayloadError ? e.message : "The extracted data could not be read." };
  }
  const ws = await ensureWorkspace();
  const db = await getDb();
  const outcome = await importParsedDataset(db, ws.id, dataset, { filename, fileSha256: sha, fileBytes });
  refresh();
  return { outcome };
}

/** Loads the fictional demo championship into the visitor's own workspace (clearly labelled). */
export async function loadFixtureAction(): Promise<void> {
  // The page it leads to says that changes are disabled.
  if (!webMutationsEnabled()) redirect("/data/sources");
  const ws = await ensureWorkspace();
  const db = await getDb();
  await importDataset(db, ws.id, buildDevFixture(), "demo career");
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

/** Agreed on /open/[id]/switch: replaces the workspace this browser remembers. */
export async function switchWorkspaceAction(form: FormData): Promise<void> {
  const id = form.get("id");
  const ws = typeof id === "string" ? await openWorkspace(id, true) : null;
  redirect(ws ? "/dashboard" : "/data/sources?link=unknown");
}

/** Deletes this workspace and everything in it, and forgets it in this browser. */
export async function deleteWorkspaceAction(): Promise<void> {
  const ws = await getCurrentWorkspace();
  if (ws) await deleteWorkspaces(await getDb(), [ws.id]);
  await forgetWorkspace();
  redirect("/dashboard");
}
