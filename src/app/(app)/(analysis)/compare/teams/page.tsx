import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoundChart } from "@/components/charts/round-chart";
import { SERIES_COLORS, seriesCss } from "@/components/charts/palette";
import { PageHeader } from "@/components/layout/page-header";
import { MetricMatrix, type MetricDef } from "@/components/tables/metric-matrix";
import { StatTable } from "@/components/tables/stat-table";
import { EntityPicker } from "@/components/ui/entity-picker";
import { ButtonLink, EmptyState, PageSkeleton, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Tabs } from "@/components/ui/tabs";
import { bothCars, circuitTypeEffect, computeTeamStats, constructorStandings, mean, medianGap, pointsProgression, qualifyingTrend, retirementRate } from "@/lib/analytics";
import { resolveSeriesColors } from "@/lib/color";
import { fmtNumber, fmtPercent, fmtPoints, fmtSigned, humanize } from "@/lib/format";
import { resolveCompareScope } from "@/services/compare";
import { getDriversByIds, layoutByRace, listTeamsOfSource, loadFacts } from "@/services/data";
import { shortNames } from "@/services/views";

export const metadata: Metadata = { title: "Compare constructors" };

export default function CompareTeamsPage(props: PageProps<"/compare/teams">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Compare searchParams={props.searchParams} />
    </Suspense>
  );
}

const int = (v: number | null) => fmtNumber(v);

async function Compare({ searchParams }: { searchParams: PageProps<"/compare/teams">["searchParams"] }) {
  await connection();
  const { season, seasons, whole, ids: requested } = await resolveCompareScope(await searchParams);
  if (!season) {
    return (
      <>
        <PageHeader title="Compare constructors" />
        <EmptyState title="Nothing to compare yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  const [allTeams, facts, layouts] = await Promise.all([listTeamsOfSource(season.sourceId), loadFacts({ sourceId: season.sourceId }), layoutByRace(season.sourceId)]);
  const inScope = <T extends { seasonId: number }>(rows: T[]) => (whole ? rows : rows.filter((r) => r.seasonId === season.id));
  const results = inScope(facts.results);
  const stages = inScope(facts.stages);
  const raced = new Set(facts.results.map((r) => r.teamId));
  const candidates = allTeams.filter((t) => raced.has(t.id));
  const ids = (requested ?? constructorStandings(results).slice(0, 2).map((r) => r.key)).filter((id) => raced.has(id));
  const selected = ids.map((id) => candidates.find((t) => t.id === id)!);
  const { colors, fallback } = resolveSeriesColors(selected.map((t) => ({ color: t.color, team: t.id })), SERIES_COLORS);
  const css = colors.map((c, i) => seriesCss(c, `team-${ids[i]}`));
  const entrants = selected.map((t, i) => ({ id: t.id, name: t.name, color: css[i] }));
  const options = candidates.map((t) => ({ id: t.id, label: t.name, color: ids.includes(t.id) ? css[ids.indexOf(t.id)] : t.color }));

  const stats = ids.map((id) => computeTeamStats(id, results));
  const pairs = ids.map((id) => bothCars(id, results));
  const main = results.filter((r) => r.session === "race");
  const grids = ids.map((id) => mean(main.flatMap((r) => (r.teamId === id && r.gridPosition != null ? [r.gridPosition] : []))));
  const share = (k: number, n: number) => (n ? k / n : null);
  const metrics: MetricDef[] = [
    { group: "Results", label: "Points", values: stats.map((s) => s.points), format: fmtPoints, better: "high" },
    { label: "Race weekends", values: stats.map((s) => s.raceWeekends), format: int },
    { label: "Points per weekend", values: stats.map((s) => s.pointsPerRace), format: (v) => fmtNumber(v, 1), better: "high", hint: "Sprint points included" },
    { label: "Wins", values: stats.map((s) => s.wins), format: int, better: "high" },
    { label: "Podiums", values: stats.map((s) => s.podiums), format: int, better: "high" },
    { label: "Average finish", values: stats.map((s) => s.avgFinish), format: (v) => fmtNumber(v, 1), better: "low", hint: "Classified finishes of both cars" },
    { group: "Both cars", label: "One-two finishes", values: stats.map((s) => s.oneTwos), format: int, better: "high" },
    { label: "Both cars in the points", values: pairs.map((p) => share(p.points, p.races)), format: (v) => fmtPercent(v, 0), better: "high", hint: "Of races with two cars at the start" },
    { label: "Points of the top scorer", values: stats.map((s) => s.driverContribution[0]?.share ?? null), format: (v) => fmtPercent(v, 0), hint: "50 % means both drivers scored the same" },
    { group: "Speed and retirements", label: "Average grid", values: grids, format: (v) => fmtNumber(v, 1), better: "low" },
    // Medians of single-season trends must not mix seasons: the median team they refer to changes every year.
    ...(whole ? [] : [{ label: "Q1 pace to the median team", values: ids.map((id) => medianGap(qualifyingTrend(id, stages).rounds)), format: (v: number | null) => (v == null ? "—" : `${fmtSigned(v, 2)} %`), better: "low" as const, hint: "Median over the season; negative is faster" }]),
    { label: "Retirements per start", values: ids.map((id) => retirementRate(main.filter((r) => r.teamId === id))?.rate ?? null), format: (v) => fmtPercent(v, 0), better: "low", hint: "The save has no cause of retirement" },
  ];
  const drivers = shortNames(await getDriversByIds([...new Set(stats.flatMap((s) => s.driverContribution.map((c) => c.driverId)))]));
  const prog = whole ? null : pointsProgression(results, (r) => r.teamId);
  // Circuit types need a career's worth of races, whatever the scope is.
  const effects = ids.map((id) => circuitTypeEffect(id, facts.results, layouts));
  const kinds = [...new Set(effects.flat().map((e) => e.layout))].sort();
  const scope = (all: boolean) => `/compare/teams?season=${season.id}${all ? "&scope=all" : ""}&ids=${ids.join(",")}`;

  return (
    <>
      <PageHeader title="Compare constructors" description={whole ? `${season.sourceName}, ${seasons.length} seasons` : `${season.year} season`} />
      {seasons.length > 1 && (
        <Tabs
          label="Scope"
          current={whole ? "all" : "season"}
          items={[
            { id: "season", label: `${season.year} season` },
            { id: "all", label: "Whole career" },
          ]}
          href={(t) => scope(t === "all")}
        />
      )}
      <div className="mt-4 space-y-6">
        <EntityPicker options={options} selected={ids} noun="constructor" />
        {!selected.length ? (
          <EmptyState title="Choose constructors to compare">Up to five constructors of this career.</EmptyState>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Panel level="primary" title="Side by side" flush source={`Calculated from stored results. Purple marks the best value of a row.${fallback ? " The colours tell the constructors apart; their own colours are too close." : ""}`}>
                <MetricMatrix entrants={entrants} metrics={metrics} />
              </Panel>
              <Panel title="Who scored the points" source="Points of the drivers for this constructor, sprints included.">
                <div className="space-y-4">
                  {selected.map((t, i) => (
                    <div key={t.id}>
                      <div className="mb-1.5 flex items-center gap-2 text-[13px] font-medium">
                        <TeamSwatch color={css[i]} />
                        {t.name}
                      </div>
                      <div className="flex h-2.5 gap-px" aria-hidden>
                        {stats[i].driverContribution
                          .filter((c) => c.points > 0)
                          .map((c, k) => (
                            <span key={c.driverId} className="first:rounded-l-[1px] last:rounded-r-[1px]" style={{ width: `${(c.share ?? 0) * 100}%`, background: css[i], opacity: k === 0 ? 1 : k === 1 ? 0.6 : 0.35 }} />
                          ))}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-fg-2">
                        {stats[i].driverContribution.map((c) => (
                          <span key={c.driverId}>
                            {drivers.get(c.driverId)} <span className="num text-fg">{fmtPoints(c.points)}</span> <span className="num text-fg-3">{fmtPercent(c.share, 0)}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
            {prog && prog.rounds.length > 1 && (
              <Panel title="Points, round by round" source="Race and sprint points. Grey lines are the other constructors." flush>
                <RoundChart
                  id="compare-teams"
                  title={`Points after each round, ${entrants.map((e) => e.name).join(", ")}`}
                  mode="points"
                  height={340}
                  rounds={prog.rounds}
                  ariaLabel={`Points of ${entrants.map((e) => e.name).join(", ")} after each round`}
                  series={prog.series.map((s) => ({ id: `team-${s.key}`, name: candidates.find((t) => t.id === s.key)!.name, values: s.cumulative, color: colors[ids.indexOf(s.key)] }))}
                />
              </Panel>
            )}
            {whole && (
              <Panel title="Points by season" flush>
                <MetricMatrix
                  entrants={entrants}
                  label="Season"
                  metrics={seasons.map((s) => ({
                    label: String(s.year),
                    format: fmtPoints,
                    better: "high" as const,
                    values: ids.map((id) => {
                      const mine = results.filter((r) => r.seasonId === s.id && r.teamId === id);
                      return mine.length ? mine.reduce((a, r) => a + r.points, 0) : null;
                    }),
                  }))}
                />
              </Panel>
            )}
            {kinds.length > 0 && (
              <StatTable
                id="compare-circuits"
                title="Circuit types"
                subtitle="Race points against the constructor's own season average"
                noun={["constructor", "constructors"]}
                source="All imported seasons, from six races of a type on. Bold differences are larger than their sampling error; the others may be chance."
                columns={[{ key: "team", label: "Constructor" }, ...kinds.map((k) => ({ key: k, label: humanize(k), format: "signed1" as const }))]}
                rows={selected.map((t, i) => ({
                  id: t.id,
                  href: `/teams/${t.id}?season=${season.id}`,
                  cells: {
                    team: { v: t.name, color: css[i] },
                    ...Object.fromEntries(
                      kinds.map((k) => {
                        const e = effects[i].find((x) => x.layout === k);
                        return [k, e ? { v: e.mean, sub: `${e.races} races`, tone: e.clear ? ("strong" as const) : ("mute" as const) } : null];
                      }),
                    ),
                  },
                }))}
              />
            )}
          </>
        )}
      </div>
    </>
  );
}
