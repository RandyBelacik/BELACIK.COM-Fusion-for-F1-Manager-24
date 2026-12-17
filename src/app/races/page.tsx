import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Flag } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { fmtDate } from "@/lib/format";
import { listRaces, resolveSeason } from "@/services/data";

export const metadata: Metadata = { title: "Races & results" };

export default function RacesPage(props: PageProps<"/races">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Races searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Races({ searchParams }: { searchParams: PageProps<"/races">["searchParams"] }) {
  await connection();
  const { season, all } = await resolveSeason((await searchParams).season);
  if (!season) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Championship" title="Races & results" />
        <Panel>
          <EmptyState icon={<Flag className="size-8" strokeWidth={1.25} />} title="No races" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
        </Panel>
      </div>
    );
  }
  const races = await listRaces(season.id);
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Championship"
        title={
          <span className="flex items-center gap-2">
            Races & results · {season.year} <FixtureBadge kind={season.sourceKind} />
          </span>
        }
        description={season.sourceName}
        actions={<SeasonSelect value={season.id} options={all.map((s) => ({ id: s.id, label: `${s.year} · ${s.sourceName}` }))} />}
      />
      <Panel flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th className="r">Rd</th>
                <th>Grand Prix</th>
                <th>Country</th>
                <th>Circuit</th>
                <th>Date</th>
                <th>Format</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {races.map(({ race, circuitName }) => (
                <tr key={race.id}>
                  <td className="r num font-mono text-fg-3">{race.round}</td>
                  <td>
                    <Link href={`/races/${race.id}`} className="font-medium hover:text-accent">
                      {race.name}
                    </Link>
                  </td>
                  <td className="text-fg-2">{race.country ?? "—"}</td>
                  <td className="text-fg-2">{circuitName ?? "—"}</td>
                  <td className="num font-mono text-xs text-fg-2">{fmtDate(race.raceDate)}</td>
                  <td>{race.hasSprint ? <Badge tone="cyan">Sprint</Badge> : <span className="text-xs text-fg-3">Standard</span>}</td>
                  <td>{race.completed ? <StatusBadge status="completed" /> : <Badge>Scheduled</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}
