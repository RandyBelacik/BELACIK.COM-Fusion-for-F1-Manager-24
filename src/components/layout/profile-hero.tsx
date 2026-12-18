import type { ReactNode } from "react";
import { podiumChip } from "@/components/ui/misc";
import { teamColor } from "@/lib/color";
import type { MetaItem } from "./page-header";

/** Page header for one driver or team: a team-coloured left rule, name, facts row. Missing facts are dropped. */
export function ProfileHero({
  eyebrow,
  overline,
  title,
  color,
  meta,
  actions,
  children,
}: {
  eyebrow: ReactNode;
  /** Small line above the name, e.g. the first name. */
  overline?: ReactNode;
  title: ReactNode;
  /** Team colour as stored; adjusted for contrast on white. */
  color: string | null | undefined;
  meta?: MetaItem[];
  actions?: ReactNode;
  /** Right-hand content, e.g. recent form. */
  children?: ReactNode;
}) {
  const accent = color ?? "#e25a45";
  const facts = meta?.filter((m) => m.value != null && m.value !== "" && m.value !== "—");
  return (
    <header className="mb-5 border-b border-line pb-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-3">{eyebrow}</div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="mt-2 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="flex min-w-0 gap-4">
          <span aria-hidden className="w-1 shrink-0 rounded-full" style={{ background: teamColor(accent) }} />
          <div className="min-w-0">
            {overline && <div className="text-[15px] text-fg-2">{overline}</div>}
            <h1 className="display text-[32px] font-semibold leading-9">{title}</h1>
            {facts && facts.length > 0 && (
              <dl className="mt-4 flex flex-wrap gap-x-7 gap-y-3">
                {facts.map((m) => (
                  <div key={m.label} className="min-w-0">
                    <dt className="text-[11px] text-fg-3">{m.label}</dt>
                    <dd className="num mt-0.5 text-[13px] font-medium text-fg">{m.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
        {children}
      </div>
    </header>
  );
}

export type FormResult = { raceId: number; round: number; status: string; finishPosition: number | null; points: number };

/**
 * Text style for one result, timing-screen rules: a win is the best possible result (purple), a retirement is
 * red, a finish without points is muted. No fills.
 */
export function formTone(r: Omit<FormResult, "raceId" | "round">): string {
  if (r.status !== "finished") return "text-neg";
  if (r.finishPosition != null && r.finishPosition <= 3) return podiumChip(r.finishPosition) ?? "";
  return r.points > 0 ? "text-fg-2" : "text-fg-3";
}

export const formText = (r: FormResult) => (r.finishPosition != null ? `P${r.finishPosition}` : r.status === "dnf" ? "Ret" : r.status.toUpperCase());

/** Last main-race results as a row of positions, oldest first. */
export function FormChips({ results, label }: { results: FormResult[]; label: string }) {
  return (
    <div className="min-w-56">
      <div className="text-xs text-fg-3">{label}</div>
      {results.length ? (
        <ol
          className="mt-1.5 flex divide-x divide-line rounded border border-line"
          aria-label={`${label}: ${results.map((r) => (r.finishPosition ? `P${r.finishPosition}` : "retired")).join(", ")}`}
        >
          {results.map((r) => (
            <li key={r.raceId} aria-hidden title={`Round ${r.round}`} className="flex h-9 min-w-12 flex-col items-center justify-center px-2">
              <span className={`display num text-[15px] font-semibold leading-4 ${formTone(r)}`}>{formText(r)}</span>
              <span className="num text-[10px] leading-3 text-fg-3">R{r.round}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-2 text-sm text-fg-3">No races yet</div>
      )}
    </div>
  );
}
