import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Insight } from "@/lib/analytics";
import { EmptyState, TeamSwatch } from "@/components/ui/misc";

type Person = { id: number; name: string; lastName: string; color: string | null };


function valueText(i: Insight): string {
  switch (i.unit) {
    case "%":
      return `${i.value.toFixed(3)}%`;
    case "places":
      return `+${i.value.toFixed(2)}`;
    case "pos":
      return `±${i.value.toFixed(2)}`;
    case "pts":
      return `${Number.isInteger(i.value) ? i.value : i.value.toFixed(1)} pts`;
    case "retirements":
      return String(i.value);
  }
}

/**
 * Rule-based findings of a season, each with its basis and a link that opens the analysis workspace
 * on the drivers and parameters behind it (overview → detail, the drill-down of analytics tools).
 */
export function SeasonInsights({
  insights,
  people,
  seasonId,
  leaderId,
}: {
  insights: Insight[];
  people: Map<number, Person>;
  seasonId: number;
  /** Championship leader, added as a reference line to single-driver findings. */
  leaderId?: number;
}) {
  if (!insights.length)
    return (
      <EmptyState title="Not enough rounds yet">
        Findings appear once each has its minimum sample, for example three qualifying sessions with lap times.
      </EmptyState>
    );
  return (
    <table className="table-data compact">
      <thead>
        <tr>
          <th>Finding</th>
          <th>Driver</th>
          <th className="r">Value</th>
          <th className="hidden md:table-cell">Basis</th>
          <th aria-label="Open" />
        </tr>
      </thead>
      <tbody>
        {insights.map((i) => {
          const a = people.get(i.driverId);
          const b = i.otherDriverId != null ? people.get(i.otherDriverId) : undefined;
          const ref = i.otherDriverId ?? (leaderId !== i.driverId ? leaderId : undefined);
          const href = `/analysis?season=${seasonId}&d=${[i.driverId, ref].filter((x) => x != null).join(",")}&p=${i.params.join(",")}`;
          return (
            <tr key={i.id}>
              <td className="text-fg-2">{i.title}</td>
              <td>
                <span className="flex min-w-0 items-center gap-2">
                  <TeamSwatch color={a?.color ?? null} />
                  <span className="truncate font-medium">
                    {a?.lastName ?? "—"}
                    {b && <span className="font-normal text-fg-3"> vs {b.lastName}</span>}
                  </span>
                </span>
              </td>
              <td className="r num font-semibold">{valueText(i)}</td>
              <td className="hidden whitespace-normal! text-xs text-fg-3 md:table-cell" title={i.formula}>
                {i.basis}
              </td>
              <td className="r">
                <Link href={href} className="link inline-flex items-center gap-0.5 text-xs" aria-label={`${i.title}: ${a?.name ?? ""}. Open in the analysis workspace`}>
                  Analyse
                  <ArrowUpRight className="size-3.5" strokeWidth={1.75} aria-hidden />
                </Link>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
