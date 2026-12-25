import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoundChart } from "@/components/charts/round-chart";
import { SERIES_COLORS, seriesCss } from "@/components/charts/palette";
import { Welcome } from "@/components/layout/welcome";
import { Duel, Places, Pushes } from "@/components/stage/versus";
import { VersusLight } from "@/components/stage/versus-light";
import { spanText, teamDuel } from "@/components/stage/people";
import { Stage } from "@/components/stage/stage";
import { MetricMatrix, type MetricDef } from "@/components/tables/metric-matrix";
import { StatTable } from "@/components/tables/stat-table";
import { EntityPicker } from "@/components/ui/entity-picker";
import { EmptyState, PageSkeleton, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { bothCars, circuitTypeEffect, computeTeamStats, constructorStandings, countThrough, mean, medianGap, pointsProgression, qualifyingTrend, retirementRate } from "@/lib/analytics";
import { resolveSeriesColors } from "@/lib/color";
import { fmtNumber, fmtPercent, fmtPoints, fmtSigned, humanize } from "@/lib/format";
import { resolveCompareScope } from "@/services/compare";
import { getDriversByIds, getRacesByIds, layoutByRace, listTeamsOfSource, loadFacts } from "@/services/data";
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
  const { season, seasons, whole, view, ids: requested } = await resolveCompareScope(await searchParams);
  if (!season) return <Welcome />;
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
  // Over a career the rounds are counted through.
  const through = whole ? countThrough(results, new Map(seasons.map((x) => [x.id, x.year]))) : null;
  const prog = pointsProgression(through?.results ?? results, (r) => r.teamId);
  // Circuit types need a career's worth of races, whatever the scope is.
  const effects = ids.map((id) => circuitTypeEffect(id, facts.results, layouts));
  const kinds = [...new Set(effects.flat().map((e) => e.layout))].sort();

  // The first two chosen stand against each other in the opening; the others are a link away.
  const span = whole ? spanText(seasons.map((s) => s.year)) : String(season.year);
  const side = (i: number) => ({ id: ids[i], name: selected[i].name, color: colors[i] });
  const races = new Map(ids.length > 1 ? (await getRacesByIds([...new Set(results.filter((r) => r.teamId === ids[0] || r.teamId === ids[1]).map((r) => r.raceId))])).map((r) => [r.id, r.name]) : []);
  const duel = ids.length > 1 ? teamDuel(results, side(0), side(1), (r) => races.get(r) ?? "", new Map(seasons.map((s) => [s.id, s.year]))) : null;
  const others = ids.length > 2 ? ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as const)).slice(1) : [];
  // What stands above in large type is not repeated in the table of two.
  const figures = duel && ids.length === 2 ? metrics.filter((m) => !["Points", "Wins", "Podiums", "One-two finishes"].includes(m.label)).map((m, i, l) => ({ ...m, group: i === 0 ? "Results" : (m.group ?? (l[i].label === "Both cars in the points" ? "Both cars" : undefined)) })) : metrics;
  const finishes = (id: number) => main.flatMap((r) => (r.teamId === id && r.finishPosition != null ? [r.finishPosition] : []));
  const nameOf = (id: number) => selected[ids.indexOf(id)].name;

  return (
    <>
      {duel ? (
        <Duel
          a={{ name: selected[0].name, color: colors[0] }}
          b={{ name: selected[1].name, color: colors[1] }}
          score={{ label: "points", a: stats[0].points, b: stats[1].points, text: fmtPoints }}
          kicker={`Compare constructors, ${span}`}
          art={<VersusLight data={duel} label={`${selected[0].name} against ${selected[1].name} over ${duel.rows.length} weekends, ${span}. The figures below hold the same.`} />}
          reads="Every pillar is a weekend. It stands on the side that scored more, as high as the points between them. It moves the border by as much; the last one is nearest."
        />
      ) : (
        <Stage title="Compare constructors" kicker={span} description={ids.length > 1 ? "The first two chosen have no points here." : "Two of them meet in every race weekend."} />
      )}
      <div className="space-y-14">
        <div className="space-y-3">
          <EntityPicker options={options} selected={ids} noun="constructor" />
          {others.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8125rem] text-fg-2">
              Show above
              {others.map(([a, b]) => (
                <Link key={`${a}-${b}`} href={`/compare/teams?season=${view}&ids=${[a, b, ...ids.filter((id) => id !== a && id !== b)].join(",")}`} className="inline-flex min-h-6 items-center underline decoration-line-strong underline-offset-4 hover:text-accent">
                  {nameOf(a)} against {nameOf(b)}
                </Link>
              ))}
            </p>
          )}
        </div>
        {!selected.length ? (
          <EmptyState title="Choose constructors to compare">Up to five constructors of this career.</EmptyState>
        ) : (
          <>
            {duel && (
              <Pushes
                a={side(0)}
                b={side(1)}
                rows={[
                  { label: "Weekends with more points", a: duel.rows.filter((r) => r.push > 0).length, b: duel.rows.filter((r) => r.push < 0).length },
                  { label: "Wins", a: stats[0].wins, b: stats[1].wins },
                  { label: "Podiums", a: stats[0].podiums, b: stats[1].podiums },
                  { label: "One-two finishes", a: stats[0].oneTwos, b: stats[1].oneTwos },
                  { label: "Races with both cars in the points", a: pairs[0].points, b: pairs[1].points },
                ]}
              />
            )}
            {duel && (
              <Panel title="Where they finish" subtitle="Classified finishes of both cars at every place">
                <Places a={{ ...side(0), places: finishes(ids[0]) }} b={{ ...side(1), places: finishes(ids[1]) }} last={Math.max(20, ...main.map((r) => r.finishPosition ?? 0))} />
              </Panel>
            )}
            {prog.rounds.length > 1 && (
              <Panel title={whole ? "Points over the career" : "Points, round by round"} source="Race and sprint points. Grey lines are the other constructors." flush>
                <RoundChart
                  id="compare-teams"
                  title={`Points after each round, ${entrants.map((e) => e.name).join(", ")}`}
                  mode="points"
                  height={340}
                  rounds={prog.rounds}
                  stops={through?.stops}
                  ariaLabel={`Points of ${entrants.map((e) => e.name).join(", ")} after each round`}
                  series={prog.series.map((s) => ({ id: `team-${s.key}`, name: candidates.find((t) => t.id === s.key)!.name, values: s.cumulative, color: colors[ids.indexOf(s.key)] }))}
                />
              </Panel>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Panel level="primary" title="Side by side" flush source={`Calculated from stored results. Purple marks the best value of a row.${fallback ? " The colours tell the constructors apart; their own colours are too close." : ""}`}>
                <MetricMatrix entrants={entrants} metrics={figures} />
              </Panel>
              <div className="space-y-14">
                <Panel title="Who scored the points" source="Points of the drivers for this constructor, sprints included.">
                  <div className="space-y-4">
                    {selected.map((t, i) => (
                      <div key={t.id}>
                        <div className="mb-1.5 flex items-center gap-2 text-[0.8125rem] font-medium">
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
              </div>
            </div>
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
                  href: `/teams/${t.id}?season=${view}`,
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
