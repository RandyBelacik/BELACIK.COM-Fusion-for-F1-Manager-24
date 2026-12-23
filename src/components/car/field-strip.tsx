import clsx from "clsx";
import { teamColor } from "@/lib/color";
import type { FieldEntry } from "@/lib/analytics/car";

/** Every constructor's value on one line, from the lowest to the highest of the field. */
export function FieldStrip({ field, own, other, teams, className }: { field: FieldEntry[]; own: number; other: number | null; teams: Map<number, { name: string; color: string | null }>; className?: string }) {
  if (field.length < 2) return <span className="text-xs text-fg-3">—</span>;
  const xs = field.map((f) => f.value);
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
  const at = (v: number) => `${hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50}%`;
  const sorted = [...field].sort((a, b) => Number(a.teamId === own) - Number(b.teamId === own));
  return (
    <span className={clsx("relative mx-1.5 block h-4", className)} aria-hidden>
      <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
      {sorted.map((f) => {
        const mine = f.teamId === own;
        const versus = f.teamId === other;
        return (
          <span
            key={f.teamId}
            title={teams.get(f.teamId)?.name}
            className={clsx("absolute top-1/2 -translate-x-1/2 -translate-y-1/2", mine ? "h-4 w-1.5 outline-1 outline-bg" : versus ? "size-2.5 rounded-full border-2 border-fg-2" : "size-1.5 rounded-full bg-control")}
            style={{ left: at(f.value), background: mine || versus ? teamColor(teams.get(f.teamId)?.color) : undefined }}
          />
        );
      })}
    </span>
  );
}
