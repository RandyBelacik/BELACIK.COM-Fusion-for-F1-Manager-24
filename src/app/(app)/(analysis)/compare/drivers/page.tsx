import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, GitCompareArrows } from "lucide-react";
import { BarCompareChart } from "@/components/charts/bar-compare-chart";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { SERIES_COLORS } from "@/components/charts/palette";
import { PageHeader } from "@/components/layout/page-header";
import { MetricMatrix, type MetricDef } from "@/components/tables/metric-matrix";
import { EntityPicker, ScopeSelect, SourceSelect } from "@/components/ui/entity-picker";
import { ButtonLink, EmptyState, Explain, PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { computeDriverStats, driverStandings, headToHead, pointsProgression } from "@/lib/analytics";
import { driverName, fmtNumber, fmtPercent, fmtPoints, fmtSigned } from "@/lib/format";
import { resolveSeriesColors } from "@/lib/color";
import { getTeamsByIds, listDriversOfSource, loadFacts } from "@/services/data";
import { resolveCompareScope } from "@/services/compare";
import { filterFacts, latestTeamOf } from "@/services/views";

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

async function Compare({ searchParams }: { searchParams: PageProps<"/compare/drivers">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const sc = await resolveCompareScope(sp);
  if (!sc.source) {
    return (
      <div className="space-y-4">
        <PageHeader icon={<GitCompareArrows strokeWidth={1.75} />} title="Compare drivers" />
        <Panel>
          <EmptyState
            icon={<GitCompareArrows className="size-8" strokeWidth={1.25} />}
            title="Nothing to compare yet"
            action={<ButtonLink href="/data/import">Import a save</ButtonLink>}
          />
        </Panel>
      </div>
    );
  }
  const [allDrivers, facts] = await Promise.all([listDriversOfSource(sc.source.id), loadFacts({ sourceId: sc.source.id })]);
  const { results, qualifying } = filterFacts(facts.results, facts.qualifying, sc.scopeSeasonId);
  const teamIds = [...new Set(facts.results.map((r) => r.teamId))];
  const teams = new Map((await getTeamsByIds(teamIds)).map((t) => [t.id, t]));
  const colorOf = (driverId: number) => teams.get(latestTeamOf(driverId, results) ?? latestTeamOf(driverId, facts.results) ?? -1)?.color ?? null;

  const active = new Set(results.map((r) => r.driverId));
  const options = allDrivers
    .filter((d) => facts.results.some((r) => r.driverId === d.id))
    .map((d) => ({
      id: d.id,
      label: driverName(d),
      sublabel: active.has(d.id) ? teams.get(latestTeamOf(d.id, results) ?? -1)?.name : "no results in scope",
      color: colorOf(d.id),
    }));
  // Opening the page without a selection starts from the top two of the scope's standings (real data, shown
  // as a normal selection the user can change); an explicitly emptied selection stays empty.
  const table = driverStandings(results);
  const requested = "ids" in sp ? sc.ids : table.slice(0, 2).map((r) => r.key);
  const ids = requested.filter((id) => options.some((o) => o.id === id));
  const selected = ids.map((id) => allDrivers.find((d) => d.id === id)!);
  const stats = selected.map((d) => computeDriverStats(d.id, results, qualifying));
  // One colour per driver across the matrix key and every chart; teammates never share a hue.
  const seriesColors = resolveSeriesColors(selected.map((d) => ({ color: colorOf(d.id) })), SERIES_COLORS).colors;
  const entrants = selected.map((d, i) => ({ id: d.id, name: d.lastName, color: seriesColors[i] }));
  const scopeLabel = sc.scopeSeasonId ? `${sc.sourceSeasons.find((s) => s.id === sc.scopeSeasonId)?.year} season` : "all seasons";

  const metrics: MetricDef[] = [
    { label: "Starts", values: stats.map((s) => s.starts), format: int },
    { label: "Wins", values: stats.map((s) => s.wins), format: int, better: "high" },
    { label: "Podiums", values: stats.map((s) => s.podiums), format: int, better: "high" },
    { label: "Pole positions", values: stats.map((s) => s.poles), format: int, better: "high" },
    { label: "Points", values: stats.map((s) => s.points), format: fmtPoints, better: "high" },
    {
      label: "Points per start",
      values: stats.map((s) => s.pointsPerStart),
      format: dec2,
      better: "high",
      hint: "Total points (incl. sprint) ÷ main-race starts",
    },
    { label: "Average finish", values: stats.map((s) => s.avgFinish), format: dec1, better: "low", hint: "Classified main-race finishes only" },
    { label: "Average grid", values: stats.map((s) => s.avgGrid), format: dec1, better: "low" },
    { label: "Average qualifying", values: stats.map((s) => s.avgQualifying), format: dec1, better: "low" },
    {
      label: "Positions gained / race",
      values: stats.map((s) => s.avgPositionsGained),
      format: (v) => fmtSigned(v),
      better: "high",
      hint: "Mean grid − finish over classified finishes",
    },
    { label: "Best finish", values: stats.map((s) => s.bestFinish), format: (v) => (v == null ? "—" : `P${v}`), better: "low" },
    { label: "DNFs", values: stats.map((s) => s.dnfs), format: int, better: "low" },
    { label: "DNF rate", values: stats.map((s) => s.dnfRate), format: (v) => fmtPercent(v), better: "low", hint: "DNFs ÷ starts" },
  ];

  const prog = sc.scopeSeasonId ? pointsProgression(results, (r) => r.driverId, ids) : null;
  const pairs = selected.flatMap((a, i) => selected.slice(i + 1).map((b) => ({ a, b, h: headToHead(a.id, b.id, results, qualifying) })));

  // Starting points when nothing is selected: the top of the standings and the leader's teammate battle.
  const sourceId = sc.source.id;
  const nameOf = (id: number) => allDrivers.find((d) => d.id === id)?.lastName ?? "?";
  const leader = table[0]?.key;
  const leaderTeam = leader != null ? latestTeamOf(leader, results) : null;
  const mate = leader != null ? table.find((r) => r.key !== leader && latestTeamOf(r.key, results) === leaderTeam)?.key : undefined;
  const suggestions = [
    table.length >= 2 && { label: "Top two", ids: [table[0]!.key, table[1]!.key] },
    table.length >= 3 && { label: "Top three", ids: table.slice(0, 3).map((r) => r.key) },
    leader != null && mate != null && { label: "Leader vs teammate", ids: [leader, mate] },
  ]
    .filter((x): x is { label: string; ids: number[] } => !!x)
    .map((x) => ({ ...x, names: x.ids.map(nameOf).join(" vs ") }));

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<GitCompareArrows strokeWidth={1.75} />}
        title="Compare drivers"
        description={`${sc.source.name}, ${scopeLabel}. Up to six drivers.`}
        actions={
          <>
            <SourceSelect sources={sc.sources.map((s) => ({ id: s.id, name: s.name }))} value={sc.source.id} />
            <ScopeSelect seasons={sc.sourceSeasons.map((s) => ({ id: s.id, year: s.year }))} value={sc.scope} />
          </>
        }
      />
      <Panel>
        <EntityPicker options={options.map((o) => (ids.includes(o.id) ? { ...o, color: seriesColors[ids.indexOf(o.id)] } : o))} selected={ids} noun="driver" />
      </Panel>

      {selected.length === 0 ? (
        <Panel>
          <EmptyState icon={<GitCompareArrows className="size-8" strokeWidth={1.25} />} title="Select drivers to compare">
            Add two or more drivers above, or start from one of these. Metrics are calculated from the results in the chosen scope.
          </EmptyState>
          {suggestions.length > 0 && (
            <ul className="mx-auto -mt-4 mb-6 grid max-w-3xl gap-2 px-4 sm:grid-cols-3">
              {suggestions.map((sg) => (
                <li key={sg.label}>
                  <Link
                    href={`/compare/drivers?source=${sourceId}&scope=${sc.scope}&ids=${sg.ids.join(",")}`}
                    className="panel-link group block h-full rounded-md border border-line bg-panel px-3.5 py-3"
                  >
                    <span className="text-xs font-medium text-[var(--section)]">{sg.label}</span>
                    <span className="mt-1 flex items-center justify-between gap-2 text-[13px] font-semibold">
                      {sg.names}
                      <ArrowRight className="size-3.5 shrink-0 text-fg-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-5">
            <Panel title="Metrics" subtitle="Best value per row highlighted" flush className="xl:col-span-3">
              <MetricMatrix entrants={entrants} metrics={metrics} />
            </Panel>
            <div className="space-y-4 xl:col-span-2">
              <Panel title="Results count">
                <BarCompareChart
                  ariaLabel="Wins, podiums, poles and DNFs per driver"
                  metrics={["Wins", "Podiums", "Poles", "DNFs"]}
                  entrants={selected.map((d, i) => ({
                    name: d.lastName,
                    color: entrants[i].color,
                    values: [stats[i].wins, stats[i].podiums, stats[i].poles, stats[i].dnfs],
                  }))}
                />
              </Panel>
              <Panel title="Average positions" subtitle="Lower is better">
                <BarCompareChart
                  ariaLabel="Average finish, grid and qualifying position"
                  metrics={["Avg finish", "Avg grid", "Avg qualifying"]}
                  entrants={selected.map((d, i) => ({
                    name: d.lastName,
                    color: entrants[i].color,
                    values: [round(stats[i].avgFinish), round(stats[i].avgGrid), round(stats[i].avgQualifying)],
                  }))}
                />
              </Panel>
            </div>
          </div>

          {prog ? (
            <Panel title="Points progression" subtitle={scopeLabel}>
              <ProgressionChart
                ariaLabel="Cumulative points by round for selected drivers"
                rounds={prog.rounds}
                series={selected.map((d, i) => ({ name: d.lastName, color: entrants[i].color, values: prog.series[i].cumulative }))}
              />
            </Panel>
          ) : (
            <Panel title="Points by season" subtitle="Progression charts are shown when a single season is selected">
              <BarCompareChart
                ariaLabel="Points per season for selected drivers"
                unit="pts"
                metrics={sc.sourceSeasons.map((s) => String(s.year))}
                entrants={selected.map((d, i) => ({
                  name: d.lastName,
                  color: entrants[i].color,
                  values: sc.sourceSeasons.map((s) => {
                    const rs = results.filter((r) => r.seasonId === s.id && r.driverId === d.id);
                    return rs.length ? Math.round(rs.reduce((a, r) => a + r.points, 0) * 10) / 10 : null;
                  }),
                }))}
              />
            </Panel>
          )}

          {pairs.length > 0 && (
            <Panel title="Head-to-head" subtitle="Main races both drivers started" flush>
              <TableWrap>
                <table className="table-data">
                  <thead>
                    <tr>
                      <th>Pairing</th>
                      <th className="r">Shared races</th>
                      <th className="r">Race H2H</th>
                      <th className="r">Neither classified</th>
                      <th className="r">Qualifying H2H</th>
                      <th className="r">As teammates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pairs.map(({ a, b, h }) => (
                      <tr key={`${a.id}-${b.id}`}>
                        <td>
                          {a.lastName} <span className="text-fg-3">vs</span> {b.lastName}
                        </td>
                        <td className="r num">{h.sharedRaces}</td>
                        <td className="r num">
                          <Score a={h.raceAhead[0]} b={h.raceAhead[1]} />
                        </td>
                        <td className="r num text-fg-3">{h.neitherClassified}</td>
                        <td className="r num">
                          <Score a={h.qualifyingAhead[0]} b={h.qualifyingAhead[1]} />
                        </td>
                        <td className="r num">
                          {h.asTeammates.races ? <Score a={h.asTeammates.raceAhead[0]} b={h.asTeammates.raceAhead[1]} /> : <span className="text-fg-3">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <div className="border-t border-line px-4 pb-3">
                <Explain>
                  A classified finish beats a retirement. Races where neither driver was classified are listed separately and not awarded. Comparisons across
                  different teams reflect car performance as much as driver performance.
                </Explain>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

function Score({ a, b }: { a: number; b: number }) {
  return (
    <span>
      <span className={a > b ? "best" : ""}>{a}</span>
      <span className="text-fg-3"> – </span>
      <span className={b > a ? "best" : ""}>{b}</span>
    </span>
  );
}

function round(v: number | null) {
  return v == null ? null : Math.round(v * 100) / 100;
}
