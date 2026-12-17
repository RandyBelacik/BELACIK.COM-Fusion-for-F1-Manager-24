import Link from "next/link";
import { RatingsRadar } from "@/components/charts/radar-chart";
import { FactList, Meter } from "@/components/ui/meter";
import { Explain, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { attributeAverage, median } from "@/lib/analytics";
import { ageAt, fmtDate, fmtLapTime, fmtMoney, fmtNumber, fmtPoints, fmtSeconds, humanize } from "@/lib/format";
import { getDriverExtended, getSnapshot } from "@/services/extended";
import { seatLabel, SERIES_LABEL } from "./labels";

/** Everything the save holds about one driver beyond race results. Renders nothing without extended data. */
export async function DriverExtended({
  driverId,
  sourceId,
  dateOfBirth,
  teamColor,
}: {
  driverId: number;
  sourceId: number;
  dateOfBirth: string | null;
  teamColor: string | null;
}) {
  const [snap, x] = await Promise.all([getSnapshot(sourceId), getDriverExtended(driverId)]);
  if (!snap) return null;
  const attrs = [...x.attributes].sort((a, b) => a.attribute.localeCompare(b.attribute));
  const avg = attributeAverage(x.attributes);
  const c = x.contract;
  const p = x.profile;
  const before = x.records.filter((r) => r.r.scope === "before_game");
  const seasons = x.records.filter((r) => r.r.scope === "season");
  const clean = x.stops.filter((s) => s.incidentDelayMs === 0).map((s) => s.durationMs);

  // Practice: one row per race, FP1–FP3 side by side.
  const practice = new Map<
    number,
    {
      year: number;
      round: number;
      raceName: string;
      s: Record<number, { bestLapMs: number | null; laps: number | null }>;
    }
  >();
  for (const r of x.practice) {
    const e = practice.get(r.raceId) ?? practice.set(r.raceId, { year: r.year, round: r.round, raceName: r.raceName, s: {} }).get(r.raceId)!;
    e.s[r.session] = { bestLapMs: r.bestLapMs, laps: r.laps };
  }

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Driver ratings"
          subtitle={avg != null ? `Average ${fmtNumber(avg, 1)} of 100 (our mean of the nine attributes)` : "Attributes from the save"}
          className="xl:col-span-2"
        >
          {attrs.length ? (
            <div className="grid items-center gap-4 md:grid-cols-2">
              <RatingsRadar
                ariaLabel="Driver attribute profile"
                indicators={attrs.map((a) => ({
                  name: humanize(a.attribute),
                  max: a.max ?? 100,
                }))}
                series={[
                  {
                    name: "Ratings",
                    color: teamColor,
                    values: attrs.map((a) => a.value),
                  },
                ]}
              />
              <div className="space-y-2.5">
                {[...attrs]
                  .sort((a, b) => b.value - a.value)
                  .map((a) => (
                    <Meter key={a.attribute} label={humanize(a.attribute)} value={a.value} max={a.max ?? 100} />
                  ))}
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-fg-3">No ratings stored for this driver.</p>
          )}
        </Panel>
        <div className="grid gap-4">
          <Panel title="Contract" subtitle={snap.asOfDate ? `As of ${fmtDate(snap.asOfDate)}` : undefined}>
            {c ? (
              <FactList
                items={[
                  {
                    label: "Team",
                    value: (
                      <Link href={`/teams/${c.team.id}`} className="inline-flex items-center gap-1.5 hover:text-accent">
                        <TeamSwatch color={c.team.color} /> {c.team.name}
                      </Link>
                    ),
                  },
                  { label: "Seat", value: seatLabel(c.c.positionInTeam) },
                  { label: "Salary per year", value: fmtMoney(c.c.salary) },
                  {
                    label: "Contract ends",
                    value: c.c.endSeason != null ? `End of ${c.c.endSeason}` : "—",
                  },
                  {
                    label: "Signing bonus",
                    value: fmtMoney(c.c.startingBonus),
                  },
                  {
                    label: "Race bonus",
                    value: c.c.raceBonus
                      ? `${fmtMoney(c.c.raceBonus)}${c.c.raceBonusTargetPosition ? ` for P${c.c.raceBonusTargetPosition} or better` : ""}`
                      : "—",
                  },
                ]}
              />
            ) : (
              <p className="text-[13px] text-fg-3">No current F1 contract.</p>
            )}
          </Panel>
          <Panel title="Profile">
            <FactList
              items={[
                {
                  label: "Age",
                  value: ageAt(dateOfBirth, snap.asOfDate) ?? "—",
                },
                { label: "Retirement age", value: p?.retirementAge ?? "—" },
                { label: "Marketability", value: p?.marketability ?? "—" },
                { label: "Aggression", value: p?.aggression ?? "—" },
                {
                  label: "Super licence",
                  value: p?.superLicence == null ? "—" : p.superLicence ? "Yes" : "No",
                },
                { label: "Improvability", value: p?.improvability ?? "—" },
              ]}
            />
          </Panel>
        </div>
      </div>

      {(before.length > 0 || seasons.length > 0) && (
        <Panel title="All-time record" subtitle="From the game's own career statistics, including seasons before this save started" flush>
          <TableWrap>
            <table className="table-data">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Series</th>
                  <th>Team</th>
                  <th className="r">Starts</th>
                  <th className="r">Wins</th>
                  <th className="r">Podiums</th>
                  <th className="r">Poles</th>
                  <th className="r">Fastest laps</th>
                  <th className="r">Points</th>
                  <th className="r">Titles</th>
                  <th className="r">Best finish</th>
                </tr>
              </thead>
              <tbody>
                {[...before, ...seasons].map(({ r, teamName, teamColor: tc }) => (
                  <tr key={r.id}>
                    <td className="text-fg-2">
                      {r.scope === "before_game" ? `Before ${seasons[0]?.r.season ?? "career"}` : <span className="num font-semibold text-fg">{r.season}</span>}
                    </td>
                    <td>{SERIES_LABEL[r.series] ?? `Series ${r.series}`}</td>
                    <td>
                      {teamName ? (
                        <span className="inline-flex items-center gap-1.5 text-fg-2">
                          <TeamSwatch color={tc} /> {teamName}
                        </span>
                      ) : (
                        <span className="text-fg-3">—</span>
                      )}
                    </td>
                    <td className="r num">{r.starts}</td>
                    <td className="r num">{r.wins}</td>
                    <td className="r num">{r.podiums}</td>
                    <td className="r num">{r.poles ?? "—"}</td>
                    <td className="r num">{r.fastestLaps ?? "—"}</td>
                    <td className="r num font-semibold">{fmtPoints(r.points)}</td>
                    <td className="r num">{r.championships ?? "—"}</td>
                    <td className="r num">{r.bestFinish != null ? `P${r.bestFinish}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Practice" subtitle="Best lap and laps run in each free practice session" className="xl:col-span-2" flush>
          {practice.size ? (
            <TableWrap maxHeight={420}>
              <table className="table-data">
                <thead>
                  <tr>
                    <th>Season</th>
                    <th className="r">Rd</th>
                    <th>Grand Prix</th>
                    {[1, 2, 3].map((s) => (
                      <th key={s} className="r">
                        FP{s}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...practice.entries()]
                    .sort((a, b) => b[1].year - a[1].year || a[1].round - b[1].round)
                    .map(([raceId, e]) => (
                      <tr key={raceId}>
                        <td className="num text-fg-3">{e.year}</td>
                        <td className="r num text-fg-3">{e.round}</td>
                        <td>
                          <Link href={`/races/${raceId}`} className="hover:text-accent">
                            {e.raceName}
                          </Link>
                        </td>
                        {[1, 2, 3].map((s) => (
                          <td key={s} className="r num">
                            {e.s[s]?.bestLapMs != null ? (
                              <>
                                {fmtLapTime(e.s[s]!.bestLapMs)} <span className="text-xs text-fg-3">{e.s[s]!.laps ?? "—"} laps</span>
                              </>
                            ) : (
                              <span className="text-fg-3">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <p className="p-4 text-[13px] text-fg-3">No practice sessions recorded.</p>
          )}
        </Panel>
        <Panel title="Pit stops" subtitle="Stops made on this driver's car">
          {x.stops.length ? (
            <>
              <FactList
                items={[
                  { label: "Stops", value: x.stops.length },
                  { label: "Median (clean)", value: fmtSeconds(median(clean)) },
                  {
                    label: "Fastest",
                    value: fmtSeconds(Math.min(...x.stops.map((s) => s.durationMs))),
                  },
                  {
                    label: "With an incident",
                    value: x.stops.length - clean.length,
                  },
                ]}
              />
              <Explain>Stationary time is the sum of the stop&apos;s stages. A clean stop has no incident delay.</Explain>
            </>
          ) : (
            <p className="text-[13px] text-fg-3">No pit stops recorded.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
