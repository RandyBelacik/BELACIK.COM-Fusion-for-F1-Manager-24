import Link from "next/link";
import type { Insight } from "@/lib/analytics";
import { EmptyState, TeamSwatch } from "@/components/ui/misc";

type Person = { name: string; lastName: string; color: string | null };

function valueText(i: Insight): string {
  switch (i.unit) {
    case "%":
      return `${i.value.toFixed(3)}%`;
    case "places":
      return `+${i.value.toFixed(1)}`;
    case "pos":
      return `±${i.value.toFixed(1)}`;
    case "pts":
      return `${Number.isInteger(i.value) ? i.value : i.value.toFixed(1)} pts`;
    case "retirements":
      return String(i.value);
  }
}

/** Rule-based findings of a season with their sample. Each opens the analysis workspace on the lines behind it. */
export function SeasonInsights({ insights, people, seasonId, leaderId }: { insights: Insight[]; people: Map<number, Person>; seasonId: number; /** Reference line for findings about one driver. */ leaderId?: number }) {
  if (!insights.length) return <EmptyState title="Not enough rounds yet">Findings appear once each has its minimum sample, for example three qualifying sessions.</EmptyState>;
  return (
    <ul>
      {insights.map((i) => {
        const a = people.get(i.driverId);
        const b = i.otherDriverId != null ? people.get(i.otherDriverId) : undefined;
        const ref = i.otherDriverId ?? (leaderId !== i.driverId ? leaderId : undefined);
        return (
          <li key={i.id} className="border-b border-line last:border-0">
            <Link
              href={`/analysis?season=${seasonId}&d=${[i.driverId, ref].filter((x) => x != null).join(",")}&p=${i.params.join(",")}`}
              title={`${i.formula}. Open in the analysis workspace`}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-3 py-1.5 text-[0.8125rem] leading-5 hover:bg-[var(--row-hover)]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <TeamSwatch color={a?.color ?? null} />
                <span className="truncate">
                  <span className="font-medium">{a?.lastName ?? "—"}</span>
                  {b && <span className="font-medium"> and {b.lastName}</span>}
                </span>
              </span>
              <span className="num text-right font-semibold">{valueText(i)}</span>
              <span className="col-span-2 pl-3 text-xs leading-4 text-fg-3">
                {i.title}, {i.basis}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
