import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Activity, GitCompareArrows } from "lucide-react";
import { BarCompareChart } from "@/components/charts/bar-compare-chart";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { PageHeader } from "@/components/layout/page-header";
import { MetricMatrix, type MetricDef } from "@/components/tables/metric-matrix";
import { EntityPicker, ScopeSelect, SourceSelect } from "@/components/ui/entity-picker";
import { ButtonLink, EmptyState, Explain, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { computeTeamStats, constructorStandings, pointsProgression } from "@/lib/analytics";
import { fmtNumber, fmtPercent, fmtPoints } from "@/lib/format";
import { teamColor } from "@/lib/color";
import { getDriversByIds, listTeamsOfSource, loadFacts } from "@/services/data";
import { resolveCompareScope } from "@/services/compare";
import { filterFacts } from "@/services/views";

export const metadata: Metadata = { title: "Compare constructors" };

export default function CompareTeamsPage(props: PageProps<"/compare/teams">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Compare searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Compare({ searchParams }: { searchParams: PageProps<"/compare/teams">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const sc = await resolveCompareScope(sp);
  if (!sc.source) {
    return (
      <div className="space-y-4">
        <PageHeader icon={<GitCompareArrows strokeWidth={1.75} />} title="Compare constructors" />
        <Panel>
          <EmptyState
            icon={<Activity className="size-8" strokeWidth={1.25} />}
            title="Nothing to compare yet"
            action={<ButtonLink href="/data/import">Import a save</ButtonLink>}
          />
        </Panel>
      </div>
    );
  }
  const [allTeams, facts] = await Promise.all([listTeamsOfSource(sc.source.id), loadFacts({ sourceId: sc.source.id })]);
  const { results } = filterFacts(facts.results, facts.qualifying, sc.scopeSeasonId);
  const options = allTeams.filter((t) => facts.results.some((r) => r.teamId === t.id)).map((t) => ({ id: t.id, label: t.name, color: t.color }));
  // Without a selection the page starts from the top two constructors of the scope; an emptied selection stays empty.
  const requested =
    "ids" in sp
      ? sc.ids
      : constructorStandings(results)
          .slice(0, 2)
          .map((r) => r.key);
  const ids = requested.filter((id) => options.some((o) => o.id === id));
  const selected = ids.map((id) => allTeams.find((t) => t.id === id)!);
  const stats = selected.map((t) => computeTeamStats(t.id, results));
  const entrants = selected.map((t) => ({ id: t.id, name: t.name, color: t.color }));
  const scopeLabel = sc.scopeSeasonId ? `${sc.sourceSeasons.find((s) => s.id === sc.scopeSeasonId)?.year} season` : "all seasons";
  const drivers = new Map((await getDriversByIds([...new Set(stats.flatMap((s) => s.driverContribution.map((c) => c.driverId)))])).map((d) => [d.id, d]));

  const metrics: MetricDef[] = [
    { label: "Race weekends", values: stats.map((s) => s.raceWeekends), format: (v) => fmtNumber(v) },
    { label: "Points", values: stats.map((s) => s.points), format: fmtPoints, better: "high" },
    {
      label: "Points per race",
      values: stats.map((s) => s.pointsPerRace),
      format: (v) => fmtNumber(v, 2),
      better: "high",
      hint: "Points (incl. sprint) ÷ race weekends",
    },
    { label: "Wins", values: stats.map((s) => s.wins), format: (v) => fmtNumber(v), better: "high" },
    { label: "Podiums", values: stats.map((s) => s.podiums), format: (v) => fmtNumber(v), better: "high" },
    { label: "One-two finishes", values: stats.map((s) => s.oneTwos), format: (v) => fmtNumber(v), better: "high" },
    { label: "Average finish", values: stats.map((s) => s.avgFinish), format: (v) => fmtNumber(v, 1), better: "low", hint: "Classified entries only" },
    { label: "DNFs", values: stats.map((s) => s.dnfs), format: (v) => fmtNumber(v), better: "low" },
    {
      label: "Top driver's points share",
      values: stats.map((s) => s.driverContribution[0]?.share ?? null),
      format: (v) => fmtPercent(v, 0),
      hint: "Share of team points scored by its highest-scoring driver; 50% means evenly split",
    },
  ];
  const prog = sc.scopeSeasonId ? pointsProgression(results, (r) => r.teamId, ids) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<GitCompareArrows strokeWidth={1.75} />}
        title="Compare constructors"
        description={`${sc.source.name}, ${scopeLabel}`}
        actions={
          <>
            <SourceSelect sources={sc.sources.map((s) => ({ id: s.id, name: s.name }))} value={sc.source.id} />
            <ScopeSelect seasons={sc.sourceSeasons.map((s) => ({ id: s.id, year: s.year }))} value={sc.scope} />
          </>
        }
      />
      <Panel>
        <EntityPicker options={options} selected={ids} noun="team" />
      </Panel>
      {selected.length === 0 ? (
        <Panel>
          <EmptyState icon={<Activity className="size-8" strokeWidth={1.25} />} title="Select constructors to compare" />
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-5">
            <div className="min-w-0 space-y-4 xl:col-span-3">
              <Panel title="Metrics" subtitle="Best value per row highlighted" flush>
                <MetricMatrix entrants={entrants} metrics={metrics} />
              </Panel>
              <Panel title="Driver contribution" subtitle="Share of each team's points">
                <div className="space-y-4">
                  {selected.map((t, i) => (
                    <div key={t.id}>
                      <div className="mb-1 text-[13px] font-medium">{t.name}</div>
                      <div className="flex h-2 overflow-hidden rounded-full bg-elevated" role="img" aria-label={`Points share by driver for ${t.name}`}>
                        {stats[i].driverContribution.map((c, j) => (
                          <div
                            key={c.driverId}
                            className="border-r-2 border-panel last:border-r-0"
                            style={{ width: `${(c.share ?? 0) * 100}%`, background: teamColor(t.color), opacity: j === 0 ? 1 : 0.55 }}
                            title={`${drivers.get(c.driverId)?.lastName}: ${fmtPoints(c.points)} pts`}
                          />
                        ))}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-fg-3">
                        {stats[i].driverContribution.map((c) => (
                          <span key={c.driverId}>
                            {drivers.get(c.driverId)?.lastName} <span className="num text-fg-2">{fmtPoints(c.points)}</span> ({fmtPercent(c.share, 0)})
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
            <div className="min-w-0 xl:col-span-2">
              {prog ? (
                <Panel title="Constructors' points progression" subtitle={scopeLabel} className="h-full">
                  <ProgressionChart
                    height={480}
                    ariaLabel="Cumulative constructor points by round"
                    rounds={prog.rounds}
                    series={selected.map((t, i) => ({ name: t.name, color: t.color, values: prog.series[i].cumulative }))}
                  />
                </Panel>
              ) : (
                <Panel title="Points by season">
                  <BarCompareChart
                    ariaLabel="Constructor points per season"
                    unit="pts"
                    metrics={sc.sourceSeasons.map((s) => String(s.year))}
                    entrants={selected.map((t) => ({
                      name: t.name,
                      color: t.color,
                      values: sc.sourceSeasons.map((s) => {
                        const rs = results.filter((r) => r.seasonId === s.id && r.teamId === t.id);
                        return rs.length ? Math.round(rs.reduce((a, r) => a + r.points, 0) * 10) / 10 : null;
                      }),
                    }))}
                  />
                  <Explain>Select a single season for round-by-round progression.</Explain>
                </Panel>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
