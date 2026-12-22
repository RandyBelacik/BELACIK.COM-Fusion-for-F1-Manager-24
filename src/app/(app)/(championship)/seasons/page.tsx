import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { constructorStandings, driverStandings, effectiveNumber } from "@/lib/analytics";
import { driverName } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listSeasons, loadFacts } from "@/services/data";
import { latestTeamOf } from "@/services/views";

export const metadata: Metadata = { title: "Seasons" };

export default function SeasonsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Seasons />
    </Suspense>
  );
}

async function Seasons() {
  await connection();
  const seasons = await listSeasons();
  if (!seasons.length) {
    return (
      <>
        <PageHeader title="Seasons" />
        <EmptyState title="No seasons" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  const careers = new Set(seasons.map((s) => s.sourceId)).size;
  const rows = await Promise.all(
    seasons.map(async (s) => {
      const { results } = await loadFacts({ seasonId: s.id });
      const [first, second] = driverStandings(results);
      const [team] = constructorStandings(results);
      const wins = driverStandings(results).map((d) => d.wins);
      const leaderTeam = first ? latestTeamOf(first.key, results) : undefined;
      const [people, teams] = await Promise.all([getDriversByIds([first?.key, second?.key].filter((x) => x != null)), getTeamsByIds([team?.key, leaderTeam].filter((x) => x != null))]);
      const name = (id?: number) => {
        const d = people.find((p) => p.id === id);
        return d ? driverName(d) : null;
      };
      const t = teams.find((x) => x.id === team?.key);
      return {
        id: s.id,
        href: `/seasons/${s.id}`,
        cells: {
          year: { v: s.year, badge: s.sourceKind === "dev_fixture" ? "Demo" : undefined },
          career: s.sourceName,
          rounds: { v: s.completedRaces, t: `${s.completedRaces} of ${s.totalRaces}` },
          champion: first ? { v: name(first.key), color: teams.find((x) => x.id === leaderTeam)?.color, href: `/drivers/${first.key}?season=${s.id}`, sub: s.completedRaces < s.totalRaces ? "leads" : undefined } : null,
          points: first?.points ?? null,
          second: name(second?.key),
          margin: first && second ? first.points - second.points : null,
          team: t ? { v: t.name, color: t.color, href: `/teams/${t.id}?season=${s.id}` } : null,
          winners: wins.filter((w) => w > 0).length || null,
          balance: effectiveNumber(wins),
        },
      };
    }),
  );
  return (
    <>
      <PageHeader title="Seasons" description={`${seasons.length} imported`} />
      <StatTable
        id="seasons"
        level="primary"
        noun={["season", "seasons"]}
        columns={[
          { key: "year", label: "Season", strong: true },
          ...(careers > 1 ? [{ key: "career", label: "Career", filter: "All careers", mute: true }] : []),
          { key: "rounds", label: "Rounds", align: "right", mute: true },
          { key: "champion", label: "Drivers' champion" },
          { key: "points", label: "Points", format: "points" },
          { key: "margin", label: "Margin", format: "points", title: "Points ahead of second place", priority: 2 },
          { key: "second", label: "Second", mute: true, priority: 2 },
          { key: "team", label: "Constructors' champion" },
          { key: "winners", label: "Winners", format: "int", title: "Different race winners", priority: 3 },
          { key: "balance", label: "Balance of wins", format: "dec1", title: "Number of equal winners that would give the same spread of wins: 1 divided by the sum of squared win shares", priority: 3 },
        ]}
        rows={rows}
        source="Champions are calculated from every stored result, sprints included. Seasons before the first import are complete because the game keeps their race results."
      />
    </>
  );
}
