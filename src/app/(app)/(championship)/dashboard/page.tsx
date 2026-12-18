import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import clsx from "clsx";
import { DatabaseZap, Flag, Upload } from "lucide-react";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { ConstructorStandingsTable, DriverStandingsTable } from "@/components/tables/standings";
import { formText, formTone } from "@/components/layout/profile-hero";
import { Podium, RaceFacts } from "@/components/race/race-summary";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, buttonClass, EmptyState, PageSkeleton, TeamSwatch } from "@/components/ui/misc";
import { Stat, StatStrip } from "@/components/ui/stat";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { poleConversion, recentForm, seasonInsights, titleFight } from "@/lib/analytics";
import { driverCode, driverName, fmtDate, fmtPoints } from "@/lib/format";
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
  const mainRaces = ov.results.filter((r) => r.session === "race");
  const retirements = mainRaces.filter((r) => r.status === "dnf").length;
  const teamLeader = ov.teamTable[0];
  const teamSecond = ov.teamTable[1];
  const progress = season.totalRaces ? season.completedRaces / season.totalRaces : 0;
  const lead = leader && second ? Math.round((leader.points - second.points) * 10) / 10 : null;

  return (
    <div className="space-y-4">
      <header className="border-b border-line pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-fg-3">
              <span className="truncate">{season.sourceName}</span>
              <FixtureBadge kind={season.sourceKind} />
            </div>
            <h1 className="mt-1 text-[22px] font-semibold leading-7 tracking-[-0.01em] md:text-2xl">{season.year} championship</h1>
            <p className="mt-0.5 text-[13px] text-fg-2">
              {latest
                ? `After round ${latest.race.round} of ${season.totalRaces}, the ${latest.race.name}`
                : `${season.totalRaces} rounds scheduled, none completed yet`}
            </p>
          </div>
          <SeasonSelect value={season.id} options={all.map((s) => ({ id: s.id, label: `${s.year}, ${s.sourceName}` }))} />
        </div>
        <div className="mt-3 flex items-center gap-3 text-xs text-fg-3">
          <div className="h-1 w-40 overflow-hidden bg-elevated" aria-hidden>
            <div className="h-full bg-fg-2" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <span className="num">
            {season.completedRaces} of {season.totalRaces} rounds run
          </span>
          {next && (
            <Link href={`/races/${next.race.id}`} className="link">
              Next: round {next.race.round}, {next.race.name}
              {next.race.hasSprint ? " (sprint)" : ""}
            </Link>
          )}
        </div>
      </header>

      <StatStrip cols={6}>
        <Stat
          label={season.status === "completed" ? "Champion" : "Championship leader"}
          value={
            leader ? (
              <Link href={`/drivers/${leader.key}`} className="flex items-center gap-2 hover:underline">
                <TeamSwatch color={leader.team?.color ?? null} className="h-5" />
                <span className="truncate">{leader.driver.lastName}</span>
              </Link>
            ) : (
              "—"
            )
          }
          hint={leader ? `${fmtPoints(leader.points)} pts, ${leader.team?.name ?? "—"}` : "No results yet"}
        />
        <Stat
          label="Lead"
          value={lead != null && second ? `+${fmtPoints(lead)}` : "—"}
          unit={lead != null && second ? "pts" : undefined}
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
                  .slice(0, 6)
                  .map((id) => {
                    const d = ov.driversById.get(id);
                    return d ? driverCode(d) : "";
                  })
                  .join(" ")
              : "No race won yet"
          }
        />
        <Stat
          label="Won from pole"
          value={conversion.races ? `${conversion.converted}/${conversion.races}` : "—"}
          hint={conversion.races ? `${Math.round((conversion.converted / conversion.races) * 100)}% of races with a known pole` : "Needs qualifying results"}
        />
        <Stat
          label="Retirements"
          value={mainRaces.length ? retirements : "—"}
          hint={ov.completed.length ? `${(retirements / ov.completed.length).toFixed(1)} per race` : "No race run yet"}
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

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Form guide" subtitle="Last five main races of the top eight" flush>
          <FormGuide ov={ov} />
        </Panel>
        <Panel
          title="Drivers' championship"
          subtitle="Top 10"
          flush
          actions={
            <Link href={`/seasons/${season.id}`} className="link text-xs font-medium">
              All drivers
            </Link>
          }
        >
          <DriverStandingsTable rows={ov.driverTable} limit={10} compact />
        </Panel>
        <Panel
          title="Constructors' championship"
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
    </div>
  );
}

function FormGuide({ ov }: { ov: Awaited<ReturnType<typeof seasonOverview>> }) {
  const rows = ov.driverTable.slice(0, 8);
  if (!rows.length) return <EmptyState title="No results yet" />;
  return (
    <ul className="divide-y divide-line">
      {rows.map((d) => {
        const form = recentForm(d.key, ov.results, 5);
        return (
          <li key={d.key} className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-[#fcfbfa]">
            <span className="num w-4 text-right text-xs text-fg-3">{d.position}</span>
            <TeamSwatch color={d.team?.color ?? null} />
            <Link href={`/drivers/${d.key}`} className="min-w-0 flex-1 truncate text-[13px] font-medium hover:text-accent">
              {d.driver.lastName}
            </Link>
            <span className="flex gap-1" aria-label={`Last results: ${form.map((r) => (r.finishPosition ? `P${r.finishPosition}` : "retired")).join(", ")}`}>
              {form.map((r) => (
                <span
                  key={r.raceId}
                  aria-hidden
                  title={`Round ${r.round}`}
                  className={clsx("num inline-flex h-6 w-7 items-center justify-center rounded-sm text-[11px] font-semibold", formTone(r))}
                >
                  {formText(r)}
                </span>
              ))}
            </span>
          </li>
        );
      })}
    </ul>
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
