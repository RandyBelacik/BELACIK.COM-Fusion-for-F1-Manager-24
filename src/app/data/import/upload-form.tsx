"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, TriangleAlert } from "lucide-react";
import clsx from "clsx";
import { buttonClass } from "@/components/ui/misc";
import { fmtBytes } from "@/lib/format";
import { gzipJson, parseSaveInBrowser, SaveParseError, type ParseProgress } from "@/ingestion/browser/parse-save";
import { importParsedAction, type UploadState } from "../actions";

const ENTITY_LABELS: Record<string, string> = {
  drivers: "Drivers",
  teams: "Teams",
  circuits: "Circuits",
  seasons: "Seasons",
  races: "Races",
  raceResults: "Race & sprint results",
  qualifyingResults: "Qualifying results",
};

const STEP_LABELS: Record<ParseProgress["step"], string> = {
  hashing: "Reading file…",
  unpacking: "Unpacking save…",
  reading: "Reading results…",
};

export function UploadForm({ enabled, maxBytes }: { enabled: boolean; maxBytes: number }) {
  const [state, action, uploading] = useActionState<UploadState, FormData>(importParsedAction, {});
  const [file, setFile] = useState<File | null>(null);
  const [career, setCareer] = useState("");
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const [parseError, setParseError] = useState<{ message: string; details: string[] } | null>(null);
  const pending = uploading || progress !== null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) return;
    setParseError(null);
    setProgress({ type: "progress", step: "hashing" });
    try {
      const { dataset, sha256 } = await parseSaveInBrowser(file, career.trim() || undefined, setProgress);
      const form = new FormData();
      form.set("dataset", await gzipJson(dataset), "dataset.json.gz");
      form.set("sha256", sha256);
      form.set("filename", file.name);
      form.set("fileBytes", String(file.size));
      startTransition(() => action(form));
    } catch (err) {
      setParseError(
        err instanceof SaveParseError
          ? { message: err.message, details: err.details }
          : { message: "The save could not be read in this browser.", details: [] },
      );
    } finally {
      setProgress(null);
    }
  }
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tooLarge = file != null && file.size > maxBytes;
  const outcome = state.outcome;

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f && input.current) {
              const dt = new DataTransfer();
              dt.items.add(f);
              input.current.files = dt.files;
              setFile(f);
            }
          }}
          className={clsx(
            "relative flex flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed px-6 py-12 text-center transition-all duration-200 focus-within:border-accent",
            dragging
              ? "scale-[1.01] border-accent bg-accent-dim shadow-[0_0_0_4px_rgb(14_114_151/0.12)]"
              : "border-line-strong bg-[radial-gradient(420px_160px_at_50%_0%,color-mix(in_oklab,var(--section)_7%,transparent),transparent)] hover:border-fg-3",
          )}
        >
          <span className={clsx("icon-chip mb-3 size-14 rounded-full transition-transform duration-200 [&>svg]:size-6", dragging && "-translate-y-1")}>
            <FileUp strokeWidth={1.6} />
          </span>
          <label htmlFor="file" className="cursor-pointer text-[15px] font-semibold text-accent after:absolute after:inset-0 hover:underline">
            {dragging ? "Drop to select this file" : "Choose a save file"}
          </label>
          <span className="mt-1 text-xs text-fg-3">or drop it here. An F1 Manager 24 .sav or an extracted SQLite database, up to {fmtBytes(maxBytes)}.</span>
          <input
            ref={input}
            id="file"
            name="file"
            type="file"
            className="sr-only"
            disabled={!enabled || pending}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          {file && (
            <div
              className={clsx(
                "relative mt-4 inline-flex items-center gap-2 rounded-full border bg-panel px-3 py-1 font-mono text-xs shadow-[var(--shadow-panel)]",
                tooLarge ? "border-neg/40 text-neg" : "border-line text-fg-2",
              )}
            >
              <span className={clsx("size-1.5 rounded-full", tooLarge ? "bg-neg" : "bg-pos")} aria-hidden />
              {file.name}, {fmtBytes(file.size)}
              {tooLarge && ", too large"}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-64 flex-1 flex-col gap-1">
            <span className="text-xs font-medium text-fg-2">Career name (optional)</span>
            <input
              name="career"
              maxLength={80}
              value={career}
              onChange={(e) => setCareer(e.target.value)}
              placeholder="Defaults to your team's name"
              disabled={!enabled || pending}
              className="field h-9"
            />
          </label>
          <button type="submit" disabled={!enabled || pending || !file || tooLarge} className={buttonClass("primary")}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
            {progress ? STEP_LABELS[progress.step] : uploading ? "Saving…" : "Import"}
          </button>
        </div>
        <p className="text-xs text-fg-3">Importing again under the same career name updates that career. An identical file is skipped.</p>
      </form>

      {parseError && (
        <div role="alert" className="rounded-md border border-neg/30 bg-neg/[0.06] p-3 text-[13px]">
          <div className="flex items-center gap-2 font-medium text-neg">
            <TriangleAlert className="size-4" /> {parseError.message}
          </div>
          {parseError.details.length > 0 && (
            <ul className="mt-2 max-h-48 list-disc space-y-0.5 overflow-auto pl-6 font-mono text-xs text-fg-2">
              {parseError.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {state.error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-neg/30 bg-neg/[0.06] p-3 text-[13px] text-neg">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {state.error}
        </div>
      )}
      {outcome?.status === "failed" && (
        <div role="alert" className="rounded-md border border-neg/30 bg-neg/[0.06] p-3 text-[13px]">
          <div className="flex items-center gap-2 font-medium text-neg">
            <TriangleAlert className="size-4" /> Import failed: {outcome.error}
          </div>
          {outcome.details.length > 0 && (
            <ul className="mt-2 max-h-48 list-disc space-y-0.5 overflow-auto pl-6 font-mono text-xs text-fg-2">
              {outcome.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
          {outcome.importId && (
            <Link href={`/data/history/${outcome.importId}`} className="link mt-2 inline-block text-xs font-medium">
              View import record #{outcome.importId}
            </Link>
          )}
        </div>
      )}
      {outcome?.status === "duplicate" && (
        <div role="status" className="rounded-md border border-warn/30 bg-warn/[0.06] p-3 text-[13px] text-warn">
          This exact file was already imported (import #{outcome.duplicateOf}). Nothing was changed.
        </div>
      )}
      {outcome?.status === "succeeded" && (
        <div role="status" className="rounded-md border border-pos/30 bg-pos/[0.05] p-3 text-[13px]">
          <div className="flex items-center gap-2 font-medium text-pos">
            <CheckCircle2 className="size-4" /> Import #{outcome.importId} succeeded
          </div>
          <table className="table-data mt-2">
            <thead>
              <tr>
                <th>Entity</th>
                <th className="r">Detected</th>
                <th className="r">Inserted</th>
                <th className="r">Updated</th>
                <th className="r">Unchanged</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(outcome.summary.entities).map(([k, c]) => (
                <tr key={k}>
                  <td>{ENTITY_LABELS[k] ?? k}</td>
                  <td className="r num">{c.extracted}</td>
                  <td className="r num">{c.inserted}</td>
                  <td className="r num">{c.updated}</td>
                  <td className="r num text-fg-3">{c.skipped}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {outcome.summary.warnings.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-6 text-xs text-warn">
              {outcome.summary.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
          <Link href="/dashboard" className="mt-2 inline-block text-xs text-accent hover:underline">
            Open dashboard
          </Link>
        </div>
      )}
    </div>
  );
}
