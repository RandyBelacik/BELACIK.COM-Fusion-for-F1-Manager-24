import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DatabaseZap, Upload } from "lucide-react";
import { LinkedStandings } from "@/components/analysis/linked-standings";
import { SeasonInsights } from "@/components/analysis/season-insights";
import { SeasonStrip } from "@/components/dashboard/season-strip";
import { TeamCard } from "@/components/dashboard/team-card";
import { TitleFight } from "@/components/dashboard/title-fight";
import { PageHeader } from "@/components/layout/page-header";
import { FactLines, Podium, weekendFacts } from "@/components/race/race-summary";
import { FieldBars } from "@/components/dashboard/field-bars";
import { ButtonLink, buttonClass, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { seasonInsights } from "@/lib/analytics";
import { driverName } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { getRaceResults, resolveSeason } from "@/services/data";
import { seasonOverview } from "@/services/views";
import { loadFixtureAction } from "../../data/actions";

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

function Welcome() {
  const enabled = webMutationsEnabled();
  return (
    <section className="max-w-2xl py-6">
      <h1 className="display text-[28px] font-extrabold leading-8">No career in this workspace yet</h1>
      <p className="mt-2 text-[13px] leading-5 text-fg-2">
        Import an F1 Manager 24 save to see its championships, race weekends, cars and finances. The file is read in your browser; only the extracted career
        data is stored, in a workspace only you can open.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <ButtonLink href="/data/import" variant="primary" className="h-9 px-4">
          <Upload className="size-4" strokeWidth={1.75} /> Import a save
        </ButtonLink>
        {enabled && (
          <form action={loadFixtureAction}>
            <button className={`${buttonClass("secondary")} h-9 px-4`}>
              <DatabaseZap className="size-4" strokeWidth={1.75} /> Load the demo career
            </button>
          </form>
        )}
        <ButtonLink href="/docs" variant="ghost" className="h-9">
          How it works
        </ButtonLink>
      </div>
      <p className="mt-3 text-xs text-fg-3">
        {enabled ? "The demo career is fictional and labelled as such on every page." : "Imports are temporarily disabled on this deployment."}
      </p>
    </section>
  );
}
