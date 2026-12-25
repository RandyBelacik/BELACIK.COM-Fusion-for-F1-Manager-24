"use client";

import "@/components/stage/stage-analysis.css";
import clsx from "clsx";
import { FileUp, RotateCcw, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import type { ImportMode, StoredCareer } from "@/ingestion/career";
import { ImportReportView } from "@/components/data/import-report";
import { Stage } from "@/components/stage/stage";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink, buttonClass } from "@/components/ui/misc";
import { gzipJson, ImportCancelled, parseSaveInBrowser, SaveParseError } from "@/ingestion/browser/parse-save";
import { putLocalSave } from "@/ingestion/browser/local-saves";
import { advance, endRun, STAGES, startRun, type RunState, type StageId } from "@/ingestion/browser/stages";
import { DROPPED, handOver, takeDropped } from "@/lib/dropped";
import { fmtBytes, fmtNumber } from "@/lib/format";
import { importParsedAction, type UploadState } from "../actions";
import { forgetGraphs } from "@/components/core/graph";
import { graphOfFile } from "@/lib/core/from-file";
import type { CoreGraph } from "@/lib/core/types";
import { ImportChoiceField } from "./import-choice";
import { ImportCore, type Reading } from "./import-core";
import { StageList } from "./import-run";

type Problem = { message: string; details: string[]; importId?: number | null; stored?: string };
const now = () => performance.now();

/** Saves that can be put in line at once. The server takes 30 imports per day and workspace. */
const MAX_FILES = 12;
type Outcome = NonNullable<UploadState["outcome"]>;

/**
 * Import of one save, or of several one after the other. Reading happens in a Web Worker and can be cancelled at any point; storing is one transaction on
 * the server and cannot, so the page says so instead of offering a button that would only hide the answer.
 */
export function UploadForm({ enabled, maxBytes, careers, inView }: { enabled: boolean; maxBytes: number; careers: StoredCareer[]; inView: number | null }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  /** The file of the queue that is read, and what became of those before it. */
  const [at, setAt] = useState(0);
  const [earlier, setEarlier] = useState<{ name: string; outcome: Outcome }[]>([]);
  const [mode, setMode] = useState<ImportMode>("replace");
  const [target, setTarget] = useState<number | null>(null);
  const [career, setCareer] = useState("");
  const [keep, setKeep] = useState(false);
  const [kept, setKept] = useState<string | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [outcome, setOutcome] = useState<UploadState["outcome"]>();
  const [dragging, setDragging] = useState(false);
  /** What the worker has told about the tables of the save. Held outside the state: hundreds of names come within a second. */
  const reading = useRef<Reading>({ tables: [], read: [] });
  const [graph, setGraph] = useState<CoreGraph | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const busy = run != null && !run.end;
  const file = files[at] ?? null;
  const tooLarge = files.some((f) => f.size > maxBytes);
  const replaces = careers.some((c) => c.id === target) ? target : inView;
  const choose = (list: ArrayLike<File> | null) => {
    if (busy || !list?.length) return;
    // Oldest first, so that the newest state is stored last.
    setFiles(Array.from(list).sort((a, b) => a.lastModified - b.lastModified).slice(0, MAX_FILES));
    setAt(0);
    setEarlier([]);
    setRun(null);
    setProblem(null);
    setOutcome(undefined);
    setGraph(null);
    reading.current = { tables: [], read: [] };
  };

  // A save that was dropped on another page is chosen here already. The import still waits for the button.
  const chosen = useRef(choose);
  useEffect(() => { chosen.current = choose; });
  useEffect(() => {
    const take = () => { const waiting = enabled ? takeDropped() : []; if (waiting.length) chosen.current(waiting); };
    take();
    window.addEventListener(DROPPED, take);
    return () => window.removeEventListener(DROPPED, take);
  }, [enabled]);

  async function start() {
    if (!files.length || busy || tooLarge) return;
    // After a failure the queue goes on with the file that failed. A finished run starts again.
    const first = run?.end === "failed" || run?.end === "cancelled" ? at : 0;
    if (!first) setEarlier([]);
    for (let i = first; i < files.length; i++) {
      setAt(i);
      // The first save makes room or finds its career; those after it belong to the same choice.
      const done = await one(files[i], i ? "merge" : mode);
      if (!done) return;
      if (i < files.length - 1) setEarlier((l) => [...l, { name: files[i].name, outcome: done }]);
    }
  }

  /** Reads and stores one file. Answers with what became of it, or with nothing if it stopped. */
  async function one(file: File, how: ImportMode): Promise<Outcome | null> {
    const stopper = new AbortController();
    abort.current = stopper;
    setProblem(null);
    setOutcome(undefined);
    setKept(null);
    setGraph(null);
    reading.current = { tables: [], read: [] };
    setRun(startRun(now()));
    const enter = (step: { stage: StageId; done?: number; total?: number }) => setRun((r) => r && advance(r, step, now()));
    const stop = (end: NonNullable<RunState["end"]>) => {
      setRun((r) => r && endRun(r, end, now()));
      // Nothing was stored: the career does not go on growing beside the error.
      if (end !== "finished") setGraph(null);
      return null;
    };
    const form = new FormData();
    try {
      const { dataset, sha256 } = await parseSaveInBrowser(file, career.trim() || undefined, (p) => enter({ stage: p.step, done: p.done, total: p.total }), stopper.signal, {
        found: (tables) => void (reading.current = { tables, read: [] }),
        read: (name) => void reading.current.read.push(name),
      });
      enter({ stage: "packing" });
      setGraph(await graphOfFile(dataset));
      // Storage can be refused (private window, full disk); the import does not depend on it.
      if (keep) await putLocalSave(file, sha256).then(() => setKept(sha256), () => undefined);
      form.set("dataset", await gzipJson(dataset), "dataset.json.gz");
      form.set("sha256", sha256);
      form.set("filename", file.name);
      form.set("fileBytes", String(file.size));
      form.set("mode", how);
      if (how === "replace" && replaces != null) form.set("target", String(replaces));
      if (stopper.signal.aborted) throw new ImportCancelled();
    } catch (err) {
      if (err instanceof ImportCancelled) return stop("cancelled");
      setProblem(err instanceof SaveParseError ? { message: err.message, details: err.details } : { message: "The save could not be read in this browser.", details: [] });
      return stop("failed");
    }
    enter({ stage: "storing" });
    return new Promise((resolve) =>
      startTransition(async () => {
        try {
          const answer = await importParsedAction({}, form);
          const ok = answer.outcome != null && answer.outcome.status !== "failed";
          startTransition(() => {
            setOutcome(answer.outcome);
            if (ok) forgetGraphs();
            if (answer.error) setProblem({ message: answer.error, details: [] });
            else if (answer.outcome?.status === "failed") setProblem({ message: answer.outcome.error, details: answer.outcome.details, importId: answer.outcome.importId });
            stop(ok ? "finished" : "failed");
          });
          resolve(ok ? answer.outcome! : null);
        } catch {
          startTransition(() => {
            setProblem({ message: "The connection was lost while the career was being stored.", details: [], stored: "It is stored completely or not at all. Try again: a file that did arrive is recognised and changes nothing." });
            stop("failed");
          });
          resolve(null);
        }
      }),
    );
  }

  const failedStage = run?.end === "failed" ? STAGES.find((s) => s.id === run.stage) : null;
  const over = run?.end === "failed" || run?.end === "cancelled";
  const label = files.length ? "Choose another" : "Choose a save";
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (enabled) choose(e.dataTransfer.files);
          }}
          onClick={(e) => { if (!busy && enabled && !(e.target as Element).closest("a, button, label, input, .fire-says")) input.current?.click(); }}
          className={clsx("fire", dragging && "is-over", !busy && enabled && "is-open", run && "is-run")}
        >
          <Stage
            title="Import a save"
            tall
            kicker={files.length > 1 && run ? `Save ${at + 1} of ${files.length}` : "F1 Manager 24"}
            art={<ImportCore run={run} reading={reading} graph={graph} ready={dragging || files.length > 0} stored={outcome?.status === "succeeded"} />}
            reads={graph ? undefined : "Every ring is one step of the import. It lights when that step has really run. The light in the middle waits for a save."}
            actions={
              <>
                {busy ? (
                  // Keys keep the two buttons apart: a reused element would turn into the submit button within its own click.
                  <button key="cancel" type="button" className={buttonClass("secondary")} disabled={run.stage === "storing"} onClick={() => abort.current?.abort()}>
                    <X className="size-4" /> Cancel
                  </button>
                ) : files.length > 0 && (
                  <button key="start" type="submit" disabled={!enabled || tooLarge} className={buttonClass(run?.end === "finished" ? "secondary" : "primary")}>
                    {over ? <RotateCcw className="size-4" /> : <FileUp className="size-4" />}
                    {over ? "Try again" : files.length > 1 ? "Import all" : "Import"}
                  </button>
                )}
                {!busy && <label htmlFor="file" aria-disabled={!enabled || undefined} className={buttonClass(files.length ? "ghost" : "primary")}>{!files.length && <FileUp aria-hidden className="size-4" />}{label}</label>}
              </>
            }
          >
            <p className="fire-file">
              <b>{dragging ? "Drop to select" : files.length > 1 && !run ? `${files.length} saves chosen` : (file?.name ?? "Drop it anywhere on the picture")}</b>
              <span className={clsx("num", tooLarge && "text-neg")}>
                {file
                  ? [fmtBytes(run ? file.size : files.reduce((n, f) => n + f.size, 0)), tooLarge ? `${files.length > 1 ? "one is" : ""} larger than the limit of ${fmtBytes(maxBytes)}`.trim() : null].filter(Boolean).join(", ")
                  : `Saves (.sav) or their SQLite databases, up to ${fmtBytes(maxBytes)} each`}
              </span>
            </p>
            {!enabled && <p role="note" className="mt-3 text-[0.8125rem] text-warn">Imports are switched off on this deployment for now.</p>}
          </Stage>
          <input
            ref={input}
            id="file"
            name="file"
            type="file"
            multiple
            className="sr-only"
            disabled={!enabled || busy}
            onChange={(e) => {
              choose(e.target.files);
              e.target.value = ""; // the same file can be chosen again
            }}
          />
        </div>
        <div className="space-y-8">
        {!run && files.length > 1 && (
          <ol className="num border-t border-line text-xs text-fg-2">
            {files.map((f, i) => (
              <li key={`${i}-${f.name}`} className="flex items-center gap-3 border-b border-line px-1 py-1.5">
                <span className="w-5 text-right text-fg-3">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className={f.size > maxBytes ? "text-neg" : "text-fg-3"}>{fmtBytes(f.size)}</span>
                <button type="button" aria-label={`Leave out ${f.name}`} className="grid size-6 place-items-center text-fg-3 hover:text-fg" onClick={() => setFiles((l) => l.filter((x) => x !== f))}>
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ol>
        )}
        {!run && files.length === 1 && careers.length > 0 && (
          <p className="text-[0.8125rem] text-fg-2">
            Not sure yet?{" "}
            <button type="button" className="text-accent hover:underline" onClick={() => { handOver(files); router.push("/compare/saves"); }}>Compare it with the stored career first</button>. Nothing is stored for that.
          </p>
        )}
        {!run && <ImportChoiceField careers={careers} mode={mode} target={replaces} several={files.length > 1} disabled={!enabled} onMode={setMode} onTarget={setTarget} />}
        {!run && (
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[0.8125rem] font-semibold">Career name (optional)</span>
              <input name="career" maxLength={80} value={career} onChange={(e) => setCareer(e.target.value)} placeholder="Your constructor's name" disabled={!enabled} className="field h-9" />
              <span className="text-xs text-fg-3">A label only. It can be changed later.</span>
            </label>
            <label className="flex items-start gap-3 text-[0.8125rem] text-fg-2 md:col-span-2 md:pt-6">
              <input type="checkbox" className="flip" checked={keep} disabled={!enabled} onChange={(e) => setKeep(e.target.checked)} />
              <span>
                Keep a copy of the file in this browser for the Data explorer. <span className="text-fg-3">Leave it off on a shared computer.</span>
              </span>
            </label>
          </div>
        )}
        </div>
      </form>
      <div className="space-y-8">

      {earlier.length > 0 && (
        <ul className="text-[0.8125rem]">
          {earlier.map((e, i) => (
            <li key={i} className="flex flex-wrap items-center gap-3 border-b border-line px-1 py-1.5">
              <StatusBadge status={e.outcome.status} />
              <span className="min-w-0 flex-1 truncate">{e.name}</span>
              {e.outcome.status === "succeeded" && <span className="num text-xs text-fg-3">{fmtNumber(e.outcome.totals.inserted)} added</span>}
              <Link href={`/data/history/${e.outcome.importId}`} className="link text-xs">Record</Link>
            </li>
          ))}
        </ul>
      )}
      {run && (
        <div>
          <StageList run={run} />
          {busy && <p className="mt-2 text-xs text-fg-3">{run.stage === "storing" ? "Storing is one step on the server: everything is kept or nothing is, so it cannot be interrupted." : "Read on this device. Nothing has been sent yet."}</p>}
          {run.end === "cancelled" && <p className="mt-2 text-[0.8125rem] text-fg-2">Cancelled. Nothing was sent and nothing changed.</p>}
        </div>
      )}
      {problem && (
        <div role="alert" className="note is-bad">
          <p className="flex items-start gap-2 font-semibold text-neg">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {failedStage ? `Stopped at "${failedStage.label}". ` : ""}
            {problem.message}
          </p>
          <p className="mt-1 pl-6 text-fg-2">{problem.stored ?? (earlier.length ? "The saves above are stored. Nothing of this one was." : "Nothing in your workspace changed. You can try again or choose another file.")}</p>
          {problem.details.length > 0 && (
            <ul className="mt-2 max-h-48 list-disc space-y-0.5 overflow-auto pl-10 font-mono text-xs text-fg-2">
              {problem.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
          {problem.importId && (
            <Link href={`/data/history/${problem.importId}`} className="link ml-6 mt-2 inline-block text-xs font-medium">
              See the import record
            </Link>
          )}
        </div>
      )}
      {outcome?.status === "duplicate" && (
        <div role="status" className="note flex flex-wrap items-center gap-3">
          <StatusBadge status="duplicate" /> This exact file is stored already, so nothing changed.
          <span className="ml-auto flex gap-2">
            <ButtonLink href={`/data/history/${outcome.duplicateOf}`}>See that import</ButtonLink>
            <ButtonLink href="/core" variant="primary">
              Open the career
            </ButtonLink>
          </span>
        </div>
      )}
      {outcome?.status === "succeeded" && (
        <div role="status" className="space-y-8">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status="succeeded" />
            <span className="num text-[0.8125rem] text-fg-2">
              {fmtNumber(outcome.totals.extracted)} records read, {fmtNumber(outcome.totals.inserted)} added, {fmtNumber(outcome.totals.updated)} updated
            </span>
            <span className="ml-auto flex flex-wrap gap-2">
              <ButtonLink href={kept ? `/data/explorer?save=${kept}` : "/data/explorer"}>Raw data</ButtonLink>
              <ButtonLink href="/data/coverage">Field coverage</ButtonLink>
              <ButtonLink href="/core" variant="primary">
                Open the career
              </ButtonLink>
            </span>
          </div>
          <ImportReportView summary={outcome.summary} importId={outcome.importId} />
        </div>
      )}
      </div>
    </div>
  );
}
