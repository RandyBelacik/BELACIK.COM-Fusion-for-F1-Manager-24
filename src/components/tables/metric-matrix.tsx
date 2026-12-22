import clsx from "clsx";
import { Fragment } from "react";
import { Info } from "lucide-react";
import { TableWrap, TeamSwatch } from "@/components/ui/misc";
import { bestValue } from "@/lib/analytics/best";

export type MetricDef = {
  label: string;
  /** Starts a group with this heading. */
  group?: string;
  /** Formatted values, one per entrant. */
  values: (number | null)[];
  format: (v: number | null) => string;
  /** Which direction is better; omit for neutral metrics (no highlight). */
  better?: "high" | "low";
  hint?: string;
};

/** Metrics as rows, entrants as columns. The best value per row is set in purple (rule: lib/analytics/best.ts). */
export function MetricMatrix({ entrants, metrics, label = "Metric" }: { entrants: { id: number; name: string; color: string | null }[]; metrics: MetricDef[]; label?: string }) {
  return (
    <TableWrap>
      <table className="table-data">
        <thead>
          <tr>
            <th>{label}</th>
            {entrants.map((e) => (
              <th key={e.id} className="r">
                <span className="inline-flex items-center gap-1.5 normal-case tracking-normal text-fg-2">
                  <TeamSwatch color={e.color} />
                  {e.name}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {metrics.map((m) => {
            // Ties are judged at the shown precision: 2.6 and 2.625 both read "2.6", so both or neither are best.
            const shown = m.values.map((v) => (v == null ? null : m.format(v)));
            const b = m.better ? bestValue(m.values, m.better) : null;
            const bestText = b == null ? null : m.format(b);
            const present = shown.filter((t) => t != null);
            const best = bestText != null && present.some((t) => t !== bestText) ? shown.map((t) => t === bestText) : [];
            return (
              <Fragment key={m.label}>
              {m.group && (
                <tr className="group-row">
                  <th scope="rowgroup" colSpan={entrants.length + 1} className="text-left">
                    {m.group}
                  </th>
                </tr>
              )}
              <tr>
                <td className="text-fg-2 max-sm:min-w-28 max-sm:whitespace-normal" title={m.hint}>
                  {m.label}
                  {m.hint && <Info aria-hidden className="ml-1 inline size-3 text-fg-3" strokeWidth={1.75} />}
                </td>
                {m.values.map((v, i) => (
                  <td key={i} className={clsx("r num", best[i] ? "best" : v == null ? "text-fg-3" : "")}>
                    {m.format(v)}
                  </td>
                ))}
              </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </TableWrap>
  );
}
