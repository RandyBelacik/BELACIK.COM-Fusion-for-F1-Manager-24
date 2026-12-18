import Link from "next/link";
import { ArrowUpRight, Gauge, HeartPulse, Repeat2, Timer, TrendingUp, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { Insight } from "@/lib/analytics";
import { EmptyState, TeamSwatch } from "@/components/ui/misc";

type Person = { id: number; name: string; lastName: string; color: string | null };

const ICON: Record<Insight["id"], ReactNode> = {
  pace: <Timer />,
  gainer: <TrendingUp />,
  consistent: <Repeat2 />,
  form: <Gauge />,
  teammates: <Users />,
  reliability: <HeartPulse />,
};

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
    <ul className="grid gap-px overflow-hidden bg-line sm:grid-cols-2 xl:grid-cols-3">
      {insights.map((i) => {
        const a = people.get(i.driverId);
        const b = i.otherDriverId != null ? people.get(i.otherDriverId) : undefined;
        const ref = i.otherDriverId ?? (leaderId !== i.driverId ? leaderId : undefined);
        const href = `/analysis?season=${seasonId}&d=${[i.driverId, ref].filter((x) => x != null).join(",")}&p=${i.params.join(",")}`;
        return (
          <li key={i.id} className="group relative flex flex-col bg-panel p-4 transition-colors hover:bg-[#fcfbfa]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-fg-2">
                <span className="icon-chip size-7 [&>svg]:size-3.5">{ICON[i.id]}</span>
                {i.title}
              </span>
              <ArrowUpRight className="size-3.5 text-fg-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden />
            </div>
            <div className="mt-3 flex min-w-0 items-center gap-2">
              <TeamSwatch color={a?.color ?? null} className="h-5" />
              <span className="truncate text-[15px] font-bold tracking-[-0.01em]">
                {a?.lastName ?? "—"}
                {b && <span className="font-medium text-fg-3"> vs {b.lastName}</span>}
              </span>
              <span className="num ml-auto text-lg font-bold tracking-[-0.02em]">{valueText(i)}</span>
            </div>
            <p className="mt-1 text-xs text-fg-3" title={i.formula}>
              {i.basis}
            </p>
            <Link href={href} className="absolute inset-0" aria-label={`${i.title}: ${a?.name ?? ""}. Open in the analysis workspace`} />
          </li>
        );
      })}
    </ul>
  );
}
