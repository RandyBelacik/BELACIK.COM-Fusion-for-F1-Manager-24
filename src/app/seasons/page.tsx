import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarRange } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { listSeasons } from "@/services/data";

export const metadata: Metadata = { title: "Seasons" };

export default function SeasonsPage() {
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Championship" title="Seasons" description="All seasons across data sources." />
      <Suspense fallback={<PageSkeleton />}>
        <Seasons />
      </Suspense>
    </div>
  );
}

async function Seasons() {
  await connection();
  const seasons = await listSeasons();
  if (!seasons.length) {
    return (
      <Panel>
        <EmptyState icon={<CalendarRange className="size-8" strokeWidth={1.25} />} title="No seasons" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </Panel>
    );
  }
  return (
    <Panel flush>
      <TableWrap>
        <table className="table-data">
          <thead>
            <tr>
              <th>Season</th>
              <th>Source</th>
              <th>Status</th>
              <th className="r">Rounds</th>
              <th className="w-[30%]">Progress</th>
            </tr>
          </thead>
          <tbody>
            {seasons.map((s) => (
              <tr key={s.id}>
                <td>
                  <Link href={`/seasons/${s.id}`} className="num font-mono text-sm font-semibold hover:text-accent">
                    {s.year}
                  </Link>
                </td>
                <td>
                  <span className="flex items-center gap-2 text-fg-2">
                    {s.sourceName} <FixtureBadge kind={s.sourceKind} />
                  </span>
                </td>
                <td>
                  <StatusBadge status={s.status} />
                </td>
                <td className="r num font-mono">
                  {s.completedRaces}/{s.totalRaces}
                </td>
                <td>
                  <div className="h-1 overflow-hidden rounded-full bg-elevated" aria-label={`${s.completedRaces} of ${s.totalRaces} rounds completed`}>
                    <div className="h-full bg-accent" style={{ width: `${s.totalRaces ? (s.completedRaces / s.totalRaces) * 100 : 0}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </Panel>
  );
}
