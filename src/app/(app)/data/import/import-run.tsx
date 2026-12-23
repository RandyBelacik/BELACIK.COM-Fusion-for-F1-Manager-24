"use client";

import clsx from "clsx";
import { Check, Loader2, Minus, X } from "lucide-react";
import type { CSSProperties } from "react";
import { CarTop, type CarArea, type PartWrapper } from "@/components/car/car-drawing";
import { STAGES, stageStatus, type RunState, type StageId, type StageStatus } from "@/ingestion/browser/stages";
import { fmtNumber } from "@/lib/format";

/** Parts that are painted when a stage has finished: nothing is painted ahead of the work. */
const PAINTS: Record<StageId, CarArea[]> = {
  opening: ["front_wing"],
  hashing: ["suspension", "tyres"],
  unpacking: ["floor"],
  states: ["side_pods"],
  reading: ["engine", "ers", "gearbox"],
  packing: ["body", "cockpit"],
  storing: ["rear_wing"],
};
const STAGE_OF = Object.fromEntries(Object.entries(PAINTS).flatMap(([s, parts]) => parts.map((p) => [p, s]))) as Record<CarArea, StageId>;

const ICON: Record<StageStatus, React.ReactNode> = {
  waiting: <span className="size-1.5 rounded-full bg-line-strong" />,
  running: <Loader2 className="size-4 animate-spin text-plate" />,
  done: <Check className="size-4 text-pos" />,
  failed: <X className="size-4 text-neg" />,
  cancelled: <Minus className="size-4 text-fg-3" />,
};
const WORD: Record<StageStatus, string> = { waiting: "waiting", running: "running", done: "done", failed: "failed", cancelled: "cancelled" };
export const fmtDuration = (ms: number) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${fmtNumber(ms / 1000, 1)} s`);

export function CarOutline({ run, className }: { run: RunState | null; className?: string }) {
  const Part: PartWrapper = ({ id, children, className: cls }) => (
    <g data-part={id} className={clsx("car-part", cls, stageStatus(run, STAGE_OF[id]) === "done" ? "is-built" : "is-outline")}>
      {children}
    </g>
  );
  return (
    <svg viewBox="-20 -200 1180 400" aria-hidden className={clsx("car car-build", className)} style={{ "--car-base": "var(--color-plate)" } as CSSProperties}>
      {CarTop({ Part })}
    </svg>
  );
}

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
