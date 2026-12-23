import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { SeasonInView } from "@/components/layout/season-in-view";
import { Garage } from "@/components/team/garage";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { teamDirectory } from "@/services/views";

export const metadata: Metadata = { title: "Constructors" };

export default function TeamsPage(props: PageProps<"/teams">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Teams searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Teams({ searchParams }: { searchParams: PageProps<"/teams">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, all: seasons } = await resolveSeason(sp.season);
  // One career at a time, the one named in the header: the same person in two careers is two drivers.
  const careers = new Set(seasons.map((s) => s.sourceId)).size;
  const every = careers > 1 && sp.career === "all";
  const all = await teamDirectory(every ? undefined : season?.sourceId);
  // A save also names teams of lower series; only those with results are constructors here.
  const rows = all.filter((r) => r.stats.raceWeekends).sort((a, b) => b.stats.points - a.stats.points || a.name.localeCompare(b.name));
  if (!rows.length) {
    return (
      <>
        <PageHeader title="Constructors" />
        <EmptyState title="No constructors with results" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  return (
    <>
      {season && <SeasonInView seasonId={season.id} />}
      <PageHeader title="Constructors" description={`${rows.length} with results. Totals cover every imported season${every ? " of each career" : ""}.`} actions={
          careers > 1 && (
            <ButtonLink href={`/teams?${new URLSearchParams({ ...(season ? { season: String(season.id) } : {}), ...(every ? {} : { career: "all" }) })}`}>{every ? "This career only" : `All ${careers} careers`}</ButtonLink>
          )
        } />
      {!every && <Garage teams={rows.map((r) => ({ id: r.id, name: r.name, color: r.color, lineup: r.lineup, points: r.stats.points }))} />}
      <StatTable
        key={every ? "all" : season?.sourceId}
        id="teams"
        level="primary"
        noun={["constructor", "constructors"]}
        pinFirst
        actions={[{ label: "Compare", href: "/compare/teams?scope=all&ids=", min: 2, max: 4 }]}
        source="A result counts for the team the driver raced for that day."
        columns={[
          { key: "name", label: "Constructor" },
          ...(every ? [{ key: "career", label: "Career", mute: true, filter: "All careers" }] : []),
          { key: "lineup", label: "Drivers, latest season", mute: true, priority: 3 },
          { key: "races", label: "Races", format: "int" },
          { key: "wins", label: "Wins", format: "int" },
          { key: "podiums", label: "Podiums", format: "int" },
          { key: "oneTwos", label: "One-twos", format: "int", priority: 2 },
          { key: "avg", label: "Average finish", format: "dec1", firstDir: "asc", priority: 2, title: "Classified finishes of both cars" },
          { key: "out", label: "Retired", format: "pct", priority: 3, title: "Share of all starts" },
          { key: "ppr", label: "Points per race", format: "dec1" },
          { key: "points", label: "Points", format: "points", strong: true },
        ]}
        rows={rows.map((r) => ({
          id: r.id,
          href: `/teams/${r.id}`,
          cells: {
            name: { v: r.name, color: r.color, badge: r.sourceKind === "dev_fixture" ? "Demo" : undefined },
            career: r.sourceName,
            lineup: r.lineup.join(", ") || null,
            races: r.stats.raceWeekends,
            wins: r.stats.wins,
            podiums: r.stats.podiums,
            oneTwos: r.stats.oneTwos,
            avg: r.stats.avgFinish,
            out: r.stats.entries ? r.stats.dnfs / r.stats.entries : null,
            ppr: r.stats.pointsPerRace,
            points: r.stats.points,
          },
        }))}
      />
    </>
  );
}
