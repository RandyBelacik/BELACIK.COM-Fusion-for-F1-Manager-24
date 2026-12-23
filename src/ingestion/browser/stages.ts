import type { ParseStep } from "./protocol";

/**
 * The stages of an import, in the order they really run. The page shows a stage as running only after the worker or
 * the page itself reported its start, and counts pieces only where the code counts them.
 */
export type StageId = ParseStep | "packing" | "storing";
export const STAGES: { id: StageId; label: string; unit?: [string, string] }[] = [
  { id: "opening", label: "Open the file" },
  { id: "hashing", label: "Take its checksum" },
  { id: "unpacking", label: "Unpack the databases", unit: ["database found", "databases found"] },
  { id: "states", label: "Check their tables", unit: ["database", "databases"] },
  { id: "reading", label: "Read the career", unit: ["state", "states"] },
  { id: "packing", label: "Compress the result" },
  { id: "storing", label: "Compare and store in your workspace" },
];

export type RunState = { stage: StageId; done?: number; total?: number; startedAt: number; ms: Partial<Record<StageId, number>>; counts: Partial<Record<StageId, string>>; end?: "failed" | "cancelled" | "finished" };
export type StageStatus = "waiting" | "running" | "done" | "failed" | "cancelled";

const indexOf = (id: StageId) => STAGES.findIndex((s) => s.id === id);
const countOf = (id: StageId, done?: number, total?: number) => {
  const unit = STAGES[indexOf(id)].unit;
  if (!unit || done == null) return null;
  return total == null ? `${done} ${unit[done === 1 ? 0 : 1]}` : `${done} of ${total} ${unit[total === 1 ? 0 : 1]}`;
};

export const startRun = (now: number): RunState => ({ stage: "opening", startedAt: now, ms: {}, counts: {} });

/** Takes one report. A stage that was entered closes the one before it; a report never moves a run backwards. */
export function advance(run: RunState, step: { stage: StageId; done?: number; total?: number }, now: number): RunState {
  if (run.end || indexOf(step.stage) < indexOf(run.stage)) return run;
  const count = countOf(step.stage, step.done, step.total);
  const counts = count ? { ...run.counts, [step.stage]: count } : run.counts;
  if (step.stage === run.stage) return { ...run, done: step.done, total: step.total, counts };
  return { stage: step.stage, done: step.done, total: step.total, startedAt: now, ms: { ...run.ms, [run.stage]: now - run.startedAt }, counts };
}
export const endRun = (run: RunState, end: NonNullable<RunState["end"]>, now: number): RunState => ({ ...run, end, ms: { ...run.ms, [run.stage]: now - run.startedAt } });

export function stageStatus(run: RunState | null, id: StageId): StageStatus {
  if (!run) return "waiting";
  const [at, i] = [indexOf(run.stage), indexOf(id)];
  if (i < at) return "done";
  if (i > at) return "waiting";
  return run.end === "finished" ? "done" : (run.end ?? "running");
}
