import clsx from "clsx";
import type { ReactNode } from "react";

type Tone = "neutral" | "accent" | "pos" | "warn" | "neg";

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span
      data-badge
      className={clsx(
        "inline-flex items-center gap-1 rounded-sm border px-1.5 font-sans text-[0.6875rem] font-medium not-italic leading-4 tracking-normal [font-stretch:100%]",
        tone === "neutral" && "border-line-strong text-fg-2",
        tone === "accent" && "border-accent/40 bg-accent/10 text-accent",
        tone === "pos" && "border-pos/40 bg-pos/10 text-pos",
        tone === "warn" && "border-warn/40 bg-warn/10 text-warn",
        tone === "neg" && "border-neg/40 bg-neg/10 text-neg",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function FixtureBadge({ kind }: { kind: string }) {
  return kind === "dev_fixture" ? <Badge tone="warn">Demo</Badge> : null;
}

const STATUS: Record<string, { tone: Tone; label: string }> = {
  succeeded: { tone: "pos", label: "Imported" },
  failed: { tone: "neg", label: "Failed" },
  duplicate: { tone: "neutral", label: "Nothing new" },
  running: { tone: "accent", label: "Running" },
  completed: { tone: "neutral", label: "Completed" },
  in_progress: { tone: "accent", label: "In progress" },
  unknown: { tone: "neutral", label: "Unknown" },
};

export function StatusBadge({ status }: { status: string }) {
  const m = STATUS[status] ?? { tone: "neutral" as Tone, label: status };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}
