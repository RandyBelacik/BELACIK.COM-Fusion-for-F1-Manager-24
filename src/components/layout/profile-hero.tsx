import type { ReactNode } from "react";
import { onLight } from "@/lib/color";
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
  const accent = color ?? "#c74634";
  const facts = meta?.filter((m) => m.value != null && m.value !== "" && m.value !== "—");
  return (
    <header className="relative border-b border-line pb-5 pl-4">
      <span aria-hidden className="absolute bottom-5 left-0 top-0 w-1" style={{ background: onLight(accent) }} />
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="text-xs font-medium text-fg-3">{eyebrow}</div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          {overline && <div className="text-base font-medium text-fg-2 md:text-lg">{overline}</div>}
          <h1 className="text-[26px] font-semibold leading-[1.15] tracking-[-0.015em] md:text-[30px]">{title}</h1>
          {facts && facts.length > 0 && (
            <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-3">
              {facts.map((m) => (
                <div key={m.label} className="min-w-0">
                  <dt className="text-[11px] font-medium text-fg-3">{m.label}</dt>
                  <dd className="mt-0.5 text-[13px] font-semibold text-fg">{m.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}

type FormResult = { raceId: number; round: number; status: string; finishPosition: number | null; points: number };

/** Tint class for one result: P1–P3 gold/silver/bronze, points green, classified blue, retirement red. */
export function formTone(r: Omit<FormResult, "raceId" | "round">): string {
  if (r.status !== "finished") return "m-ret";
  if (r.finishPosition === 1) return "m-p1";
  if (r.finishPosition === 2) return "m-p2";
  if (r.finishPosition === 3) return "m-p3";
  return r.points > 0 ? "m-pts" : "m-cls";
}

export const formText = (r: FormResult) => (r.finishPosition != null ? String(r.finishPosition) : r.status === "dnf" ? "Ret" : r.status.toUpperCase());

/** Last main-race results as tinted chips. */
export function FormChips({ results, label }: { results: FormResult[]; label: string }) {
  return (
    <div className="min-w-56 rounded border border-line bg-panel p-3">
      <div className="text-xs font-medium text-fg-3">{label}</div>
      {results.length ? (
        <ol className="mt-2 flex gap-1.5" aria-label={`${label}: ${results.map((r) => (r.finishPosition ? `P${r.finishPosition}` : "retired")).join(", ")}`}>
          {results.map((r) => (
            <li
              key={r.raceId}
              aria-hidden
              title={`Round ${r.round}`}
              className={`num flex h-8 min-w-9 items-center justify-center rounded px-1.5 text-[13px] font-bold text-fg ${formTone(r)}`}
            >
              {formText(r)}
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-2 text-sm text-fg-3">No races yet</div>
      )}
    </div>
  );
}
