import clsx from "clsx";
import type { ReactNode } from "react";

type Tone = "neutral" | "accent" | "pos" | "warn" | "neg" | "cyan";

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-sm border px-1.5 py-px font-mono text-[10px] font-medium uppercase leading-4 tracking-wider",
        tone === "neutral" && "border-line-strong text-fg-2",
        tone === "accent" && "border-accent/40 bg-accent/10 text-accent",
        tone === "cyan" && "border-cyan/40 bg-cyan/10 text-cyan",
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
  return kind === "dev_fixture" ? <Badge tone="warn">Fixture</Badge> : null;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: Tone; label: string }> = {
    dnf: { tone: "neg", label: "DNF" },
    dsq: { tone: "neg", label: "DSQ" },
    dns: { tone: "warn", label: "DNS" },
    succeeded: { tone: "pos", label: "Succeeded" },
    failed: { tone: "neg", label: "Failed" },
    duplicate: { tone: "warn", label: "Duplicate" },
    running: { tone: "accent", label: "Running" },
    completed: { tone: "pos", label: "Completed" },
    in_progress: { tone: "accent", label: "In progress" },
    unknown: { tone: "neutral", label: "Unknown" },
  };
  if (status === "finished") return <span className="text-xs text-fg-3">Finished</span>;
  const m = map[status] ?? { tone: "neutral" as Tone, label: status };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}
