import type { Metadata } from "next";
import { RecordVisit } from "@/components/layout/record-visit";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PointsPerRoundChart } from "@/components/charts/points-bar-chart";
import { TeamExtended } from "@/components/extended/team-extended";
import { ProfileHero } from "@/components/layout/profile-hero";
import { FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { Explain, PageSkeleton, PositionCell, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Stat, StatStrip } from "@/components/ui/stat";
import { computeTeamStats, constructorStandings } from "@/lib/analytics";
import { onLight } from "@/lib/color";
import { driverName, fmtNumber, fmtPercent, fmtPoints } from "@/lib/format";
import { getDriversByIds, getTeam, listSeasons, loadFacts } from "@/services/data";
import { GitCompareArrows, Shield } from "lucide-react";

export const metadata: Metadata = { title: "Constructor profile" };

export default function TeamPage(props: PageProps<"/teams/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Team params={props.params} />
    </Suspense>
  );
}

async function Team({ params }: { params: PageProps<"/teams/[id]">["params"] }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const row = await getTeam(id);
  if (!row) notFound();
  const t = row.team;
  const [{ results }, allSeasons] = await Promise.all([loadFacts({ sourceId: t.sourceId }), listSeasons()]);
  const seasonsById = new Map(allSeasons.map((s) => [s.id, s]));
  const mine = results.filter((r) => r.teamId === id);
  const career = computeTeamStats(id, results);
  const drivers = new Map((await getDriversByIds([...new Set(mine.map((r) => r.driverId))])).map((d) => [d.id, d]));
  const seasonIds = [...new Set(mine.map((r) => r.seasonId))].sort((a, b) => (seasonsById.get(a)?.year ?? 0) - (seasonsById.get(b)?.year ?? 0));

  const perSeason = seasonIds.map((sid) => {
    const sr = results.filter((r) => r.seasonId === sid);
    return { season: seasonsById.get(sid)!, stats: computeTeamStats(id, sr), pos: constructorStandings(sr).find((s) => s.key === id)?.position ?? null };
  });
  const latest = perSeason.at(-1);
  const latestRounds = latest ? [...new Set(results.filter((r) => r.seasonId === latest.season.id).map((r) => r.round))].sort((a, b) => a - b) : [];
  const perRound = latestRounds.map((round) => {
    const rs = mine.filter((r) => r.seasonId === latest!.season.id && r.round === round);
    return rs.length ? Math.round(rs.reduce((a, r) => a + r.points, 0) * 10) / 10 : null;
  });

  const latestMine = latest ? mine.filter((r) => r.seasonId === latest.season.id) : [];
  const lineup = [...new Set(latestMine.map((r) => r.driverId))]
    .map((did) => ({ driver: drivers.get(did)!, points: latestMine.filter((r) => r.driverId === did).reduce((a, r) => a + r.points, 0) }))
    .filter((l) => l.driver)
    .sort((a, b) => b.points - a.points)
    .slice(0, 4);
  const initials = t.name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !/^(F1|Racing|Team)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

  return (
    <div className="space-y-4">
      <RecordVisit kind="team" label={row.team.name} detail={row.sourceName} href={`/teams/${id}`} />
      <ProfileHero
        eyebrow={
          <span className="flex items-center gap-2">
            <Shield className="size-3.5" aria-hidden /> Constructor <FixtureBadge kind={row.sourceKind} />
          </span>
        }
        title={t.name}
        color={t.color}
        watermark={initials}
        meta={[
          { label: "Base", value: t.nationality },
          { label: "Seasons", value: perSeason.length ? String(perSeason.length) : null },
          {
            label: latest?.season.status === "completed" ? `${latest.season.year} result` : `${latest?.season.year ?? ""} standing`,
            value: latest?.pos ? `P${latest.pos}` : null,
          },
          { label: "Career", value: row.sourceName },
        ]}
        actions={
          <Link
            href={`/compare/teams?ids=${id}`}
            className="glass inline-flex h-8 items-center gap-1.5 px-3 text-[13px] font-medium transition-colors hover:bg-white/15"
          >
            <GitCompareArrows className="size-4" aria-hidden /> Compare
          </Link>
        }
      >
        {lineup.length > 0 && (
          <div className="glass min-w-64 p-3.5">
            <div className="text-xs font-medium text-white/60">{latest!.season.year} line-up</div>
            <ul className="mt-2 space-y-1.5">
              {lineup.map(({ driver, points }) => (
                <li key={driver.id} className="flex items-baseline justify-between gap-6 text-sm">
                  <Link href={`/drivers/${driver.id}`} className="font-semibold hover:underline">
                    {driverName(driver)}
                  </Link>
                  <span className="num text-white/70">{fmtPoints(points)} pts</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ProfileHero>
      <StatStrip cols={6}>
        <Stat label="Race weekends" value={career.raceWeekends} />
        <Stat
          label="Wins"
          value={career.wins}
          tone={career.wins ? "accent" : undefined}
          hint={`${career.oneTwos} one-two finish${career.oneTwos === 1 ? "" : "es"}`}
        />
        <Stat label="Podiums" value={career.podiums} />
        <Stat label="Points" value={fmtPoints(career.points)} hint={`${fmtNumber(career.pointsPerRace, 2)} per race`} />
        <Stat label="Avg finish" value={fmtNumber(career.avgFinish, 1)} hint="classified entries" />
        <Stat label="DNFs" value={career.dnfs} hint={`of ${career.entries} entries`} />
      </StatStrip>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Season by season" className="xl:col-span-2" flush>
          <TableWrap>
            <table className="table-data">
              <thead>
                <tr>
                  <th>Season</th>
                  <th>Drivers (points share)</th>
                  <th className="r">Champ.</th>
                  <th className="r">Wins</th>
                  <th className="r">Podiums</th>
                  <th className="r">Pts / race</th>
                  <th className="r">Pts</th>
                </tr>
              </thead>
              <tbody>
                {perSeason.map((s) => (
                  <tr key={s.season.id}>
                    <td>
                      <Link href={`/seasons/${s.season.id}`} className="num font-semibold hover:text-accent">
                        {s.season.year}
                      </Link>{" "}
                      {s.season.status === "in_progress" && <StatusBadge status="in_progress" />}
                    </td>
                    <td className="text-fg-2">
                      {s.stats.driverContribution.map((c) => (
                        <Link key={c.driverId} href={`/drivers/${c.driverId}`} className="mr-3 hover:text-accent">
                          {drivers.get(c.driverId)?.lastName} <span className="num text-xs text-fg-3">{fmtPercent(c.share, 0)}</span>
                        </Link>
                      ))}
                    </td>
                    <td className="r">
                      <PositionCell position={s.pos} />
                    </td>
                    <td className="r num">{s.stats.wins}</td>
                    <td className="r num">{s.stats.podiums}</td>
                    <td className="r num text-fg-2">{fmtNumber(s.stats.pointsPerRace, 2)}</td>
                    <td className="r num font-semibold">{fmtPoints(s.stats.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
        <Panel title="Driver contribution" subtitle="All seasons, share of team points">
          <ul className="space-y-3">
            {career.driverContribution.map((c) => {
              const d = drivers.get(c.driverId);
              return (
                <li key={c.driverId}>
                  <div className="flex justify-between text-[13px]">
                    <Link href={`/drivers/${c.driverId}`} className="hover:text-accent">
                      {d ? driverName(d) : c.driverId}
                    </Link>
                    <span className="num text-fg-2">
                      {fmtPoints(c.points)} pts, {fmtPercent(c.share, 0)}
                    </span>
                  </div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-elevated">
                    <div className="h-full" style={{ width: `${(c.share ?? 0) * 100}%`, background: onLight(t.color, "#0e7297") }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <Explain>Contribution uses the results each driver scored while representing this team only.</Explain>
        </Panel>
      </div>

      {latest && (
        <Panel title={`Points per round, ${latest.season.year}`} subtitle="Both cars, race + sprint">
          <PointsPerRoundChart ariaLabel="Team points per round" labels={latestRounds.map((r) => `R${r}`)} values={perRound} color={t.color} />
        </Panel>
      )}

      <Suspense fallback={null}>
        <TeamExtended teamId={id} sourceId={t.sourceId} teamName={t.name} teamColor={t.color} />
      </Suspense>
    </div>
  );
}
