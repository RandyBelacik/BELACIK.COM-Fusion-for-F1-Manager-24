"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, TriangleAlert } from "lucide-react";
import clsx from "clsx";
import { buttonClass } from "@/components/ui/misc";
import { fmtBytes } from "@/lib/format";
import { uploadSaveAction, type UploadState } from "../actions";

const ENTITY_LABELS: Record<string, string> = {
  drivers: "Drivers",
  teams: "Teams",
  circuits: "Circuits",
  seasons: "Seasons",
  races: "Races",
  raceResults: "Race & sprint results",
  qualifyingResults: "Qualifying results",
};

export function UploadForm({ enabled, maxBytes }: { enabled: boolean; maxBytes: number }) {
  const [state, action, pending] = useActionState<UploadState, FormData>(uploadSaveAction, {});
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tooLarge = file != null && file.size > maxBytes;
  const outcome = state.outcome;

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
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
            "flex flex-col items-center justify-center rounded-md border border-dashed px-6 py-10 text-center transition-colors",
            dragging ? "border-accent bg-accent/5" : "border-line-strong bg-bg-2",
          )}
        >
          <FileUp className="mb-2 size-7 text-fg-3" strokeWidth={1.25} />
          <label htmlFor="file" className="cursor-pointer text-sm font-medium text-accent hover:underline">
            Choose a save file
          </label>
          <span className="mt-1 text-xs text-fg-3">or drop it here · .sav from F1 Manager 24, or an extracted SQLite database · max {fmtBytes(maxBytes)}</span>
          <input ref={input} id="file" name="file" type="file" className="sr-only" disabled={!enabled || pending} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {file && (
            <div className={clsx("mt-3 font-mono text-xs", tooLarge ? "text-neg" : "text-fg-2")}>
              {file.name} · {fmtBytes(file.size)}
              {tooLarge && " · too large for web upload, use the local import helper"}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-64 flex-1 flex-col gap-1">
            <span className="eyebrow">Career name (optional)</span>
            <input
              name="career"
              maxLength={80}
              placeholder="Defaults to the file name"
              disabled={!enabled || pending}
              className="h-8 rounded border border-line-strong bg-elevated px-2.5 text-[13px] placeholder:text-fg-3"
            />
          </label>
          <button type="submit" disabled={!enabled || pending || !file || tooLarge} className={buttonClass("primary")}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
            {pending ? "Importing…" : "Import"}
          </button>
        </div>
        <p className="text-xs text-fg-3">
          Imports with the same career name update the same data source. Re-importing an identical file is detected and changes nothing.
        </p>
      </form>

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
            <Link href={`/data/history/${outcome.importId}`} className="mt-2 inline-block text-xs text-fg-3 hover:text-accent">
              View import record #{outcome.importId} →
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
                  <td className="r num font-mono">{c.extracted}</td>
                  <td className="r num font-mono">{c.inserted}</td>
                  <td className="r num font-mono">{c.updated}</td>
                  <td className="r num font-mono text-fg-3">{c.skipped}</td>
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
            Open dashboard →
          </Link>
        </div>
      )}
    </div>
  );
}
