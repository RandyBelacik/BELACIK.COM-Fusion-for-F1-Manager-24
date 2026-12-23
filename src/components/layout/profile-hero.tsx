import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { podiumChip } from "@/components/ui/misc";
import { teamColor } from "@/lib/color";
import { Figures, type MetaItem } from "./page-header";

/** Identity band of one driver or constructor: team rule, name, facts, form, actions. */
export function ProfileHero({
  title,
  color,
  badge,
  meta,
  actions,
  field,
  children,
}: {
  title: ReactNode;
  /** Team colour as stored; adjusted for contrast. Null: no team. */
  color: string | null | undefined;
  badge?: ReactNode;
  meta?: MetaItem[];
  actions?: ReactNode;
  /** Its shape in the Core. */
  field?: ReactNode;
  /** Right-hand content, e.g. recent form. */
  children?: ReactNode;
}) {
  return (
    <header className="page-band is-profile" style={{ "--slab": color ? teamColor(color) : "var(--color-line-strong)" } as CSSProperties}>
      <span aria-hidden className="page-slab" />
      {field}
      <div className={clsx("relative min-w-0 flex-1", field ? "basis-full" : "max-sm:basis-full")}>
        <h1 className="display flex flex-wrap items-center gap-x-3 gap-y-1 text-[32px] leading-9 sm:text-[40px] sm:leading-[44px]">
          {title} {badge}
        </h1>
        <div className="mt-2">
          <Figures items={meta} />
        </div>
      </div>
      {children}
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export type FormResult = { raceId: number; round: number; status: string; finishPosition: number | null; points: number };

/** One result, timing-screen rules: medal chips, retirements red, a finish without points quiet. */
export function formTone(r: Omit<FormResult, "raceId" | "round">): string {
  if (r.status !== "finished") return "text-neg";
  if (r.finishPosition != null && r.finishPosition <= 3) return podiumChip(r.finishPosition) ?? "";
  return r.points > 0 ? "text-fg-2" : "text-fg-3";
}

const STATUS_TEXT: Record<string, string> = { dnf: "Ret", dsq: "DSQ", dns: "DNS" };
export const formText = (r: Pick<FormResult, "status" | "finishPosition">) => (r.finishPosition != null ? String(r.finishPosition) : (STATUS_TEXT[r.status] ?? "—"));

/** Last main-race results, oldest first. */
export function FormChips({ results, label, className }: { results: FormResult[]; label?: string; className?: string }) {
  if (!results.length) return null;
  return (
    <div className={clsx("flex items-center gap-2", className)}>
      {label && <span className="text-xs text-fg-3">{label}</span>}
      <ol className="flex gap-1" aria-label={`Last results: ${results.map((r) => (r.finishPosition ? `P${r.finishPosition}` : (STATUS_TEXT[r.status] ?? "none"))).join(", ")}`}>
        {results.map((r) => (
          <li key={r.raceId} aria-hidden title={`Round ${r.round}`} className="flex w-7 justify-center">
            <span className={`num text-[13px] ${formTone(r)}`}>{formText(r)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
