import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { HBarChart } from "@/components/charts/hbar-chart";
import { Explain, PageSkeleton, PositionCell, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Stat, StatStrip } from "@/components/ui/stat";
import { PIT_STOP_STAGES } from "@/ingestion/canonical";
import { pitStopSummary } from "@/lib/analytics";
import { fmtPoints, fmtSeconds, humanize } from "@/lib/format";
import { listDriversOfSource, listTeamsOfSource } from "@/services/data";
import { listSeasonPitStops, listStageAverages } from "@/services/extended";
import { loadPaddock, PaddockHeader } from "../shared";

export const metadata: Metadata = { title: "Pit crews" };

export default function PitStopsPage(props: PageProps<"/paddock/pit-stops">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PitStops searchParams={props.searchParams} />
    </Suspense>
  );
}

async function PitStops({ searchParams }: { searchParams: PageProps<"/paddock/pit-stops">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Pit crews", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, all, snapshot } = r.ctx;
  const [{ stops, awards }, stageRows, teams, drivers] = await Promise.all([
    listSeasonPitStops(season.id),
    listStageAverages(season.id),
    listTeamsOfSource(season.sourceId),
    listDriversOfSource(season.sourceId),
  ]);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const driverById = new Map(drivers.map((d) => [d.id, d]));
  const summary = pitStopSummary(stops);

  // Pit crew championship: the game's award points summed per team.
  const champ = [...teamById.values()]
    .map((t) => {
      const mine = awards.filter((a) => a.teamId === t.id);
      return {
        team: t,
        points: mine.reduce((a, x) => a + x.points, 0),
        wins: mine.filter((a) => a.position === 1).length,
        races: mine.length,
      };
    })
    .filter((x) => x.races > 0)
    .sort((a, b) => b.points - a.points || b.wins - a.wins);

  const fastest = [...stops].sort((a, b) => a.durationMs - b.durationMs).slice(0, 10);
  const stages = PIT_STOP_STAGES.filter((s) => stageRows.some((x) => x.stage === s));
  const stageBest = new Map(stages.map((s) => [s, Math.min(...stageRows.filter((x) => x.stage === s).map((x) => x.avgMs))]));
  const races = new Set(stops.map((s) => s.raceId)).size;

  return (
    <div className="space-y-4">
      <PaddockHeader title="Pit crews" season={season} all={all} asOf={snapshot.asOfDate} />
      {stops.length === 0 ? (
        <Panel>
          <p className="text-[13px] text-fg-3">No pit stops recorded in {season.year}.</p>
        </Panel>
      ) : (
        <>
          <StatStrip cols={4}>
            <Stat label="Pit crews" value={stops.length} hint={`${races} race${races === 1 ? "" : "s"}`} />
            <Stat
              label="Fastest stop"
              value={fmtSeconds(fastest[0]?.durationMs ?? null, 2)}
              hint={fastest[0] ? `${teamById.get(fastest[0].teamId)?.name}, ${fastest[0].raceName}` : undefined}
            />
            <Stat
              label="Best crew (median)"
              value={summary[0] ? (teamById.get(summary[0].teamId)?.name ?? "—") : "—"}
              hint={summary[0] ? fmtSeconds(summary[0].medianCleanMs, 2) : undefined}
            />
            <Stat label="Stops with an incident" value={summary.reduce((a, x) => a + x.withIncident, 0)} tone="warn" />
          </StatStrip>

          <div className="grid gap-4 xl:grid-cols-5">
            <Panel title="Pit crew championship" subtitle="Fastest pit stop award points" className="xl:col-span-2" flush>
              <TableWrap>
                <table className="table-data">
                  <thead>
                    <tr>
                      <th className="r">Pos</th>
                      <th>Team</th>
                      <th className="r">Race wins</th>
                      <th className="r">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {champ.map((c, i) => (
                      <tr key={c.team.id}>
                        <td className="r">
                          <PositionCell position={i + 1} />
                        </td>
                        <td>
                          <Link href={`/teams/${c.team.id}`} className="inline-flex items-center gap-1.5 hover:text-accent">
                            <TeamSwatch color={c.team.color} /> {c.team.name}
                          </Link>
                        </td>
                        <td className="r num">{c.wins}</td>
                        <td className="r num font-semibold">{fmtPoints(c.points)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
            <Panel title="Median clean stop" subtitle="Stationary time, stops without an incident" className="xl:col-span-3">
              <HBarChart
                ariaLabel="Median clean pit stop time by team"
                rows={summary.map((s) => ({
                  label: teamById.get(s.teamId)?.name ?? String(s.teamId),
                  value: s.medianCleanMs != null ? s.medianCleanMs / 1000 : null,
                  color: teamById.get(s.teamId)?.color,
                }))}
                unit=" s"
                digits={2}
                min={2}
              />
            </Panel>
          </div>

          <Panel title="Crew performance" flush>
            <TableWrap>
              <table className="table-data">
                <thead>
                  <tr>
                    <th>Team</th>
                    <th className="r">Stops</th>
                    <th className="r">Median (clean)</th>
                    <th className="r" title="Interquartile range of clean stops: lower is more consistent">Spread (IQR)</th>
                    <th className="r">Fastest</th>
                    <th className="r">Mean incl. delays</th>
                    <th className="r">Under 2.5 s</th>
                    <th className="r">With incident</th>
                    <th className="r">Incident rate</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.map((s) => {
                    const t = teamById.get(s.teamId);
                    return (
                      <tr key={s.teamId}>
                        <td className="font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <TeamSwatch color={t?.color ?? null} /> {t?.name}
                          </span>
                        </td>
                        <td className="r num">{s.stops}</td>
                        <td className="r num font-semibold">{fmtSeconds(s.medianCleanMs, 2)}</td>
                        <td className="r num text-fg-2">{fmtSeconds(s.iqrCleanMs, 2)}</td>
                        <td className="r num">{fmtSeconds(s.fastestMs, 2)}</td>
                        <td className="r num text-fg-2">{fmtSeconds(s.meanMs, 2)}</td>
                        <td className="r num">{s.under2_5s}</td>
                        <td className={`r num ${s.withIncident ? "text-warn" : "text-fg-3"}`}>{s.withIncident}</td>
                        <td className="r num text-fg-2">{s.incidentRate == null ? "—" : `${Math.round(s.incidentRate * 100)}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          </Panel>

          <div className="grid gap-4 xl:grid-cols-5">
            <Panel title="Average time per stage" subtitle="Seconds; fastest crew in each stage highlighted" className="xl:col-span-5" flush>
              <TableWrap>
                <table className="table-data">
                  <thead>
                    <tr>
                      <th>Team</th>
                      {stages.map((s) => (
                        <th key={s} className="r">
                          {humanize(s)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {summary.map((s) => {
                      const t = teamById.get(s.teamId);
                      return (
                        <tr key={s.teamId}>
                          <td className="font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              <TeamSwatch color={t?.color ?? null} /> {t?.name}
                            </span>
                          </td>
                          {stages.map((st) => {
                            const v = stageRows.find((x) => x.teamId === s.teamId && x.stage === st)?.avgMs;
                            return (
                              <td key={st} className={`r num ${v != null && v === stageBest.get(st) ? "font-semibold text-accent" : ""}`}>
                                {v != null ? (v / 1000).toFixed(3) : "—"}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
            <Panel title="Fastest stops of the season" className="xl:col-span-5" flush>
              <TableWrap>
                <table className="table-data">
                  <thead>
                    <tr>
                      <th className="r">#</th>
                      <th>Driver</th>
                      <th>Race</th>
                      <th className="r">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fastest.map((s, i) => {
                      const t = teamById.get(s.teamId);
                      const d = driverById.get(s.driverId);
                      return (
                        <tr key={s.id}>
                          <td className="r num text-fg-3">{i + 1}</td>
                          <td>
                            <span className="inline-flex items-center gap-1.5">
                              <TeamSwatch color={t?.color ?? null} /> {d?.lastName ?? "—"}
                            </span>
                          </td>
                          <td>
                            <Link href={`/races/${s.raceId}`} className="text-fg-2 hover:text-accent">
                              R{s.round} {s.raceName}
                            </Link>
                          </td>
                          <td className="r num font-semibold">{fmtSeconds(s.durationMs, 2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
          </div>
          <Explain>
            Stationary time is the sum of the stop&apos;s stage durations as recorded by the game; an incident adds a separate delay. The median uses only stops
            without an incident so one fumble does not hide a crew&apos;s usual pace. Stage averages include only stages that took time.
          </Explain>
        </>
      )}
    </div>
  );
}
