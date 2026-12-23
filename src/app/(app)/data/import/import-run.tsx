"use client";

import clsx from "clsx";
import { Check, Loader2, Minus, X } from "lucide-react";
import { STAGES, stageStatus, type RunState, type StageStatus } from "@/ingestion/browser/stages";
import { fmtNumber } from "@/lib/format";

const ICON: Record<StageStatus, React.ReactNode> = {
  waiting: <span className="size-1.5 rounded-full bg-line-strong" />,
  running: <Loader2 className="size-4 animate-spin text-plate" />,
  done: <Check className="size-4 text-pos" />,
  failed: <X className="size-4 text-neg" />,
  cancelled: <Minus className="size-4 text-fg-3" />,
};
const WORD: Record<StageStatus, string> = { waiting: "waiting", running: "running", done: "done", failed: "failed", cancelled: "cancelled" };
export const fmtDuration = (ms: number) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${fmtNumber(ms / 1000, 1)} s`);

/** Every stage with its real state: which one runs, how long the finished ones took, and where a run stopped. */
export function StageList({ run }: { run: RunState }) {
  const at = STAGES.find((s) => s.id === run.stage)!;
  return (
    <>
      <p className="sr-only" role="status">
        {at.label}: {WORD[stageStatus(run, run.stage)]}
      </p>
      <ol className="border-t border-line text-[13px]">
        {STAGES.map((s) => {
          const status = stageStatus(run, s.id);
          const ms = run.ms[s.id];
          return (
            <li key={s.id} aria-current={status === "running" ? "step" : undefined} className={clsx("grid min-h-9 grid-cols-[1.25rem_minmax(0,1fr)_auto_4rem] items-center gap-3 border-b border-line px-1", status === "waiting" && "text-fg-3", (status === "running" || status === "failed") && "font-semibold")}>
              <span className="grid place-items-center" aria-hidden>
                {ICON[status]}
              </span>
              <span className={status === "failed" ? "text-neg" : undefined}>
                {s.label}
                <span className="sr-only">, {WORD[status]}</span>
              </span>
              <span className="num text-xs font-normal text-fg-2">{run.counts[s.id]}</span>
              <span className="num text-right text-xs font-normal text-fg-3">{status === "failed" ? "stopped" : status === "cancelled" ? "cancelled" : ms != null ? fmtDuration(ms) : ""}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
