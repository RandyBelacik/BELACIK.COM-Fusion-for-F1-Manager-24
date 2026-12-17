import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRight, CalendarRange, Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { constructorStandings, driverStandings } from "@/lib/analytics";
import { onLight } from "@/lib/color";
import { driverName, fmtPoints } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listSeasons, loadFacts } from "@/services/data";
import { latestTeamOf } from "@/services/views";

export const metadata: Metadata = { title: "Seasons" };

export default function SeasonsPage() {
  return (
    <div className="space-y-4">
      <PageHeader icon={<CalendarRange strokeWidth={1.75} />} title="Seasons" description="Every imported season, newest first. Open one for standings, the results grid and the calendar." />
      <Suspense fallback={<PageSkeleton />}>
        <Seasons />
      </Suspense>
    </div>
  );
}

async function Seasons() {
  await connection();
  const seasons = await listSeasons();
  if (!seasons.length) {
    return (
      <Panel>
        <EmptyState icon={<CalendarRange className="size-8" strokeWidth={1.25} />} title="No seasons" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </Panel>
    );
  }
  const cards = await Promise.all(
    seasons.map(async (s) => {
      const { results } = await loadFacts({ seasonId: s.id });
      const [d1, d2] = driverStandings(results);
      const [t1] = constructorStandings(results);
      const [drivers, teams] = await Promise.all([getDriversByIds([d1?.key, d2?.key].filter((x): x is number => x != null)), getTeamsByIds(t1 ? [t1.key] : [])]);
      const winners = new Set(results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => r.driverId)).size;
      const leaderTeam = d1 ? latestTeamOf(d1.key, results) : undefined;
      const [leaderTeamRow] = leaderTeam ? await getTeamsByIds([leaderTeam]) : [];
      return { s, d1, d2, t1, drivers, team: teams[0], winners, leaderTeamRow };
    }),
  );
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cards.map(({ s, d1, d2, t1, drivers, team, winners, leaderTeamRow }) => {
        const leader = d1 && drivers.find((d) => d.id === d1.key);
        const runner = d2 && drivers.find((d) => d.id === d2.key);
        const done = s.status === "completed";
        const pct = s.totalRaces ? s.completedRaces / s.totalRaces : 0;
        return (
          <Link key={s.id} href={`/seasons/${s.id}`} className="panel panel-link group relative flex flex-col overflow-hidden p-5">
            <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: leaderTeamRow?.color ? onLight(leaderTeamRow.color) : "var(--section)" }} />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="num text-[40px] font-extrabold leading-none tracking-[-0.04em]">{s.year}</div>
                <div className="mt-1.5 flex items-center gap-2 truncate text-xs text-fg-3">
                  {s.sourceName} <FixtureBadge kind={s.sourceKind} />
                </div>
              </div>
              <StatusBadge status={s.status} />
            </div>
            <div className="mt-5 flex items-center gap-3">
              <span className="icon-chip size-9 shrink-0 [&>svg]:size-4">
                <Trophy />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-medium text-fg-3">{done ? "Champion" : "Leader"}</div>
                <div className="flex items-center gap-2 truncate text-[15px] font-bold">
                  <TeamSwatch color={leaderTeamRow?.color ?? null} />
                  {leader ? driverName(leader) : "—"}
                  {d1 && <span className="num text-xs font-medium text-fg-3">{fmtPoints(d1.points)} pts</span>}
                </div>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs">
              <div className="min-w-0">
                <dt className="text-fg-3">{done ? "Runner-up" : "Second"}</dt>
                <dd className="mt-0.5 truncate font-semibold">{runner ? runner.lastName : "—"}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-fg-3">Constructors</dt>
                <dd className="mt-0.5 truncate font-semibold">{team?.name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-fg-3">Winners</dt>
                <dd className="num mt-0.5 font-semibold">{winners || "—"}</dd>
              </div>
            </dl>
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs text-fg-3">
                <span>Rounds</span>
                <span className="num font-medium text-fg-2">
                  {s.completedRaces}/{s.totalRaces}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-elevated" role="img" aria-label={`${s.completedRaces} of ${s.totalRaces} rounds completed`}>
                <div className="bar-grow h-full rounded-full bg-[var(--section)]" style={{ width: `${pct * 100}%` }} />
              </div>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent">
              Open season <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
            </span>
            {t1 && <span className="sr-only">Constructors&apos; leader {team?.name}</span>}
          </Link>
        );
      })}
    </div>
  );
}
