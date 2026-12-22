import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { buildChannels } from "@/lib/analytics";
import { driverCode, driverName } from "@/lib/format";
import { resolveSeason } from "@/services/data";
import { seasonCoverage } from "@/services/extended";
import { seasonOverview } from "@/services/views";
import { AnalysisWorkspace, type WorkspaceData } from "./workspace";

export const metadata: Metadata = { title: "Analysis" };

export default function AnalysisPage(props: PageProps<"/analysis">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Analysis searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Analysis({ searchParams }: { searchParams: PageProps<"/analysis">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season } = await resolveSeason(sp.season);
  if (!season) {
    return (
      <>
        <PageHeader title="Analysis" />
        <EmptyState title="Nothing to analyse yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }

  const [ov, coverage] = await Promise.all([seasonOverview(season), seasonCoverage(season.id)]);
  const set = buildChannels(ov.results, ov.qualifying, ov.stages);
  const names = new Map(ov.raceList.map(({ race }) => [race.round, race.name]));
  const data: WorkspaceData = {
    seasonId: season.id,
    year: season.year,
    rounds: set.rounds,
    roundNames: set.rounds.map((r) => names.get(r) ?? `Round ${r}`),
    drivers: ov.driverTable.map((d) => ({
      id: d.key,
      code: driverCode(d.driver),
      name: driverName(d.driver),
      lastName: d.driver.lastName,
      teamId: d.team?.id ?? null,
      team: d.team?.name ?? null,
      color: d.team?.color ?? null,
      position: d.position,
    })),
    channels: set.channels,
    events: set.events,
    coverage,
  };

  return (
    <>
      <PageHeader title={`${season.year} analysis`} description="Up to five drivers and four measures over the season, on one cursor and one range." />
      {set.rounds.length ? (
        <AnalysisWorkspace key={season.id} data={data} />
      ) : (
        <EmptyState title="No completed rounds">Measures appear after the first race of the season.</EmptyState>
      )}
    </>
  );
}
