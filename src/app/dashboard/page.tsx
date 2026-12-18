import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import clsx from "clsx";
import { ArrowRight, CalendarClock, Crosshair, DatabaseZap, Flag, LayoutDashboard, Search, Shield, ShieldAlert, Trophy, Upload } from "lucide-react";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { ConstructorStandingsTable, DriverStandingsTable } from "@/components/tables/standings";
import { formText, formTone } from "@/components/layout/profile-hero";
import { Podium, RaceFacts } from "@/components/race/race-summary";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { poleConversion, recentForm, seasonInsights, titleFight } from "@/lib/analytics";
import { onLight } from "@/lib/color";
import { driverCode, driverName, fmtDate, fmtPoints } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { getRaceResults, resolveSeason } from "@/services/data";
import { seasonOverview } from "@/services/views";
import { seasonCoverage } from "@/services/extended";
import { CoveragePanel } from "@/components/analysis/coverage";
import { SeasonInsights } from "@/components/analysis/season-insights";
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
      <section className="hero px-5 py-6 md:px-8 md:py-8" aria-labelledby="hero-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-white/70">
            <LayoutDashboard className="size-4 text-[#f0a08f]" aria-hidden />
            <span>Overview</span>
            <span aria-hidden className="text-white/30">
              /
            </span>
            <span className="truncate">{season.sourceName}</span>
            <FixtureBadge kind={season.sourceKind} />
          </div>
          <SeasonSelect tone="dark" value={season.id} options={all.map((s) => ({ id: s.id, label: `${s.year}, ${s.sourceName}` }))} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-10">
          <div className="min-w-0">
            <h1 id="hero-title" className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-[46px]">
              {season.year} Championship
            </h1>
            <p className="mt-2 text-sm text-white/70">
              {latest
                ? `After round ${latest.race.round} of ${season.totalRaces}, the ${latest.race.name}`
                : `${season.totalRaces} rounds scheduled, none completed yet`}
            </p>

            {leader ? (
              <div className="mt-7 flex flex-wrap items-end gap-x-10 gap-y-5">
                <div className="flex min-w-0 items-stretch gap-4">
                  <span aria-hidden className="w-1.5 shrink-0 rounded-full ring-1 ring-white/25" style={{ background: leader.team?.color ?? "#fff" }} />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white/60">{season.status === "completed" ? "Champion" : "Championship leader"}</div>
                    <Link href={`/drivers/${leader.key}`} className="mt-0.5 block truncate text-2xl font-bold tracking-[-0.02em] hover:underline md:text-3xl">
                      {driverName(leader.driver)}
                    </Link>
                    <div className="mt-0.5 text-sm text-white/60">{leader.team?.name ?? "—"}</div>
                  </div>
                </div>
                <HeroFigure label="Points" value={fmtPoints(leader.points)} />
                {lead != null && second && <HeroFigure label={`Lead over ${second.driver.lastName}`} value={`+${fmtPoints(lead)}`} />}
              </div>
            ) : (
              <p className="mt-7 text-sm text-white/70">No results yet.</p>
            )}

            {leader && (
              <div className="mt-6 inline-flex max-w-full items-center gap-2.5 rounded-2xl bg-white/[0.08] py-1.5 pl-2 pr-4 text-[13px] ring-1 ring-white/15 sm:rounded-full">
                <span
                  aria-hidden
                  className={clsx("size-2 shrink-0 rounded-full", fight.decided ? "bg-[#e9c46a]" : "bg-[#7fd4a0] shadow-[0_0_0_4px_rgb(127_212_160/0.18)]")}
                />
                <span className="sm:truncate">
                  {fight.decided
                    ? `${leader.driver.lastName} ${season.status === "completed" ? "won" : "has won"} the title`
                    : fight.available == null
                      ? "Title still open"
                      : `Title open: up to ${fmtPoints(fight.available)} points left, ${fight.contenders} driver${fight.contenders === 1 ? "" : "s"} can still win it`}
                </span>
              </div>
            )}
          </div>

          <div className="grid content-start gap-3">
            <div className="glass flex items-center gap-4 p-4">
              <ProgressRing value={progress} />
              <div className="min-w-0">
                <div className="text-xs font-medium text-white/60">Season progress</div>
                <div className="num text-xl font-bold">
                  {season.completedRaces} <span className="text-sm font-medium text-white/60">of {season.totalRaces} rounds</span>
                </div>
                <div className="text-xs text-white/60">{remaining.length ? `${remaining.length} to go` : "All rounds run"}</div>
              </div>
            </div>
            {next ? (
              <Link href={`/races/${next.race.id}`} className="glass group block p-4 transition-colors hover:bg-white/10">
                <div className="flex items-center justify-between text-xs font-medium text-white/60">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="size-3.5" aria-hidden /> Next, round {next.race.round}
                  </span>
                  {next.race.hasSprint && <span className="rounded-sm bg-white/15 px-1.5 py-px text-[11px] text-white">Sprint</span>}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="truncate text-base font-bold">{next.race.name}</span>
                  <ArrowRight
                    className="size-4 shrink-0 text-white/50 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white"
                    aria-hidden
                  />
                </div>
                <div className="truncate text-xs text-white/60">{[next.circuitName, fmtDate(next.race.raceDate)].filter((x) => x && x !== "—").join(", ")}</div>
              </Link>
            ) : (
              <div className="glass p-4 text-sm text-white/70">No rounds left this season.</div>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={<Shield />}
          label="Constructors' leader"
          value={teamLeader ? teamLeader.team.name : "—"}
          detail={
            teamLeader
              ? `${fmtPoints(teamLeader.points)} pts${teamSecond ? `, +${fmtPoints(Math.round((teamLeader.points - teamSecond.points) * 10) / 10)} over ${teamSecond.team.name}` : ""}`
              : "No results yet"
          }
          swatch={teamLeader?.team.color}
        />
        <KpiCard
          icon={<Trophy />}
          label="Race winners"
          value={winners.length || "—"}
          detail={
            winners.length ? (
              <span className="flex flex-wrap gap-1">
                {winners.slice(0, 8).map((id) => {
                  const d = ov.driversById.get(id);
                  const t = ov.driverTable.find((x) => x.key === id)?.team;
                  return d ? (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded-sm bg-elevated px-1 font-mono text-[10.5px] text-fg-2"
                      title={driverName(d)}
                    >
                      <span aria-hidden className="size-1.5 rounded-full" style={{ background: onLight(t?.color ?? null) }} />
                      {driverCode(d)}
                    </span>
                  ) : null;
                })}
              </span>
            ) : (
              "No race won yet"
            )
          }
        />
        <KpiCard
          icon={<Crosshair />}
          label="Won from pole"
          value={conversion.races ? `${conversion.converted}/${conversion.races}` : "—"}
          detail={conversion.races ? `${Math.round((conversion.converted / conversion.races) * 100)}% of races with a known pole` : "Needs qualifying results"}
          meter={conversion.races ? conversion.converted / conversion.races : undefined}
        />
        <KpiCard
          icon={<ShieldAlert />}
          label="Retirements"
          value={mainRaces.length ? retirements : "—"}
          detail={ov.completed.length ? `${(retirements / ov.completed.length).toFixed(1)} per race in main races` : "No race run yet"}
        />
      </div>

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

function HeroFigure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs font-medium text-white/60">{label}</div>
      <div className="num mt-0.5 text-3xl font-bold tracking-[-0.03em] md:text-4xl">{value}</div>
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 56 56" className="size-14 shrink-0 -rotate-90" role="img" aria-label={`${Math.round(value * 100)}% of the season completed`}>
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="6" />
      <circle cx="28" cy="28" r={r} fill="none" stroke="url(#ring)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} />
      <defs>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0a08f" />
          <stop offset="1" stopColor="#e9c46a" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function KpiCard({
  icon,
  label,
  value,
  detail,
  swatch,
  meter,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  swatch?: string | null;
  meter?: number;
}) {
  return (
    <div className="panel flex gap-3.5 p-4">
      <span className="icon-chip shrink-0 [&>svg]:size-[18px]">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium text-fg-2">{label}</div>
        <div className="mt-0.5 flex items-center gap-2">
          {swatch !== undefined && <TeamSwatch color={swatch ?? null} className="h-5" />}
          <span className="num truncate text-[22px] font-bold leading-7 tracking-[-0.025em]">{value}</span>
        </div>
        {meter !== undefined && (
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-elevated" aria-hidden>
            <div className="bar-grow h-full rounded-full bg-[var(--section)]" style={{ width: `${Math.round(meter * 100)}%` }} />
          </div>
        )}
        {detail && <div className="mt-1 text-xs text-fg-3">{detail}</div>}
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
  const steps = [
    { icon: <Search />, title: "Find your save", text: "F1 Manager 24 keeps saves under %LOCALAPPDATA%\\F1Manager24\\Saved\\SaveGames on Windows." },
    { icon: <Upload />, title: "Import it", text: "The file is read in your browser. Only the career data is stored, in a workspace only you can open." },
    { icon: <Trophy />, title: "Explore your career", text: "Standings, results grid, head-to-heads, contracts, finances, car development and pit stops." },
  ];
  return (
    <div className="space-y-4">
      <section className="hero px-6 py-10 md:px-10 md:py-14">
        <div className="max-w-2xl">
          <div className="text-xs font-medium text-[#f0a08f]">BELACIK.COM Fusion for F1 Manager 24</div>
          <h1 className="mt-2 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-[46px]">Your career, as a championship database.</h1>
          <p className="mt-3 max-w-xl text-[15px] leading-6 text-white/70">
            Import a save and see every race, standing and contract of your F1 Manager 24 career, checked against the game&apos;s own championship table.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <ButtonLink href="/data/import" variant="primary" className="h-10 px-4 text-sm">
              <Upload className="size-4" /> Import a save
            </ButtonLink>
            {webMutationsEnabled() && (
              <form action={loadFixtureAction}>
                <button className="inline-flex h-10 items-center gap-1.5 rounded-md border border-white/25 bg-white/5 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10">
                  <DatabaseZap className="size-4" /> Try with demo data
                </button>
              </form>
            )}
          </div>
          <p className="mt-3 text-xs text-white/55">
            {webMutationsEnabled() ? "The demo is a fictional championship, labelled as such." : "Imports are temporarily disabled on this deployment."}
          </p>
        </div>
      </section>
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="panel p-5">
            <div className="flex items-center gap-3">
              <span className="icon-chip [&>svg]:size-[18px]">{s.icon}</span>
              <span className="num text-xs font-semibold text-fg-3">Step {i + 1}</span>
            </div>
            <h2 className="mt-3 text-[15px] font-bold tracking-[-0.01em]">{s.title}</h2>
            <p className="mt-1 text-[13px] leading-5 text-fg-2">{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
