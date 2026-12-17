import Link from "next/link";
import { SERIES_COLORS } from "@/components/charts/palette";
import { Explain, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { PIT_STOP_STAGES } from "@/ingestion/canonical";
import { fmtLapTime, fmtSeconds, humanize } from "@/lib/format";
import { getRaceExtended } from "@/services/extended";

const STAGE_COLOR = Object.fromEntries(PIT_STOP_STAGES.map((s, i) => [s, SERIES_COLORS[i % SERIES_COLORS.length]]));

/** Practice sessions and pit stops of one race weekend. Renders nothing when the race has neither. */
export async function RaceExtended({ raceId }: { raceId: number }) {
  const x = await getRaceExtended(raceId);
  if (!x.practice.length && !x.stops.length) return null;

  const sessions = [1, 2, 3].map((n) => x.practice.filter((p) => p.p.session === n)).filter((s) => s.length);
  const stagesByStop = new Map<number, { stage: string; durationMs: number }[]>();
  for (const s of x.stages) (stagesByStop.get(s.pitStopId) ?? stagesByStop.set(s.pitStopId, []).get(s.pitStopId)!).push(s);
  // Scale bars to the 90th percentile stop so normal stops stay readable; slower stops run off the end.
  const sortedStops = x.stops.map((s) => s.s.durationMs).sort((a, b) => a - b);
  const maxStop = Math.max(1, (sortedStops[Math.floor(sortedStops.length * 0.9)] ?? 1) * 1.25);
  const usedStages = PIT_STOP_STAGES.filter((st) => x.stages.some((s) => s.stage === st && s.durationMs > 0));

  return (
    <>
      {sessions.length > 0 && (
        <div className="grid gap-4 xl:grid-cols-3">
          {sessions.map((rows) => {
            const best = rows[0]?.p.bestLapMs ?? null;
            return (
              <Panel key={rows[0].p.session} title={`Free practice ${rows[0].p.session}`} subtitle="Best lap per driver" flush>
                <TableWrap maxHeight={480}>
                  <table className="table-data">
                    <thead>
                      <tr>
                        <th className="r">Pos</th>
                        <th>Driver</th>
                        <th className="r">Best lap</th>
                        <th className="r">Gap</th>
                        <th className="r">Laps</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ p, driver, team }, i) => (
                        <tr key={p.id}>
                          <td className="r num text-fg-3">{p.bestLapMs != null ? i + 1 : "—"}</td>
                          <td>
                            <Link href={`/drivers/${driver.id}`} className="inline-flex items-center gap-1.5 hover:text-accent">
                              <TeamSwatch color={team.color} /> {driver.lastName}
                            </Link>
                          </td>
                          <td className="r num">{fmtLapTime(p.bestLapMs)}</td>
                          <td className="r num text-fg-3">
                            {p.bestLapMs != null && best != null && i > 0 ? `+${((p.bestLapMs - best) / 1000).toFixed(3)}` : ""}
                          </td>
                          <td className="r num text-fg-2">{p.laps ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </Panel>
            );
          })}
        </div>
      )}

      {x.stops.length > 0 && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Panel title="Pit stops" subtitle="Fastest first; the bar shows where the time went" className="xl:col-span-2" flush>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line px-4 py-2 text-xs text-fg-2">
              {usedStages.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-[1px]" style={{ background: STAGE_COLOR[s] }} /> {humanize(s)}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-[1px] bg-neg" /> Incident delay
              </span>
            </div>
            <TableWrap maxHeight={520}>
              <table className="table-data">
                <thead>
                  <tr>
                    <th>Driver</th>
                    <th className="r">Lap</th>
                    <th className="r">Stationary</th>
                    <th className="w-2/5">Breakdown</th>
                  </tr>
                </thead>
                <tbody>
                  {x.stops.map(({ s, driver, team }) => {
                    const stages = (stagesByStop.get(s.id) ?? [])
                      .filter((st) => st.durationMs > 0)
                      .sort((a, b) => PIT_STOP_STAGES.indexOf(a.stage as never) - PIT_STOP_STAGES.indexOf(b.stage as never));
                    return (
                      <tr key={s.id}>
                        <td>
                          <span className="inline-flex items-center gap-1.5">
                            <TeamSwatch color={team.color} /> {driver.lastName}
                            {s.stop > 1 && <span className="text-xs text-fg-3">stop {s.stop}</span>}
                          </span>
                        </td>
                        <td className="r num text-fg-2">{s.lap ?? "—"}</td>
                        <td className="r num font-semibold">
                          {fmtSeconds(s.durationMs, 2)}
                          {s.incidentDelayMs > 0 && <span className="ml-1 text-xs font-normal text-neg">+{(s.incidentDelayMs / 1000).toFixed(1)}</span>}
                        </td>
                        <td>
                          <span
                            className="flex h-2.5 overflow-hidden rounded-sm bg-elevated"
                            role="img"
                            aria-label={stages.map((st) => `${humanize(st.stage)} ${(st.durationMs / 1000).toFixed(2)} s`).join(", ")}
                          >
                            {stages.map((st) => (
                              <span
                                key={st.stage}
                                className="shrink-0"
                                style={{
                                  width: `${(st.durationMs / maxStop) * 100}%`,
                                  background: STAGE_COLOR[st.stage],
                                }}
                              />
                            ))}
                            {s.incidentDelayMs > 0 && (
                              <span
                                className="shrink-0 bg-neg"
                                style={{
                                  width: `${(s.incidentDelayMs / maxStop) * 100}%`,
                                }}
                              />
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          </Panel>
          <Panel title="Fastest pit stop award" subtitle="Quickest stop of each car in the race" flush>
            {x.awards.length ? (
              <TableWrap>
                <table className="table-data">
                  <thead>
                    <tr>
                      <th className="r">Pos</th>
                      <th>Car</th>
                      <th className="r">Time</th>
                      <th className="r">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {x.awards.map(({ a, team, driver }) => (
                      <tr key={a.id}>
                        <td className="r num text-fg-3">{a.position}</td>
                        <td>
                          <span className="inline-flex items-center gap-1.5">
                            <TeamSwatch color={team.color} /> {driver?.lastName ?? team.name}
                          </span>
                        </td>
                        <td className="r num">{fmtSeconds(a.timeMs, 2)}</td>
                        <td className="r num font-semibold">{a.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <p className="p-4 text-[13px] text-fg-3">No award results stored.</p>
            )}
            <div className="px-4 pb-3">
              <Explain>Points are the game&apos;s pit crew championship points for this race.</Explain>
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}
