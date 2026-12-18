import clsx from "clsx";
import type { ReactNode } from "react";

/**
 * A single figure. `value` is pre-formatted; pass "—" for unavailable values, never 0. Figures are set in
 * condensed Archivo with tabular digits. `lead` makes the first figure of a row the largest.
 */
export function Stat({
  label,
  value,
  unit,
  hint,
  tone,
  lead,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: "accent" | "pos" | "neg" | "warn";
  lead?: boolean;
}) {
  return (
    <div className={clsx("min-w-0 border-l border-t border-line py-3 pl-4 pr-4", lead && "max-sm:col-span-2")}>
      <div className="truncate text-xs text-fg-3">{label}</div>
      <div
        className={clsx(
          "display num mt-1 font-semibold",
          lead ? "text-[30px] leading-9 max-sm:[&_.truncate]:whitespace-normal" : "text-[24px] leading-8",
          tone === "pos" && "text-pos",
          tone === "neg" && "text-neg",
          tone === "warn" && "text-warn",
        )}
      >
        {value}
        {unit && <span className="ml-1 font-sans text-xs font-normal text-fg-3 [font-stretch:100%]">{unit}</span>}
      </div>
      {hint && <div className="mt-0.5 truncate text-xs text-fg-3">{hint}</div>}
    </div>
  );
}

/**
 * A row of figures on the page surface, divided by 1 px rules (no boxes). Every figure carries a left and top
 * rule; the strip hides the ones on its outer edge, so wrapped rows on small screens line up with the first.
 */
export function StatStrip({ children, cols = 6 }: { children: ReactNode; cols?: 3 | 4 | 5 | 6 }) {
  return (
    <div className="overflow-hidden border-b border-line pb-1">
      <div
        className={clsx(
          "-ml-[17px] -mt-px grid grid-cols-2",
          cols === 3 && "sm:grid-cols-3",
          cols === 4 && "sm:grid-cols-4",
          cols === 5 && "sm:grid-cols-3 lg:grid-cols-5",
          cols === 6 && "sm:grid-cols-3 lg:grid-cols-6",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** A small trend line for a figure (server-rendered SVG, no axes): the last value is marked. */
export function Sparkline({ values, label, width = 72, height = 22 }: { values: number[]; label: string; width?: number; height?: number }) {
  const lo = Math.min(0, ...values);
  const hi = Math.max(1, ...values);
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * (width - 4) + 2;
  const y = (v: number) => height - 2 - ((v - lo) / (hi - lo)) * (height - 4);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const last = values.length - 1;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="mb-1 shrink-0 overflow-visible">
      <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={x(last)} cy={y(values[last])} r={2} fill="var(--color-accent)" />
    </svg>
  );
}
