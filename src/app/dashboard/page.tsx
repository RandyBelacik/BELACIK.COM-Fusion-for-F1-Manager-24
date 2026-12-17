import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DatabaseZap, Upload } from "lucide-react";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { PageHeader } from "@/components/layout/page-header";
import { ConstructorStandingsTable, DriverStandingsTable } from "@/components/tables/standings";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, PositionCell, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { Stat, StatStrip } from "@/components/ui/stat";
import { driverName, fmtDate, fmtPoints } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { getRaceResults, resolveSeason } from "@/services/data";
import { seasonOverview } from "@/services/views";
import { loadFixtureAction } from "../data/actions";

export const metadata: Metadata = { title: "Overview" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, all } = await resolveSeason(sp.season);

  if (!season) {
    return (
      <div className="space-y-5">
        <PageHeader title="Overview" />
        <Panel>
          <EmptyState icon={<DatabaseZap className="size-8" strokeWidth={1.25} />} title="No career imported yet">
            <p>Import an F1 Manager 24 save to see the standings, results and head-to-heads of your career. Your imports are visible only to you.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <ButtonLink href="/data/import" variant="primary">
                <Upload className="size-4" /> Import a save
              </ButtonLink>
              {webMutationsEnabled() && (
                <form action={loadFixtureAction}>
                  <button className="inline-flex h-8 items-center gap-1.5 rounded border border-line-strong bg-elevated px-3 text-[13px] font-medium hover:border-fg-3">
                    Try with demo data
                  </button>
                </form>
              )}
            </div>
            <p className="mt-3 text-xs text-fg-3">
              {webMutationsEnabled()
                ? "The demo is a fictional championship, labelled as such."
                : "Imports are temporarily disabled on this deployment."}
            </p>
          </EmptyState>
        </Panel>
      </div>
    );
  }

  const ov = await seasonOverview(season.id);
  const latest = ov.completed.at(-1);
  const latestResults = latest ? await getRaceResults(latest.race.id) : undefined;
  const podium = latestResults?.results.filter((r) => r.result.session === "race" && r.result.finishPosition != null && r.result.finishPosition <= 3) ?? [];
  const top = ov.driverTable.slice(0, 6);
  const leader = ov.driverTable[0];
  const second = ov.driverTable[1];

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {season.year} Championship <FixtureBadge kind={season.sourceKind} />
          </span>
        }
        eyebrow="Overview"
        meta={[
          { label: "Career", value: season.sourceName },
          { label: "Rounds", value: `${season.completedRaces} of ${season.totalRaces} completed` },
        ]}
        actions={<SeasonSelect value={season.id} options={all.map((s) => ({ id: s.id, label: `${s.year}, ${s.sourceName}` }))} />}
      />

      <StatStrip cols={4}>
        <Stat label="Championship leader" value={leader ? leader.driver.lastName : "—"} hint={leader ? `${fmtPoints(leader.points)} pts` : "No results yet"} />
        <Stat label="Lead" value={leader && second ? fmtPoints(Math.round((leader.points - second.points) * 10) / 10) : "—"} unit={leader && second ? "pts" : undefined} hint={second ? `over ${second.driver.lastName}` : undefined} />
        <Stat label="Rounds completed" value={`${season.completedRaces}/${season.totalRaces}`} hint={season.status === "completed" ? "Season complete" : "Season in progress"} />
        <Stat label="Different winners" value={new Set(ov.results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => r.driverId)).size} hint={`${season.completedRaces} race${season.completedRaces === 1 ? "" : "s"}`} />
      </StatStrip>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Championship progression"
          subtitle="Cumulative points after each round, top 6"
          className="xl:col-span-2"
          actions={<Link href={`/seasons/${season.id}`} className="link text-xs font-medium">Season detail</Link>}
        >
          {ov.prog.rounds.length ? (
            <ProgressionChart
              ariaLabel="Cumulative points of the top six drivers by round"
              rounds={ov.prog.rounds}
              series={top.map((d) => ({ name: d.driver.lastName, color: d.team?.color, values: ov.prog.series.find((s) => s.key === d.key)?.cumulative ?? [] }))}
            />
          ) : (
            <EmptyState title="No completed rounds">Progression appears once the first race has results.</EmptyState>
          )}
        </Panel>
        <Panel
          title={latest ? `Latest result, round ${latest.race.round}` : "Latest result"}
          subtitle={latest ? `${latest.race.name}, ${fmtDate(latest.race.raceDate)}` : undefined}
          actions={latest && <Link href={`/races/${latest.race.id}`} className="link text-xs font-medium">Full result</Link>}
          flush
        >
          {podium.length ? (
            <ol className="divide-y divide-line">
              {podium.map(({ result, driver, team }) => (
                <li key={result.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-5 text-center text-base">
                    <PositionCell position={result.finishPosition} />
                  </span>
                  <TeamSwatch color={team.color} className="h-8" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/drivers/${driver.id}`} className="block truncate text-sm font-medium hover:text-accent">
                      {driverName(driver)}
                    </Link>
                    <div className="truncate text-xs text-fg-3">{team.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="num text-sm">{fmtPoints(result.points)}</div>
                    <div className="text-[10px] text-fg-3">pts, grid {result.gridPosition ?? "—"}</div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title="No race completed yet" />
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Drivers' championship" subtitle="Top 10" flush actions={<Link href={`/seasons/${season.id}`} className="link text-xs font-medium">All drivers</Link>}>
          <DriverStandingsTable rows={ov.driverTable} limit={10} compact />
        </Panel>
        <Panel title="Constructors' championship" flush actions={<Link href={`/seasons/${season.id}#constructors`} className="link text-xs font-medium">Detail</Link>}>
          <ConstructorStandingsTable rows={ov.teamTable} compact />
        </Panel>
      </div>

    </div>
  );
}
