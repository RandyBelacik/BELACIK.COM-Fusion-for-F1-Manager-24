import clsx from "clsx";
import type { ReactNode } from "react";

/** Horizontal rating bar with the value printed beside it. `max` defaults to 100. */
export function Meter({ value, max = 100, label, className }: { value: number | null; max?: number; label?: string; className?: string }) {
  const pct = value == null || !max ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={clsx("flex items-center gap-2", className)}>
      {label && <span className="w-40 shrink-0 truncate text-[13px] text-fg-2">{label}</span>}
      <span className="relative h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-elevated" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </span>
      <span className="num w-8 shrink-0 text-right text-[13px] font-semibold">{value == null ? "—" : Math.round(value)}</span>
    </div>
  );
}

/** Facility level as filled pips (0–max). */
export function LevelPips({ level, max = 5 }: { level: number; max?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`Level ${level} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={clsx("h-2.5 w-1.5 rounded-[1px]", i < level ? "bg-fg" : "bg-line-strong/60")} />
      ))}
    </span>
  );
}

/** Small key/value list for profile facts. Missing values are shown as "—". */
export function FactList({ items, cols = 2 }: { items: { label: string; value: ReactNode }[]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={clsx("grid gap-x-6 gap-y-3", cols === 2 && "grid-cols-2", cols === 3 && "grid-cols-2 sm:grid-cols-3")}>
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="text-xs text-fg-3">{it.label}</dt>
          <dd className="num mt-0.5 truncate text-[13px] font-semibold text-fg">{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
