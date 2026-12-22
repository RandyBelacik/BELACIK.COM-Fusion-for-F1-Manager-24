import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { SeasonInView } from "@/components/layout/season-in-view";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { driverDirectory } from "@/services/views";

export const metadata: Metadata = { title: "Drivers" };

export default function DriversPage(props: PageProps<"/drivers">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Drivers searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Drivers({ searchParams }: { searchParams: PageProps<"/drivers">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, all: seasons } = await resolveSeason(sp.season);
  // One career at a time, the one named in the header: the same person in two careers is two drivers.
  const careers = new Set(seasons.map((s) => s.sourceId)).size;
  const every = careers > 1 && sp.career === "all";
  const rows = (await driverDirectory(every ? undefined : season?.sourceId)).sort((a, b) => b.stats.points - a.stats.points || a.lastName.localeCompare(b.lastName));
  if (!rows.length) {
    return (
      <>
        <PageHeader title="Drivers" />
        <EmptyState title="No drivers" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  const raced = rows.filter((r) => r.stats.starts).length;
  return (
    <>
      {season && <SeasonInView seasonId={season.id} />}
      <PageHeader
        title="Drivers"
        description={`${raced} with at least one start, ${rows.length} in total. Totals cover every imported season${every ? " of each career" : ""}.`}
        actions={
          careers > 1 && (
            <ButtonLink href={`/drivers?${new URLSearchParams({ ...(season ? { season: String(season.id) } : {}), ...(every ? {} : { career: "all" }) })}`}>{every ? "This career only" : `All ${careers} careers`}</ButtonLink>
          )
        }
      />
      <StatTable
        key={every ? "all" : season?.sourceId}
        id={every ? "drivers-all" : "drivers"}
        level="primary"
        noun={["driver", "drivers"]}
        search="Find a driver, constructor or nationality"
        pinFirst
        toggles={[{ column: "starts", label: "Only with starts", defaultOn: raced > 0 }]}
        actions={[
          { label: "Compare", href: "/compare/drivers?scope=all&ids=", min: 2, max: 4 },
          { label: "Open in analysis", href: "/analysis?d=", max: 4 },
        ]}
        columns={[
          { key: "name", label: "Driver" },
          { key: "number", label: "No.", format: "int", mute: true, firstDir: "asc", priority: 3 },
          { key: "team", label: "Last constructor", mute: true, filter: "All constructors", priority: 2 },
          { key: "nationality", label: "Nationality", mute: true, hidden: true },
          ...(every ? [{ key: "career", label: "Career", mute: true, filter: "All careers" }] : []),
          { key: "seasons", label: "Seasons", align: "right", mute: true, priority: 3, hidden: every },
          { key: "starts", label: "Starts", format: "int" },
          { key: "wins", label: "Wins", format: "int" },
          { key: "podiums", label: "Podiums", format: "int" },
          { key: "poles", label: "Poles", format: "int", priority: 2, title: "Empty unless qualifying is stored for every race the driver took part in; the game deletes past seasons" },
          { key: "p1", label: "Started P1", format: "int", priority: 3, title: "Grid position 1, stored for every season" },
          { key: "avg", label: "Average finish", format: "dec1", firstDir: "asc", priority: 2, title: "Classified finishes" },
          { key: "out", label: "Retired", format: "pct", priority: 3, title: "Share of starts" },
          { key: "pps", label: "Race points per start", format: "dec1", priority: 3, hidden: every },
          { key: "points", label: "Points", format: "points", strong: true },
        ]}
        rows={rows.map((r) => ({
          id: r.id,
          href: `/drivers/${r.id}`,
          cells: {
            name: { v: r.name, color: r.teamColor, badge: r.sourceKind === "dev_fixture" ? "Demo" : undefined },
            number: r.number,
            team: r.teamName,
            nationality: r.nationality,
            career: r.sourceName,
            seasons: r.seasons.length ? { v: r.seasons.length, title: r.seasons.join(", ") } : null,
            starts: r.stats.starts,
            wins: r.stats.wins,
            podiums: r.stats.podiums,
            poles: r.stats.starts ? r.stats.poles : null,
            p1: r.stats.startsFromP1,
            avg: r.stats.avgFinish,
            out: r.stats.dnfRate,
            pps: r.stats.pointsPerStart,
            points: r.stats.points,
          },
        }))}
      />
    </>
  );
}
