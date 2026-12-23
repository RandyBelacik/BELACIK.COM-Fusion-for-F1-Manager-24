import { createCore } from "@/lib/core/model";
import { graphOfDataset } from "@/lib/core/from-dataset";
import { keepSide, type Side } from "@/lib/core/versus";
import type { ParseStep } from "@/ingestion/browser/protocol";
import { graphFor } from "./graph";

/** A career of the workspace that can stand beside another one. */
export type Stored = { id: number; name: string; asOf: string | null; demo: boolean };

let list: Promise<Stored[]> | null = null;
/** The careers of the workspace. The two choices of a page share one request; the next page asks again, because a career may have been added, renamed or deleted. */
export function storedCareers(): Promise<Stored[]> {
  list ??= fetch("/api/core?part=careers", { cache: "no-store" }).then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as Stored[];
  });
  const mine = list;
  mine.catch(() => {}).then(() => setTimeout(() => { if (list === mine) list = null; }, 2000));
  return list;
}

const keep = (s: Side) => { keepSide(s); return s; };
export const sideOfCareer = async (c: Pick<Stored, "id">): Promise<Side> => {
  const core = await graphFor(null, c.id);
  return keep({ key: String(c.id), core, label: core.career.name, career: c.id });
};

const STEPS: Record<ParseStep, string> = { opening: "Opening the file", hashing: "Taking its checksum", unpacking: "Unpacking the databases", states: "Checking the tables", reading: "Reading the career" };
/** Reads a save in the browser, as the import does, and stops there: nothing is sent and nothing is stored. */
export async function sideOfFile(file: File, step: (text: string) => void, signal: AbortSignal): Promise<Side> {
  const { parseSaveInBrowser } = await import("@/ingestion/browser/parse-save");
  const { dataset, sha256 } = await parseSaveInBrowser(file, undefined, (p) => step(STEPS[p.step]), signal);
  return keep({ key: `file-${sha256.slice(0, 12)}`, core: createCore(graphOfDataset(dataset)), label: `${dataset.source.name.replace(/^F1 Manager 24 · /, "")} (${file.name})`, career: null });
}
