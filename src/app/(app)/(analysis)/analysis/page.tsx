import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Activity } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { buildChannels } from "@/lib/analytics";
import { driverCode, driverName, seasonOptions } from "@/lib/format";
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
  const { season, all } = await resolveSeason(sp.season);
  if (!season) {
    return (
      <div className="space-y-4">
        <PageHeader icon={<Activity strokeWidth={1.75} />} title="Analysis workspace" />
        <Panel>
          <EmptyState icon={<Activity />} title="Nothing to analyse yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>}>
            The workspace plots round-by-round parameters of a season once it has results.
          </EmptyState>
        </Panel>
      </div>
    );
  }

  const [ov, coverage] = await Promise.all([seasonOverview(season.id), seasonCoverage(season.id)]);
  const set = buildChannels(ov.results, ov.qualifying);
  const data: WorkspaceData = {
    seasonId: season.id,
    year: season.year,
    rounds: set.rounds,
    roundNames: set.rounds.map((r) => ov.roundNames.get(r) ?? `Round ${r}`),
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
    <div className="space-y-4">
      <PageHeader
        icon={<Activity strokeWidth={1.75} />}
        eyebrow={
          <span className="inline-flex items-center gap-2">
            {season.sourceKind === "dev_fixture" ? <FixtureBadge kind={season.sourceKind} /> : season.sourceName}
          </span>
        }
        title={`${season.year} analysis workspace`}
        description="Pick drivers and parameters; every panel shares one cursor and one zoom range."
        actions={<SeasonSelect value={season.id} options={seasonOptions(all)} />}
        meta={[
          { label: "Rounds with results", value: `${set.rounds.length} of ${season.totalRaces}` },
          { label: "Qualifying lap times", value: `${coverage.qualiLaps} of ${coverage.completed} rounds` },
          { label: "Drivers", value: String(data.drivers.length) },
        ]}
      />
      {set.rounds.length ? (
        <AnalysisWorkspace key={season.id} data={data} />
      ) : (
        <Panel>
          <EmptyState icon={<Activity />} title="No completed rounds">
            Parameters appear once the season&apos;s first race has results.
          </EmptyState>
        </Panel>
      )}
    </div>
  );
}
