import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoundChart } from "@/components/charts/round-chart";
import { StripRows, VersusBar } from "@/components/charts/rows";
import { SERIES_COLORS, seriesCss } from "@/components/charts/palette";
import { Welcome } from "@/components/layout/welcome";
import { Duel, Places, Pushes } from "@/components/stage/versus";
import { VersusLight } from "@/components/stage/versus-light";
import { driverDuel, spanText } from "@/components/stage/people";
import { Stage } from "@/components/stage/stage";
import { MetricMatrix, type MetricDef } from "@/components/tables/metric-matrix";
import { EntityPicker } from "@/components/ui/entity-picker";
import { EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import {
  bandGains,
  computeDriverStats,
  countThrough,
  driverStandings,
  finishDistribution,
  gridAdjustedGain,
  headToHead,
  mean,
  median,
  medianGap,
  medianOf,
  orderFromStages,
  pointsProgression,
  poleGaps,
  raceGaps,
  scoringRate, sponsorTargets,
  teammateGaps,
  TEAMMATE_MARGIN_MIN,
} from "@/lib/analytics";
import { resolveSeriesColors } from "@/lib/color";
import { driverName, fmtMargin, fmtNumber, fmtPercent, fmtPoints, fmtSigned } from "@/lib/format";
import { resolveCompareScope } from "@/services/compare";
import { getRacesByIds, getTeamsByIds, listDriversOfSource, loadFacts } from "@/services/data";
import { latestTeamOf, shortNames } from "@/services/views";

export const metadata: Metadata = { title: "Compare drivers" };

export default function CompareDriversPage(props: PageProps<"/compare/drivers">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Compare searchParams={props.searchParams} />
    </Suspense>
  );
}

const int = (v: number | null) => fmtNumber(v);
const dec1 = (v: number | null) => fmtNumber(v, 1);
const dec2 = (v: number | null) => fmtNumber(v, 2);
const pct2 = (v: number | null) => (v == null ? "—" : `${fmtNumber(v, 2)} %`);

async function Compare({ searchParams }: { searchParams: PageProps<"/compare/drivers">["searchParams"] }) {
  await connection();
  const { season, seasons, whole, view, ids: requested } = await resolveCompareScope(await searchParams);
  if (!season) return <Welcome />;
  const [allDrivers, facts] = await Promise.all([listDriversOfSource(season.sourceId), loadFacts({ sourceId: season.sourceId })]);
  const inScope = <T extends { seasonId: number }>(rows: T[]) => (whole ? rows : rows.filter((r) => r.seasonId === season.id));
  const results = inScope(facts.results);
  const qualifying = inScope(facts.qualifying);
  const stages = inScope(facts.stages);
  const sprints = orderFromStages(stages, "sprint");
  const teams = new Map((await getTeamsByIds([...new Set(facts.results.map((r) => r.teamId))])).map((t) => [t.id, t]));
  const teamOf = (id: number) => teams.get(latestTeamOf(id, results) ?? latestTeamOf(id, facts.results) ?? -1);

  const table = driverStandings(results);
  const raced = new Set(facts.results.map((r) => r.driverId));
  const active = new Set(results.map((r) => r.driverId));
  const candidates = allDrivers.filter((d) => raced.has(d.id));
  const short = shortNames(candidates);
  // Without a selection the page starts with the first two of the standings; an emptied selection stays empty.
  const ids = (requested ?? table.slice(0, 2).map((r) => r.key)).filter((id) => raced.has(id));
  const selected = ids.map((id) => candidates.find((d) => d.id === id)!);
  const { colors, fallback } = resolveSeriesColors(ids.map((id) => ({ color: teamOf(id)?.color, team: teamOf(id)?.id })), SERIES_COLORS);
  const css = colors.map((c, i) => seriesCss(c, `driver-${ids[i]}`));
  const entrants = ids.map((id, i) => ({ id, name: short.get(id)!, color: css[i] }));
  const options = candidates.map((d) => {
    const i = ids.indexOf(d.id);
    return { id: d.id, label: driverName(d), sublabel: active.has(d.id) ? teamOf(d.id)?.name : "did not race in this scope", color: i < 0 ? (teamOf(d.id)?.color ?? null) : css[i] };
  });

  const stats = ids.map((id) => computeDriverStats(id, results, qualifying));
  const rate = ids.map((id) => scoringRate(id, results));
  const spread = ids.map((id) => finishDistribution(id, results));
  const bands = bandGains(results);
  // The game keeps qualifying for a few weekends only, so its rows say how many of the races they rest on.
  const weekends = new Set(results.map((r) => r.raceId)).size;
  const timed = new Set(qualifying.map((q) => q.raceId)).size;
  const metrics: MetricDef[] = [
    { group: "Results", label: "Points", values: stats.map((s) => s.points), format: fmtPoints, better: "high", hint: "Race and sprint points" },
    { label: "Starts", values: stats.map((s) => s.starts), format: int },
    { label: "Wins", values: stats.map((s) => s.wins), format: int, better: "high" },
    { label: "Podiums", values: stats.map((s) => s.podiums), format: int, better: "high" },
    { label: "Race points per start", values: rate.map((r) => r.racePointsPerStart), format: dec2, better: "high", hint: "Main-race points divided by starts; sprint points left out" },
    { label: "Starts in the points", values: rate.map((r) => r.pointsFinishRate), format: (v) => fmtPercent(v, 0), better: "high" },
    { label: "Average finish", values: stats.map((s) => s.avgFinish), format: dec1, better: "low", hint: "Classified finishes only" },
    { label: "Middle half of finishes", values: spread.map((d) => d?.iqr ?? null), format: (v) => (v == null ? "—" : `${fmtNumber(v, 1)} places`), better: "low", hint: "Interquartile range of classified finishes: smaller is more consistent" },
    { group: timed < weekends ? `Qualifying, stored for ${timed} of ${weekends} weekends` : "Qualifying", label: "Pole positions", values: stats.map((s) => s.poles), format: int, better: "high", hint: "Unknown when the save no longer holds a qualifying session the driver took part in" },
    { label: "Median gap to pole", values: ids.map((id) => medianGap(poleGaps(id, qualifying))), format: pct2, better: "low", hint: "Sessions with stored laps" },
    ...(sprints.length ? [{ label: "Average place in sprint qualifying", values: ids.map((id) => mean(sprints.filter((q) => q.driverId === id).map((q) => q.position))), format: dec1, better: "low" as const, hint: "Place in the last stage a driver took part in" }] : []),
    { group: "Race", label: "Average grid", values: stats.map((s) => s.avgGrid), format: dec1, better: "low", hint: "Place on the starting grid of every race" },
    { label: "Median race pace to the winner", values: ids.map((id) => medianOf(raceGaps(id, results))), format: pct2, better: "low", hint: "Average lap over the whole race, stops and safety cars included" },
    { label: "Places gained for the grid slot", values: ids.map((id) => gridAdjustedGain(id, results, bands)?.value ?? null), format: (v) => fmtSigned(v, 1), better: "high", hint: "Per race, compared with drivers who started from the same part of the grid" },
    { label: "Sponsor targets met", values: ids.map((id) => sponsorTargets(id, results)?.rate.rate ?? null), format: (v) => fmtPercent(v, 0), better: "high", hint: "Races in which the finish the sponsor asked for was reached, by the game's own count; from five races on" },
    { label: "Retirements", values: stats.map((s) => s.dnfs), format: int, better: "low" },
  ];

  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => ({ a, b, h: headToHead(a, b, results, qualifying), gap: medianGap(teammateGaps(a, b, stages)) })));
  // Over a career the rounds are counted through.
  const through = whole ? countThrough(results, new Map(seasons.map((x) => [x.id, x.year]))) : null;
  const prog = pointsProgression(through?.results ?? results, (r) => r.driverId);
  const cars = Math.max(20, ...results.map((r) => r.finishPosition ?? 0));

  // The first two chosen stand against each other in the opening; every other pair is a link below.
  const span = whole ? spanText(seasons.map((s) => s.year)) : String(season.year);
  const first = pairs[0];
  const races = new Map(first ? (await getRacesByIds([...new Set(results.filter((r) => r.driverId === first.a).map((r) => r.raceId))])).map((r) => [r.id, r.name]) : []);
  const side = (i: number) => ({ id: ids[i], name: short.get(ids[i])!, color: colors[i] });
  const duel = first && driverDuel(results, side(0), side(1), (r) => races.get(r) ?? "", new Map(seasons.map((s) => [s.id, s.year])));
  // What stands above in large type is not repeated in the table of two.
  const figures = duel && ids.length === 2 ? metrics.filter((m) => !["Points", "Wins", "Podiums"].includes(m.label)).map((m, i) => (i ? m : { ...m, group: "Results" })) : metrics;
  const finishes = (id: number) => results.flatMap((r) => (r.driverId === id && r.session === "race" && r.finishPosition != null ? [r.finishPosition] : []));
  const duelHref = (a: number, b: number) => `/compare/drivers?season=${view}&ids=${[a, b, ...ids.filter((id) => id !== a && id !== b)].join(",")}`;

  return (
    <>
      {duel ? (
        <Duel
          a={{ first: selected[0].firstName, name: selected[0].lastName, color: colors[0] }}
          b={{ first: selected[1].firstName, name: selected[1].lastName, color: colors[1] }}
          score={{ label: "races ahead", a: first.h.raceAhead[0], b: first.h.raceAhead[1] }}
          kicker={`Compare drivers, ${span}`}
          art={<VersusLight data={duel} label={`${driverName(selected[0])} against ${driverName(selected[1])} in ${duel.rows.length} races both started, ${span}. The figures below hold the same.`} />}
          reads="Every pillar is a race and stands on the side of the one who finished ahead. It moves the border one step towards the other; the last race is nearest."
        />
      ) : (
        <Stage title="Compare drivers" kicker={span} description={selected.length > 1 ? "The first two chosen have no race together here." : "Two of them meet in every race both started."} />
      )}
      <div className="space-y-14">
        <EntityPicker options={options} selected={ids} noun="driver" />
        {!selected.length ? (
          <EmptyState title="Choose drivers to compare">Up to five drivers of this career.</EmptyState>
        ) : (
          <>
            {duel && (
              <Pushes
                a={side(0)}
                b={side(1)}
                rows={[
                  { label: "Points", a: stats[0].points, b: stats[1].points, text: fmtPoints },
                  { label: "Wins", a: stats[0].wins, b: stats[1].wins },
                  { label: "Podiums", a: stats[0].podiums, b: stats[1].podiums },
                  { label: "Poles", a: stats[0].poles, b: stats[1].poles },
                  { label: "Ahead in qualifying", a: first.h.sharedQualifying ? first.h.qualifyingAhead[0] : null, b: first.h.sharedQualifying ? first.h.qualifyingAhead[1] : null, note: first.h.sharedQualifying < first.h.sharedRaces ? `stored for ${first.h.sharedQualifying} of ${first.h.sharedRaces} races` : undefined },
                ]}
              />
            )}
            {duel && (
              <Panel title="Where they finish" subtitle="Classified finishes at every place">
                <Places a={{ ...side(0), places: finishes(ids[0]) }} b={{ ...side(1), places: finishes(ids[1]) }} last={cars} />
              </Panel>
            )}
            {prog.rounds.length > 1 && (
              <Panel title={whole ? "Points over the career" : "Points, round by round"} source="Race and sprint points. Grey lines are the other drivers." flush>
                <RoundChart
                  id="compare-drivers"
                  title={`Points after each round, ${entrants.map((e) => e.name).join(", ")}`}
                  mode="points"
                  height={340}
                  rounds={prog.rounds}
                  stops={through?.stops}
                  ariaLabel={`Points of ${entrants.map((e) => e.name).join(", ")} after each round`}
                  series={prog.series.map((s) => ({ id: `driver-${s.key}`, name: short.get(s.key)!, values: s.cumulative, color: colors[ids.indexOf(s.key)] }))}
                />
              </Panel>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Panel
                level="primary"
                title="Side by side"
                flush
                source={`Calculated from stored results. Purple marks the best value of a row. ${fallback ? "The colours tell the drivers apart and are not team colours. " : ""}Drivers in different cars are compared with their cars.`}
              >
                <MetricMatrix entrants={entrants} metrics={figures} />
              </Panel>
              <div className="space-y-14">
                {(pairs.length > 1 || pairs.some((x) => x.h.asTeammates.races > 0)) && (
                  <Panel title="Head to head" source="Main races both started. A classified finish beats a retirement; a race neither finished counts for nobody.">
                    <div className="space-y-4">
                      {pairs.map(({ a, b, h, gap }) => {
                        const mates = h.asTeammates;
                        const margin = mates.finishMargins.length >= TEAMMATE_MARGIN_MIN ? median(mates.finishMargins) : null;
                        return (
                          <div key={`${a}-${b}`}>
                            <div className="mb-1 flex justify-between gap-2 text-[0.8125rem]">
                              {pairs.length > 1 && h.sharedRaces > 0 && !(a === ids[0] && b === ids[1]) ? (
                                <Link href={duelHref(a, b)} title="Show this pair above" className="font-medium underline decoration-line-strong underline-offset-4 hover:text-accent">{short.get(a)} against {short.get(b)}</Link>
                              ) : (
                                <span className="font-medium">{short.get(a)} against {short.get(b)}</span>
                              )}
                              {mates.races > 0 && <span className="text-xs text-fg-3">{mates.races === h.sharedRaces ? "teammates" : `teammates in ${mates.races} of ${h.sharedRaces} races`}</span>}
                            </div>
                            {h.sharedRaces ? (
                              <VersusBar label="Races" a={h.raceAhead[0]} b={h.raceAhead[1]} note={margin == null ? undefined : fmtMargin(margin, "places")} />
                            ) : (
                              <p className="text-xs text-fg-3">No race together in this scope.</p>
                            )}
                            {h.sharedQualifying > 0 && <VersusBar label={h.sharedQualifying < h.sharedRaces ? `Qualifying (${h.sharedQualifying})` : "Qualifying"} a={h.qualifyingAhead[0]} b={h.qualifyingAhead[1]} note={gap == null ? undefined : fmtMargin(gap, "%")} />}
                          </div>
                        );
                      })}
                    </div>
                  </Panel>
                )}
                {!(duel && ids.length === 2) && spread.some(Boolean) && (
                  <Panel chart={{ id: "finish-spread", marks: false }} title="Where they finish" source="One dot per classified finish, the line is the median. From five finishes on.">
                    <StripRows
                      invert
                      min={1}
                      max={cars}
                      labelWidth="8rem"
                      valueWidth="7.5rem"
                      ticks={[1, 5, 10, 15, 20].map((p) => ({ at: p, label: `P${p}` }))}
                      rows={ids.flatMap((id, i) => {
                        const d = spread[i];
                        const values = results.filter((r) => r.driverId === id && r.session === "race" && r.finishPosition != null).map((r) => r.finishPosition!);
                        return d ? [{ key: id, label: short.get(id)!, color: css[i], dot: css[i], values, median: d.median, text: `P${fmtNumber(d.median, Number.isInteger(d.median) ? 0 : 1)}`, sub: `${d.classified} of ${d.starts}` }] : [];
                      })}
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
                          const mine = results.filter((r) => r.seasonId === s.id && r.driverId === id);
                          return mine.length ? mine.reduce((a, r) => a + r.points, 0) : null;
                        }),
                      }))}
                    />
                  </Panel>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
