import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Stage } from "@/components/stage/stage";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { buildChannels, joinChannels } from "@/lib/analytics";
import { careerView } from "@/lib/context";
import { driverCode, driverName } from "@/lib/format";
import { resolveSeason } from "@/services/data";
import { seasonCoverage } from "@/services/extended";
import { seasonOverview } from "@/services/views";
import { AnalysisWorkspace, type WorkspaceData } from "./workspace";

export const metadata: Metadata = { title: "Analysis" };

export default function AnalysisPage(props: PageProps<"/analysis">) {
  return (
    <Suspense fallback={<PageSkeleton bare />}>
      <Analysis searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Analysis({ searchParams }: { searchParams: PageProps<"/analysis">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole, run } = await resolveSeason(sp.season, "/analysis");
  if (!season) {
    return (
      <>
        <Stage title="Analysis" />
        <EmptyState title="Nothing to analyse yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }

  // Over a career each season is worked out by itself and the seasons follow one another.
  const [ov, coverage, seasons] = await Promise.all([seasonOverview(season, whole), whole ? null : seasonCoverage(season.id), whole ? Promise.all(run.map((s) => seasonOverview(s))) : []]);
  const set = whole ? joinChannels(seasons.map((s) => buildChannels(s.results, s.qualifying, s.stages))) : buildChannels(ov.results, ov.qualifying, ov.stages);
  const stops = whole ? seasons.flatMap((s, i) => [...new Set(s.results.filter((r) => r.session === "race").map((r) => r.round))].sort((a, b) => a - b).map((round) => ({ tick: `${String(run[i].year).slice(2)} R${round}`, name: `${run[i].year} ${s.raceList.find((r) => r.race.round === round)?.race.name ?? `round ${round}`}` }))) : null;
  const names = new Map(ov.raceList.map(({ race }) => [race.round, race.name]));
  const span = whole ? `${run[0].year} to ${run.at(-1)!.year}` : String(season.year);
  const data: WorkspaceData = {
    view: whole ? careerView(season.sourceId, true) : String(season.id),
    span,
    rounds: set.rounds,
    roundNames: stops?.map((s) => s.name) ?? set.rounds.map((r) => names.get(r) ?? `Round ${r}`),
    ticks: stops?.map((s) => s.tick) ?? set.rounds.map((r) => `R${r}`),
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
      <Stage
        title="Analysis"
        kicker={<>{whole ? span : `Season ${span}`}<span>{set.rounds.length} {set.rounds.length === 1 ? "race" : "races"}</span></>}
        description={`Up to five drivers and four measures over ${whole ? "every season, each with its own table" : "the season"}, on one cursor and one range.`}
      />
      {set.rounds.length ? (
        <AnalysisWorkspace key={data.view} data={data} />
      ) : (
        <EmptyState title="No completed rounds">Measures appear after the first race of the season.</EmptyState>
      )}
    </>
  );
}
