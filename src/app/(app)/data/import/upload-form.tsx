"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState } from "react";
import { FileUp, Loader2, TriangleAlert } from "lucide-react";
import clsx from "clsx";
import { ImportReportView } from "@/components/data/import-report";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink, buttonClass } from "@/components/ui/misc";
import { fmtBytes, fmtNumber } from "@/lib/format";
import { gzipJson, parseSaveInBrowser, SaveParseError, type ParseProgress } from "@/ingestion/browser/parse-save";
import { putLocalSave } from "@/ingestion/browser/local-saves";
import { importParsedAction, type UploadState } from "../actions";

const STEP_LABELS: Record<ParseProgress["step"], string> = {
  hashing: "Reading file…",
  unpacking: "Unpacking save…",
  reading: "Reading tables…",
};

export function UploadForm({ enabled, maxBytes }: { enabled: boolean; maxBytes: number }) {
  const [state, action, uploading] = useActionState<UploadState, FormData>(importParsedAction, {});
  const [file, setFile] = useState<File | null>(null);
  const [career, setCareer] = useState("");
  const [keep, setKeep] = useState(false);
  const [kept, setKept] = useState<string | null>(null);
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const [parseError, setParseError] = useState<{ message: string; details: string[] } | null>(null);
  const pending = uploading || progress !== null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) return;
    setParseError(null);
    setKept(null);
    setProgress({ type: "progress", step: "hashing" });
    try {
      const { dataset, sha256 } = await parseSaveInBrowser(file, career.trim() || undefined, setProgress);
      // Storage can be refused (private window, full disk); the import does not depend on it.
      if (keep) await putLocalSave(file, sha256).then(() => setKept(sha256), () => undefined);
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
            "relative flex flex-col items-center justify-center rounded border border-dashed px-6 py-10 text-center transition-colors duration-150 focus-within:border-accent",
            dragging
              ? "border-accent bg-accent-dim"
              : "border-line-strong bg-panel hover:border-fg-3",
          )}
        >
          <FileUp aria-hidden className="mb-2 size-5 text-fg-3" strokeWidth={1.75} />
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
                "relative mt-4 inline-flex items-center gap-2 rounded-sm border bg-panel px-2.5 py-1 font-mono text-xs",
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
        <p className="text-xs text-fg-3">The name is a label. Saves of the same career are recognised without it.</p>
        <label className="flex items-start gap-2 text-[13px] text-fg-2">
          <input type="checkbox" className="mt-0.5 size-4 accent-accent-fill" checked={keep} disabled={!enabled || pending} onChange={(e) => setKeep(e.target.checked)} />
          <span>
            Keep a copy of the file in this browser for the Data explorer. <span className="text-fg-3">Leave it off on a shared computer.</span>
          </span>
        </label>
      </form>

      {parseError && (
        <div role="alert" className="rounded-sm border border-neg/40 p-3 text-[13px]">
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
        <div role="alert" className="flex items-start gap-2 rounded-sm border border-neg/40 p-3 text-[13px] text-neg">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {state.error}
        </div>
      )}
      {outcome?.status === "failed" && (
        <div role="alert" className="rounded-sm border border-neg/40 p-3 text-[13px]">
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
              See the import record
            </Link>
          )}
        </div>
      )}
      {outcome?.status === "duplicate" && (
        <div role="status" className="text-[13px]">
          <StatusBadge status="duplicate" /> This exact file was already read.{" "}
          <Link href={`/data/history/${outcome.duplicateOf}`} className="link">
            See that import
          </Link>
        </div>
      )}
      {outcome?.status === "succeeded" && (
        <div role="status" className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status="succeeded" />
            <span className="num text-[13px] text-fg-2">
              {fmtNumber(outcome.totals.extracted)} records read, {fmtNumber(outcome.totals.inserted)} added, {fmtNumber(outcome.totals.updated)} updated
            </span>
            <span className="ml-auto flex gap-2">
              <ButtonLink href={kept ? `/data/explorer?save=${kept}` : "/data/explorer"}>Raw data</ButtonLink>
              <ButtonLink href="/data/coverage">Field coverage</ButtonLink>
              <ButtonLink href="/dashboard" variant="primary">
                Open the career
              </ButtonLink>
            </span>
          </div>
          <ImportReportView summary={outcome.summary} importId={outcome.importId} />
        </div>
      )}
    </div>
  );
}
