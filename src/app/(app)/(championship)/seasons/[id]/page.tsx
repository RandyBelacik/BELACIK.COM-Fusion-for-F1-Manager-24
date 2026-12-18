import type { Metadata } from "next";
import { RecordVisit } from "@/components/layout/record-visit";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { PageHeader } from "@/components/layout/page-header";
import { ResultsMatrix } from "@/components/tables/results-matrix";
import { ConstructorStandingsTable } from "@/components/tables/standings";
import { LinkedStandings } from "@/components/analysis/linked-standings";
import { Badge, FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { EmptyState, Explain, PageSkeleton, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Stat, StatStrip } from "@/components/ui/stat";
import { driverCode, driverName, fmtDate } from "@/lib/format";
import { listSeasons } from "@/services/data";
import { seasonOverview } from "@/services/views";
import { CalendarRange } from "lucide-react";

export const metadata: Metadata = { title: "Season" };

export default function SeasonPage(props: PageProps<"/seasons/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Season params={props.params} />
    </Suspense>
  );
}

async function Season({ params }: { params: PageProps<"/seasons/[id]">["params"] }) {
  await connection();
  const id = Number((await params).id);
  const season = (await listSeasons()).find((s) => s.id === id);
  if (!season) notFound();
  const ov = await seasonOverview(id);
  const winners = new Map<number, { driverId: number; teamId: number }>();
  for (const r of ov.results) if (r.session === "race" && r.finishPosition === 1) winners.set(r.raceId, { driverId: r.driverId, teamId: r.teamId });
  const poles = new Map<number, number>();
  for (const q of ov.qualifying) if (q.position === 1) poles.set(q.raceId, q.driverId);

  return (
    <div className="space-y-4">
      <RecordVisit kind="season" label={`${season.year} season`} detail={season.sourceName} href={`/seasons/${id}`} />
      <PageHeader icon={<CalendarRange strokeWidth={1.75} />}
        eyebrow="Season"
        title={
          <span className="flex items-center gap-2">
            {season.year} <FixtureBadge kind={season.sourceKind} /> <StatusBadge status={season.status} />
          </span>
        }
        meta={[{ label: "Career", value: season.sourceKind === "dev_fixture" ? null : season.sourceName }]}
      />
      <StatStrip cols={5}>
        <Stat label="Rounds completed" value={`${season.completedRaces}/${season.totalRaces}`} />
        <Stat label="Sprint weekends" value={ov.raceList.filter((r) => r.race.hasSprint).length} />
        <Stat label="Different winners" value={new Set([...winners.values()].map((w) => w.driverId)).size} />
        <Stat label="Different pole sitters" value={new Set(poles.values()).size} />
        <Stat label="Drivers classified" value={ov.driverTable.length} hint="with at least one result" />
      </StatStrip>

      <Panel title="Drivers' championship" subtitle="Standings and points progression, linked" flush>
        <LinkedStandings
          rounds={ov.prog.rounds}
          rows={ov.driverTable.map((d) => ({
            key: d.key,
            position: d.position,
            code: driverCode(d.driver),
            name: driverName(d.driver),
            lastName: d.driver.lastName,
            teamName: d.team?.name ?? null,
            teamColor: d.team?.color ?? null,
            teamsCount: d.teamsCount,
            wins: d.wins,
            podiums: d.podiums,
            avgFinish: d.stats.avgFinish,
            points: d.points,
            movement: d.movement,
            cumulative: ov.prog.series.find((s) => s.key === d.key)?.cumulative ?? [],
          }))}
        />
        <div className="border-t border-line px-4 pb-3">
          <Explain>
            +/− is the change of position since the previous round. Points include sprint races. Ties are broken by countback (most wins, then most 2nd places, …). Average finish counts classified main-race finishes
            only. Team shown is the most recent one; ×2 marks drivers who raced for two teams.
          </Explain>
        </div>
      </Panel>

      <div id="constructors" className="grid scroll-mt-4 gap-4 xl:grid-cols-2">
        <Panel title="Constructors' standings" flush>
          <ConstructorStandingsTable rows={ov.teamTable} />
        </Panel>
        <Panel title="Constructors' points progression">
          {ov.teamProg.rounds.length ? (
            <ProgressionChart
              height={400}
              ariaLabel="Constructors' cumulative points by round"
              rounds={ov.teamProg.rounds}
              series={ov.teamTable.map((t) => ({
                name: t.team.name,
                color: t.team.color,
                values: ov.teamProg.series.find((s) => s.key === t.key)?.cumulative ?? [],
              }))}
            />
          ) : (
            <EmptyState title="No completed rounds" />
          )}
        </Panel>
      </div>

      {ov.completed.length > 0 && (
        <div id="results" className="scroll-mt-20">
          <Panel title="Results by round" subtitle="Main-race result of every driver in every round" flush>
            <ResultsMatrix
              rows={ov.driverTable}
              races={ov.raceList.map(({ race }) => ({ id: race.id, round: race.round, name: race.name, completed: race.completed, hasSprint: race.hasSprint }))}
              results={ov.results}
              qualifying={ov.qualifying}
            />
          </Panel>
        </div>
      )}

      <Panel title="Calendar" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th className="r">Rd</th>
                <th>Grand Prix</th>
                <th>Circuit</th>
                <th>Date</th>
                <th>Format</th>
                <th>Pole</th>
                <th>Winner</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {ov.raceList.map(({ race, circuitName }) => {
                const w = winners.get(race.id);
                const wd = w ? ov.driversById.get(w.driverId) : undefined;
                const pd = poles.has(race.id) ? ov.driversById.get(poles.get(race.id)!) : undefined;
                return (
                  <tr key={race.id}>
                    <td className="r num text-fg-3">{race.round}</td>
                    <td>
                      <Link href={`/races/${race.id}`} className="font-medium hover:text-accent">
                        {race.name}
                      </Link>
                    </td>
                    <td className="text-fg-2">{circuitName ?? "—"}</td>
                    <td className="num text-xs text-fg-2">{fmtDate(race.raceDate)}</td>
                    <td>{race.hasSprint ? <Badge tone="cyan">Sprint</Badge> : <span className="text-xs text-fg-3">Standard</span>}</td>
                    <td className="text-fg-2">{pd ? driverName(pd) : "—"}</td>
                    <td>
                      {wd && w ? (
                        <span className="flex items-center gap-2">
                          <TeamSwatch color={ov.teamsById.get(w.teamId)?.color ?? null} />
                          {driverName(wd)}
                        </span>
                      ) : (
                        <span className="text-fg-3">—</span>
                      )}
                    </td>
                    <td className="text-fg-2">{race.completed ? <span className="sr-only">Completed</span> : "Scheduled"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}
