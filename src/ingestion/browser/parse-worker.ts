/// <reference lib="webworker" />
/**
 * Web Worker that reads an F1 Manager 24 save entirely in the user's browser: the file never
 * leaves the device; only the extracted canonical dataset is sent to the server.
 */
import { extractF1m24 } from "../adapters/f1m24/adapter";
import { looksLikeSave } from "../adapters/f1m24/unpack";
import { SchemaMismatchError } from "../adapters/types";
import { inflateWeb } from "../platform/inflate-web";
import { openSqliteWeb } from "../platform/sqlite-web";
import type { ParseMessage, ParseRequest } from "./protocol";

const post = (m: ParseMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<ParseRequest>) => {
  const started = performance.now();
  try {
    const { file, careerName } = e.data;
    post({ type: "progress", step: "opening" });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!looksLikeSave(bytes.subarray(0, 64))) {
      post({ type: "error", message: "Unrecognised file format. Expected an F1 Manager 24 save (.sav) or its SQLite database.", details: [] });
      return;
    }
    post({ type: "progress", step: "hashing" });
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const dataset = await extractF1m24(bytes, file.name, { careerName }, { inflate: inflateWeb, openSqlite: openSqliteWeb }, (step, done, total) =>
      post({ type: "progress", step, done, total }),
      { found: (tables) => post({ type: "tables", tables }), read: (name) => post({ type: "table", name }) },
    );
    if (dataset.report) dataset.report.durationMs = Math.round(performance.now() - started);
    post({ type: "done", dataset, sha256 });
  } catch (err) {
    const details = err instanceof SchemaMismatchError ? err.details : [];
    post({ type: "error", message: err instanceof Error ? err.message : "The save could not be read.", details });
  }
};
