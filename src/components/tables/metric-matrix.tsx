import clsx from "clsx";
import { TableWrap, TeamSwatch } from "@/components/ui/misc";

export type MetricDef = {
  label: string;
  /** Formatted values, one per entrant. */
  values: (number | null)[];
  format: (v: number | null) => string;
  /** Which direction is better; omit for neutral metrics (no highlight). */
  better?: "high" | "low";
  hint?: string;
};

/** Metrics as rows, entrants as columns. The best value per row is highlighted; ties all highlight. */
export function MetricMatrix({ entrants, metrics }: { entrants: { id: number; name: string; color: string | null }[]; metrics: MetricDef[] }) {
  return (
    <TableWrap>
      <table className="table-data">
        <thead>
          <tr>
            <th>Metric</th>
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
            const present = m.values.filter((v): v is number => v != null);
            const best = m.better && present.length > 1 ? (m.better === "high" ? Math.max(...present) : Math.min(...present)) : null;
            const allEqual = present.length > 1 && present.every((v) => v === present[0]);
            return (
              <tr key={m.label}>
                <td className="text-fg-2" title={m.hint}>
                  {m.label}
                  {m.hint && <span className="ml-1 text-fg-3">ⓘ</span>}
                </td>
                {m.values.map((v, i) => (
                  <td key={i} className={clsx("r num font-mono", best != null && !allEqual && v === best ? "font-semibold text-cyan" : v == null ? "text-fg-3" : "")}>
                    {m.format(v)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableWrap>
  );
}
