import type { CanonicalDatasetInput } from "../canonical";
import type { ParseMessage } from "./protocol";

export type ParseProgress = Extract<ParseMessage, { type: "progress" }>;
export class SaveParseError extends Error {
  constructor(message: string, readonly details: string[]) {
    super(message);
  }
}

/** Parses a save in a Web Worker so the page stays responsive. Browser only. */
export function parseSaveInBrowser(
  file: File,
  careerName: string | undefined,
  onProgress: (p: ParseProgress) => void,
): Promise<{ dataset: CanonicalDatasetInput; sha256: string }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./parse-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<ParseMessage>) => {
      const m = e.data;
      if (m.type === "progress") return onProgress(m);
      worker.terminate();
      if (m.type === "done") resolve({ dataset: m.dataset, sha256: m.sha256 });
      else reject(new SaveParseError(m.message, m.details));
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new SaveParseError(e.message || "The save could not be read in this browser.", []));
    };
    worker.postMessage({ file, careerName });
  });
}

/** gzip-compresses JSON so a long career stays far below the 4.5 MB function request limit. */
export async function gzipJson(value: unknown): Promise<Blob> {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}
