import clsx from "clsx";
import type { ReactNode } from "react";

/** Where a statement on the car page comes from. Shape tells them apart as well as colour. */
export type Origin = "game" | "calculated" | "real" | "unmeasured" | "no-conversion";
const ORIGIN: Record<Origin, { label: string; hint: string; cls: string }> = {
  game: { label: "Game value", hint: "Stored in the save by F1 Manager 24", cls: "bg-plate text-plate-ink" },
  calculated: { label: "Calculated value", hint: "Worked out by Fusion from stored values", cls: "border border-fg-3 text-fg" },
  real: { label: "Real-world explanation", hint: "What the quantity means on a real car. Not taken from the save", cls: "bg-accent-dim text-accent" },
  unmeasured: { label: "Not directly measurable", hint: "What nobody can read from this value", cls: "border border-dashed border-control text-fg-2" },
  "no-conversion": { label: "Conversion unavailable", hint: "No confirmed way from the game's scale to a physical unit", cls: "border border-dashed border-warn text-warn" },
};
export function OriginTag({ origin, className }: { origin: Origin; className?: string }) {
  const o = ORIGIN[origin];
  return (
    <span title={o.hint} className={clsx("inline-flex h-[1.125rem] shrink-0 items-center rounded-sm px-1.5 text-[0.6875rem] font-medium leading-none", o.cls, className)}>
      {o.label}
    </span>
  );
}
export function Layer({ origin, children }: { origin: Origin; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <OriginTag origin={origin} />
      <div className="text-[0.8125rem] leading-5 text-fg-2">{children}</div>
    </div>
  );
}
