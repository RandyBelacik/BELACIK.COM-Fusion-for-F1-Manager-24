import clsx from "clsx";
import type { ReactNode } from "react";

/** A single KPI. `value` is pre-formatted; pass "—" for unavailable values, never 0.
 *  `accent` renders neutral on purpose: orange is reserved for interaction. */
export function Stat({
  label,
  value,
  unit,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: "accent" | "pos" | "neg" | "warn";
}) {
  return (
    <div className="min-w-0 px-4 py-3.5 transition-colors duration-200 hover:bg-[#fcfbfa]">
      <div className="truncate text-xs font-medium text-fg-2">{label}</div>
      <div
        className={clsx(
          "num mt-1 text-[26px] font-bold leading-8 tracking-[-0.025em]",
          tone === "pos" && "text-pos",
          tone === "neg" && "text-neg",
          tone === "warn" && "text-warn",
        )}
      >
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-fg-3">{unit}</span>}
      </div>
      {hint && <div className="mt-0.5 truncate text-xs text-fg-3">{hint}</div>}
    </div>
  );
}

export function StatStrip({ children, cols = 6 }: { children: ReactNode; cols?: 3 | 4 | 5 | 6 }) {
  return (
    <div
      className={clsx(
        "panel grid grid-cols-2 divide-line [&>*]:border-line max-sm:[&>*:nth-child(n+3)]:border-t sm:[&>*+*]:border-l",
        cols === 3 && "sm:grid-cols-3",
        cols === 4 && "sm:grid-cols-4",
        cols === 5 && "sm:grid-cols-3 lg:grid-cols-5",
        cols === 6 && "sm:grid-cols-3 lg:grid-cols-6",
      )}
    >
      {children}
    </div>
  );
}
