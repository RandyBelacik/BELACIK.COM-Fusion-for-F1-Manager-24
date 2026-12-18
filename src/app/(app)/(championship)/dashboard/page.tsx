import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DatabaseZap, Flag, Upload } from "lucide-react";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { ConstructorStandingsTable, DriverStandingsTable } from "@/components/tables/standings";
import { Podium, RaceFacts } from "@/components/race/race-summary";
import { ButtonLink, buttonClass, EmptyState, PageSkeleton, TeamSwatch } from "@/components/ui/misc";
import { Sparkline, Stat, StatStrip } from "@/components/ui/stat";
import { Panel } from "@/components/ui/panel";
import { PageHeader } from "@/components/layout/page-header";
import { SeasonSelect } from "@/components/ui/season-select";
import { poleConversion, recentForm, seasonInsights, titleFight } from "@/lib/analytics";
import { driverName, fmtDate, fmtPoints, seasonOptions } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { getRaceResults, resolveSeason } from "@/services/data";
import { seasonOverview } from "@/services/views";
import { seasonCoverage } from "@/services/extended";
import { CoveragePanel } from "@/components/analysis/coverage";
import { SeasonInsights } from "@/components/analysis/season-insights";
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
  const sp = await searchParams;
  const { season, all } = await resolveSeason(sp.season);
  if (!season) return <Welcome />;

  const [ov, coverage] = await Promise.all([seasonOverview(season.id), seasonCoverage(season.id)]);
  const insights = seasonInsights(ov.results, ov.qualifying);
  const people = new Map(ov.driverTable.map((d) => [d.key, { id: d.key, name: driverName(d.driver), lastName: d.driver.lastName, color: d.team?.color ?? null }]));
  const latest = ov.completed.at(-1);
  const latestResults = latest ? await getRaceResults(latest.race.id) : undefined;
  const podium = latestResults?.results.filter((r) => r.result.session === "race" && r.result.finishPosition != null && r.result.finishPosition <= 3) ?? [];
  const leader = ov.driverTable[0];
  const second = ov.driverTable[1];
  const remaining = ov.raceList.filter((r) => !r.race.completed);
  const next = remaining[0];
  const fight = titleFight(
    ov.driverTable,
    ov.results,
    remaining.map((r) => ({ hasSprint: r.race.hasSprint })),
    season.status === "completed",
  );
  const winners = [...new Set(ov.results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => r.driverId))];
  const conversion = poleConversion(ov.results, ov.qualifying);
  const teamLeader = ov.teamTable[0];
  const teamSecond = ov.teamTable[1];
  const progress = season.totalRaces ? season.completedRaces / season.totalRaces : 0;
  const lead = leader && second ? Math.round((leader.points - second.points) * 10) / 10 : null;
  // The leader's margin over second place after each round (from the cumulative points of every driver).
  const leadByRound = ov.prog.rounds.map((_, i) => {
    const [a = 0, b = 0] = ov.prog.series.map((s) => s.cumulative[i]).sort((x, y) => y - x);
    return Math.round((a - b) * 10) / 10;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${season.year} championship`}
        description={
          latest ? `After round ${latest.race.round} of ${season.totalRaces}, the ${latest.race.name}.` : `${season.totalRaces} rounds scheduled, none completed yet.`
        }
        meta={[
          {
            label: "Rounds run",
            value: (
              <span className="flex items-center gap-2">
                {season.completedRaces} of {season.totalRaces}
                <span className="h-1 w-16 overflow-hidden rounded-full bg-elevated" aria-hidden>
                  <span className="block h-full bg-fg-2" style={{ width: `${Math.round(progress * 100)}%` }} />
                </span>
              </span>
            ),
          },
          {
            label: "Next round",
            value: next ? (
              <Link href={`/races/${next.race.id}`} className="link">
                R{next.race.round} {next.race.name}
                {next.race.hasSprint ? ", sprint" : ""}
              </Link>
            ) : null,
          },
        ]}
        actions={<SeasonSelect value={season.id} options={seasonOptions(all)} />}
      />

      <StatStrip cols={5}>
        <Stat
          lead
          label={season.status === "completed" ? "Champion" : "Championship leader"}
          value={
            leader ? (
              <Link href={`/drivers/${leader.key}`} className="flex items-center gap-2 hover:underline">
                <TeamSwatch color={leader.team?.color ?? null} className="h-6" />
                <span className="truncate">{driverName(leader.driver)}</span>
              </Link>
            ) : (
              "—"
            )
          }
          hint={leader ? `${fmtPoints(leader.points)} pts, ${leader.team?.name ?? "—"}` : "No results yet"}
        />
        <Stat
          label="Lead"
          value={
            lead != null && second ? (
              <span className="flex items-end gap-3">
                <span>
                  +{fmtPoints(lead)}
                  <span className="ml-1 font-sans text-xs font-normal text-fg-3 [font-stretch:100%]">pts</span>
                </span>
                {leadByRound.length > 1 && <Sparkline width={96} height={28} values={leadByRound} label={`Lead after each round: ${leadByRound.join(", ")} points`} />}
              </span>
            ) : (
              "—"
            )
          }
          hint={
            !leader
              ? undefined
              : fight.decided
                ? "Title decided"
                : fight.available == null
                  ? "Title still open"
                  : `${fmtPoints(fight.available)} pts left, ${fight.contenders} in contention`
          }
        />
        <Stat
          label="Constructors' leader"
          value={
            teamLeader ? (
              <span className="flex items-center gap-2">
                <TeamSwatch color={teamLeader.team.color} className="h-5" />
                <span className="truncate">{teamLeader.team.name}</span>
              </span>
            ) : (
              "—"
            )
          }
          hint={
            teamLeader
              ? `${fmtPoints(teamLeader.points)} pts${teamSecond ? `, +${fmtPoints(Math.round((teamLeader.points - teamSecond.points) * 10) / 10)}` : ""}`
              : undefined
          }
        />
        <Stat
          label="Race winners"
          value={winners.length || "—"}
          hint={
            winners.length
              ? winners
                  .slice(0, 4)
                  .map((id) => ov.driversById.get(id)?.lastName ?? "")
                  .join(", ") + (winners.length > 4 ? ", …" : "")
              : "No race won yet"
          }
        />
        <Stat
          label="Won from pole"
          value={conversion.races ? `${conversion.converted}/${conversion.races}` : "—"}
          hint={conversion.races ? `${Math.round((conversion.converted / conversion.races) * 100)}% of known poles` : "Needs qualifying results"}
        />
      </StatStrip>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Championship progression"
          subtitle="Cumulative points after each round, top 6"
          className="xl:col-span-2"
          actions={
            <Link href={`/seasons/${season.id}`} className="link text-xs font-medium">
              Season detail
            </Link>
          }
        >
          {ov.prog.rounds.length ? (
            <ProgressionChart
              ariaLabel="Cumulative points of the top six drivers by round"
              rounds={ov.prog.rounds}
              series={ov.driverTable
                .slice(0, 6)
                .map((d) => ({ name: d.driver.lastName, color: d.team?.color, values: ov.prog.series.find((s) => s.key === d.key)?.cumulative ?? [] }))}
            />
          ) : (
            <EmptyState icon={<Flag />} title="No completed rounds">
              Progression appears once the first race has results.
            </EmptyState>
          )}
        </Panel>
        <Panel
          title={latest ? `Podium, round ${latest.race.round}` : "Latest podium"}
          subtitle={latest ? `${latest.race.name}, ${fmtDate(latest.race.raceDate)}` : undefined}
          actions={
            latest && (
              <Link href={`/races/${latest.race.id}`} className="link text-xs font-medium">
                Full result
              </Link>
            )
          }
        >
          {podium.length ? (
            <>
              <Podium rows={podium} />
              <RaceFacts results={latestResults} />
            </>
          ) : (
            <EmptyState icon={<Flag />} title="No race completed yet" />
          )}
        </Panel>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-3">
        <Panel
          title="Drivers' championship"
          subtitle="Top 10, with the last five main races"
          className="xl:col-span-2"
          flush
          actions={
            <Link href={`/seasons/${season.id}`} className="link text-xs font-medium">
              All drivers
            </Link>
          }
        >
          <DriverStandingsTable rows={ov.driverTable} limit={10} compact form={(id) => recentForm(id, ov.results, 5)} />
        </Panel>
        <Panel
          title="Constructors' championship"
          subtitle={`${ov.teamTable.length} teams`}
          flush
          actions={
            <Link href={`/seasons/${season.id}#constructors`} className="link text-xs font-medium">
              Detail
            </Link>
          }
        >
          <ConstructorStandingsTable rows={ov.teamTable} compact />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Season insights"
          subtitle="Findings from this season's results, each with its sample. Open one to see it round by round"
          className="xl:col-span-2"
          flush
          actions={
            <Link href={`/analysis?season=${season.id}`} className="link text-xs font-medium">
              Analysis workspace
            </Link>
          }
        >
          <SeasonInsights insights={insights} people={people} seasonId={season.id} leaderId={leader?.key} />
        </Panel>
        <CoveragePanel coverage={coverage} rounds={ov.completed.length} />
      </div>
    </div>
  );
}

function Welcome() {
  const enabled = webMutationsEnabled();
  return (
    <section className="max-w-2xl py-6">
      <p className="text-xs font-medium text-fg-3">Championship overview</p>
      <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.01em]">No career in this workspace yet</h1>
      <p className="mt-2 text-[14px] leading-6 text-fg-2">
        Import an F1 Manager 24 save to see its standings, results and team data. The file is read in your browser; only the extracted career data is
        stored, in a workspace only you can open.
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
