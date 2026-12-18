import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarRange } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { constructorStandings, driverStandings } from "@/lib/analytics";
import { driverName, fmtPoints } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listSeasons, loadFacts } from "@/services/data";
import { latestTeamOf } from "@/services/views";

export const metadata: Metadata = { title: "Seasons" };

export default function SeasonsPage() {
  return (
    <div className="space-y-4">
      <PageHeader icon={<CalendarRange strokeWidth={1.75} />} title="Seasons" description="Every imported season, newest first. Open one for standings, the results grid and the calendar." />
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
  const cards = await Promise.all(
    seasons.map(async (s) => {
      const { results } = await loadFacts({ seasonId: s.id });
      const [d1, d2] = driverStandings(results);
      const [t1] = constructorStandings(results);
      const [drivers, teams] = await Promise.all([getDriversByIds([d1?.key, d2?.key].filter((x): x is number => x != null)), getTeamsByIds(t1 ? [t1.key] : [])]);
      const winners = new Set(results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => r.driverId)).size;
      const leaderTeam = d1 ? latestTeamOf(d1.key, results) : undefined;
      const [leaderTeamRow] = leaderTeam ? await getTeamsByIds([leaderTeam]) : [];
      return { s, d1, d2, t1, drivers, team: teams[0], winners, leaderTeamRow };
    }),
  );
  return (
    <div className="panel overflow-x-auto">
      <table className="table-data">
        <thead>
          <tr>
            <th>Season</th>
            <th>Career</th>
            <th>Status</th>
            <th className="r">Rounds</th>
            <th>Champion or leader</th>
            <th className="r">Points</th>
            <th>Second</th>
            <th>Constructors</th>
            <th className="r">Winners</th>
          </tr>
        </thead>
        <tbody>
          {cards.map(({ s, d1, d2, drivers, team, winners, leaderTeamRow }) => {
            const leader = d1 && drivers.find((d) => d.id === d1.key);
            const runner = d2 && drivers.find((d) => d.id === d2.key);
            return (
              <tr key={s.id}>
                <td>
                  <Link href={`/seasons/${s.id}`} className="num font-semibold text-accent hover:underline">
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
                <td className="r num">
                  {s.completedRaces}/{s.totalRaces}
                </td>
                <td>
                  <span className="flex items-center gap-2 font-medium">
                    <TeamSwatch color={leaderTeamRow?.color ?? null} />
                    {leader ? driverName(leader) : "—"}
                  </span>
                </td>
                <td className="r num">{d1 ? fmtPoints(d1.points) : "—"}</td>
                <td>{runner ? runner.lastName : "—"}</td>
                <td>{team?.name ?? "—"}</td>
                <td className="r num">{winners || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
