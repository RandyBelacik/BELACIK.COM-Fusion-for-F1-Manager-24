import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Flag } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { driverName, fmtDate } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listRaces, loadFacts, resolveSeason } from "@/services/data";

export const metadata: Metadata = { title: "Races" };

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
        <PageHeader title="Races" />
        <Panel>
          <EmptyState
            icon={<Flag className="size-8" strokeWidth={1.25} />}
            title="No races"
            action={<ButtonLink href="/data/import">Import a save</ButtonLink>}
          />
        </Panel>
      </div>
    );
  }
  const [races, { results, qualifying }] = await Promise.all([listRaces(season.id), loadFacts({ seasonId: season.id })]);
  const winners = new Map(results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => [r.raceId, r]));
  const poles = new Map(qualifying.filter((q) => q.position === 1).map((q) => [q.raceId, q]));
  const ids = [...new Set([...winners.values(), ...poles.values()].map((r) => r.driverId))];
  const teamIds = [...new Set([...winners.values(), ...poles.values()].map((r) => r.teamId))];
  const [driverRows, teamRows] = await Promise.all([getDriversByIds(ids), getTeamsByIds(teamIds)]);
  const driversById = new Map(driverRows.map((d) => [d.id, d]));
  const teamsById = new Map(teamRows.map((t) => [t.id, t]));
  const nextId = races.find((r) => !r.race.completed)?.race.id;
  const who = (r?: { driverId: number; teamId: number }) => {
    const d = r && driversById.get(r.driverId);
    if (!r || !d) return <span className="text-fg-3">—</span>;
    return (
      <span className="flex items-center gap-2">
        <TeamSwatch color={teamsById.get(r.teamId)?.color ?? null} />
        {driverName(d)}
      </span>
    );
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {season.year} calendar <FixtureBadge kind={season.sourceKind} />
          </span>
        }
        description={season.sourceName}
        actions={<SeasonSelect value={season.id} options={all.map((s) => ({ id: s.id, label: `${s.year}, ${s.sourceName}` }))} />}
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
                <th>Pole</th>
                <th>Winner</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {races.map(({ race, circuitName }) => (
                <tr key={race.id}>
                  <td className="r num text-fg-3">{race.round}</td>
                  <td>
                    <Link href={`/races/${race.id}`} className="font-medium hover:text-accent">
                      {race.name}
                    </Link>
                  </td>
                  <td className="text-fg-2">{race.country ?? "—"}</td>
                  <td className="text-fg-2">{circuitName ?? "—"}</td>
                  <td className="num text-xs text-fg-2">{fmtDate(race.raceDate)}</td>
                  <td>{race.hasSprint ? <Badge tone="cyan">Sprint</Badge> : <span className="text-xs text-fg-3">Standard</span>}</td>
                  <td className="text-fg-2">{who(poles.get(race.id))}</td>
                  <td>{who(winners.get(race.id))}</td>
                  <td>
                    {race.completed ? <StatusBadge status="completed" /> : race.id === nextId ? <Badge tone="accent">Next</Badge> : <Badge>Scheduled</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}
