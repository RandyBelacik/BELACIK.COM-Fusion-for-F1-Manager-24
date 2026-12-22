import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DatabaseZap, Upload } from "lucide-react";
import { LinkedStandings } from "@/components/analysis/linked-standings";
import { SeasonInsights } from "@/components/analysis/season-insights";
import { PageHeader } from "@/components/layout/page-header";
import { FactLines, Podium, weekendFacts } from "@/components/race/race-summary";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, buttonClass, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { seasonInsights } from "@/lib/analytics";
import { driverName, fmtPoints, fmtSigned } from "@/lib/format";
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
  const [leader, second] = ov.driverTable;
  const title = ov.title.drivers;
  const teamLeader = ov.teamTable[0]?.points ?? 0;

  return (
    <div>
      <PageHeader
        title={`${season.year} championship`}
        description={
          !latest
            ? `${season.totalRaces} rounds scheduled, none run yet`
            : [
                `After round ${latest.race.round} of ${season.totalRaces}`,
                title && (title.champion != null ? `${ov.short.get(title.champion)} is champion` : `${fmtPoints(title.available)} points left, ${title.alive.size} drivers can still win`),
              ]
                .filter(Boolean)
                .join(". ")
        }
        meta={[
          {
            label: "Next",
            value: next && (
              <Link href={`/races/${next.race.id}`} className="link">
                R{next.race.round} {next.race.name}
                {next.race.hasSprint ? ", sprint weekend" : ""}
              </Link>
            ),
          },
        ]}
      />
      <Panel
        level="primary"
        title="Drivers' championship"
        actions={
          <Link href={`/seasons/${season.id}`} className="link text-xs">
            Season detail
          </Link>
        }
        source={
          title?.swingPerRound != null && leader && second
            ? `Calculated from every stored result. ${ov.short.get(second.key)} has to gain ${title.swingPerRound.toFixed(1)} points per remaining round on ${ov.short.get(leader.key)} to pass.`
            : "Calculated from every stored result, sprints included. Ties are broken by countback."
        }
        flush
      >
        <LinkedStandings key={season.id} rows={ov.rowsOf("driver")} rounds={ov.rounds} kind="driver" exportName={`drivers-${season.year}`} limit={12} />
      </Panel>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <StatTable
          id="overview-constructors"
          title="Constructors' championship"
          headActions={
            <Link href={`/seasons/${season.id}?tab=constructors`} className="link text-xs">
              Detail
            </Link>
          }
          noun={["constructor", "constructors"]}
          columns={[
            { key: "pos", label: "Pos", format: "pos" },
            { key: "name", label: "Constructor" },
            { key: "wins", label: "Wins", format: "int", priority: 3, mute: true },
            { key: "gap", label: "Gap", format: "signed", mute: true, firstDir: "desc" },
            { key: "points", label: "Pts", format: "points", strong: true },
          ]}
          rows={ov.teamTable.map((t) => ({
            id: t.key,
            href: `/teams/${t.key}`,
            cells: {
              name: { v: t.team.name, color: t.team.color, badge: t.key === ov.playerTeamId ? "Yours" : undefined },
              pos: t.position,
              wins: t.wins,
              gap: t.points === teamLeader ? null : { v: t.points - teamLeader, t: fmtSigned(t.points - teamLeader, Number.isInteger(t.points - teamLeader) ? 0 : 1) },
              points: t.points,
            },
          }))}
        />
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
          className="lg:max-xl:col-span-2"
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
