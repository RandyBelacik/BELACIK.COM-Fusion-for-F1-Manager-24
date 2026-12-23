import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LinkedStandings } from "@/components/analysis/linked-standings";
import { SeasonInsights } from "@/components/analysis/season-insights";
import { SeasonStrip } from "@/components/dashboard/season-strip";
import { TeamCard } from "@/components/dashboard/team-card";
import { TitleFight } from "@/components/dashboard/title-fight";
import { Welcome } from "@/components/layout/welcome";
import { CoreNotes } from "@/components/core/core-notes";
import { SeasonRing } from "@/components/core/field-figure";
import { CoreLink } from "@/components/layout/core-link";
import { PageHeader } from "@/components/layout/page-header";
import { FactLines, Podium, weekendFacts } from "@/components/race/race-summary";
import { FieldBars } from "@/components/dashboard/field-bars";
import { EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { seasonInsights } from "@/lib/analytics";
import { driverName } from "@/lib/format";
import { getRaceResults, resolveSeason } from "@/services/data";
import { seasonOverview } from "@/services/views";

export const metadata: Metadata = { title: "Championship overview" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  await connection();
  const { season } = await resolveSeason((await searchParams).season);
  if (!season) return <Welcome />;

  const ov = await seasonOverview(season);
  const latest = ov.completed.at(-1);
  const last = latest ? await getRaceResults(latest.race.id) : null;
  const next = ov.raceList.find((r) => !r.race.completed);
  const people = new Map(ov.driverTable.map((d) => [d.key, { name: driverName(d.driver), lastName: ov.short.get(d.key)!, color: d.team?.color ?? null }]));
  const insights = seasonInsights(ov.results, ov.qualifying, ov.stages);
  const rows = ov.rowsOf("driver");
  const [leader, second] = rows;
  const title = ov.title.drivers;

  const left = season.totalRaces - ov.completed.length;

  return (
    <div>
      <PageHeader
        title={`${season.year} championship`}
        description={!latest ? `${season.totalRaces} rounds scheduled, none run yet` : `After round ${latest.race.round} of ${season.totalRaces}, ${latest.race.name}`}
        field={<SeasonRing ov={ov} year={season.year} />}
        actions={<CoreLink season={season.id} label="Enter the Core" />}
        meta={[
          { label: "Can still win the title", value: title && title.champion == null && left > 0 ? `${title.alive.size} drivers` : null },
          {
            label: next?.race.hasSprint ? "Next, a sprint weekend" : "Next",
            value: next && (
              <Link href={`/races/${next.race.id}`} className="hover:text-accent">
                {next.race.name}
              </Link>
            ),
          },
        ]}
      />
      <SeasonStrip ov={ov} />
      {leader && second && (
        <div className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <TitleFight leader={leader} second={second} available={title?.available ?? null} remaining={left} swing={title?.swingPerRound ?? null} decided={title?.champion != null} />
            <FieldBars ov={ov} seasonId={season.id} />
          </div>
          <TeamCard ov={ov} seasonId={season.id} hasCars={ov.snapshot != null} />
        </div>
      )}
      {latest && <div className="mb-6"><CoreNotes career={season.sourceId} season={season.id} /></div>}
      <Panel
        level="primary"
        title="Drivers' championship"
        actions={
          <Link href={`/seasons/${season.id}`} className="link text-xs">
            Season detail
          </Link>
        }
        source="Calculated from every stored result, sprints included. Ties are broken by countback."
        flush
      >
        <LinkedStandings key={season.id} rows={rows} rounds={ov.rounds} kind="driver" title={`Drivers' championship ${season.year}`} limit={10} />
      </Panel>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Panel
          title={latest ? `Round ${latest.race.round}, ${latest.race.name}` : "Last round"}
          flush
          actions={
            latest && (
              <Link href={`/races/${latest.race.id}`} className="link text-xs">
                Race weekend
              </Link>
            )
          }
        >
          {last ? (
            <>
              <Podium rows={last.results.filter((r) => r.result.session === "race")} />
              <FactLines items={weekendFacts(last)} />
            </>
          ) : (
            <EmptyState title="No race completed yet" />
          )}
        </Panel>
        <Panel
          title="Worth a look"
          flush
          actions={
            <Link href={`/analysis?season=${season.id}`} className="link text-xs">
              Analysis workspace
            </Link>
          }
        >
          <SeasonInsights insights={insights} people={people} seasonId={season.id} leaderId={leader?.key} />
        </Panel>
      </div>
    </div>
  );
}
