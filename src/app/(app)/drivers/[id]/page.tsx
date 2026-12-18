import { buttonClass } from "@/components/ui/misc";
import type { Metadata } from "next";
import { RecordVisit } from "@/components/layout/record-visit";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PointsPerRoundChart } from "@/components/charts/points-bar-chart";
import { DriverExtended } from "@/components/extended/driver-extended";
import { FormChips, ProfileHero } from "@/components/layout/profile-hero";
import { FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { Explain, PageSkeleton, PositionCell, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Stat, StatStrip } from "@/components/ui/stat";
import { computeDriverStats, driverStandings, headToHead, median, recentForm, TEAMMATE_MARGIN_MIN } from "@/lib/analytics";
import { driverName, fmtDate, fmtNumber, fmtPercent, fmtPoints, fmtSigned } from "@/lib/format";
import { getDriver, getDriversByIds, getRacesByIds, getTeamsByIds, listSeasons, loadFacts } from "@/services/data";
import { GitCompareArrows, UserRound } from "lucide-react";

export const metadata: Metadata = { title: "Driver profile" };

export default function DriverPage(props: PageProps<"/drivers/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Driver params={props.params} />
    </Suspense>
  );
}

async function Driver({ params }: { params: PageProps<"/drivers/[id]">["params"] }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const row = await getDriver(id);
  if (!row) notFound();
  const d = row.driver;
  const [{ results, qualifying }, allSeasons] = await Promise.all([loadFacts({ sourceId: d.sourceId }), listSeasons()]);
  const seasonsById = new Map(allSeasons.map((s) => [s.id, s]));
  const mine = results.filter((r) => r.driverId === id);
  const teamIds = [...new Set(mine.map((r) => r.teamId))];
  const seasonIds = [...new Set(mine.map((r) => r.seasonId))].sort((a, b) => (seasonsById.get(a)?.year ?? 0) - (seasonsById.get(b)?.year ?? 0));
  const career = computeDriverStats(id, results, qualifying);

  const teams = new Map((await getTeamsByIds(teamIds)).map((t) => [t.id, t]));
  const raceIds = [...new Set(mine.map((r) => r.raceId))];
  const raceRows = await getRacesByIds(raceIds);
  const racesById = new Map(raceRows.map((r) => [r.id, r]));

  const perSeason = seasonIds.map((sid) => {
    const sr = results.filter((r) => r.seasonId === sid);
    const sq = qualifying.filter((q) => q.seasonId === sid);
    const stats = computeDriverStats(id, sr, sq);
    const pos = driverStandings(sr).find((s) => s.key === id)?.position ?? null;
    const sTeams = [...new Set(sr.filter((r) => r.driverId === id).map((r) => r.teamId))].map((t) => teams.get(t)!);
    return { season: seasonsById.get(sid)!, stats, pos, teams: sTeams };
  });

  const latestSeasonId = seasonIds.at(-1);
  const latestRounds =
    latestSeasonId != null ? [...new Set(results.filter((r) => r.seasonId === latestSeasonId).map((r) => r.round))].sort((a, b) => a - b) : [];
  const perRound = latestRounds.map((round) => {
    const rs = mine.filter((r) => r.seasonId === latestSeasonId && r.round === round);
    return rs.length ? rs.reduce((a, r) => a + r.points, 0) : null;
  });

  // Teammates in the latest season, with head-to-head over races as teammates.
  const latestFacts = results.filter((r) => r.seasonId === latestSeasonId);
  const mateIds = [
    ...new Set(
      latestFacts
        .filter((r) => r.driverId !== id && mine.some((m) => m.raceId === r.raceId && m.teamId === r.teamId && m.session === r.session))
        .map((r) => r.driverId),
    ),
  ];
  const mates = await getDriversByIds(mateIds);
  const h2h = mates.map((m) => ({
    mate: m,
    h: headToHead(
      id,
      m.id,
      latestFacts,
      qualifying.filter((q) => q.seasonId === latestSeasonId),
    ),
  }));

  const currentTeam = mine.length
    ? teams.get(mine.reduce((a, r) => (seasonsById.get(r.seasonId)!.year * 100 + r.round > seasonsById.get(a.seasonId)!.year * 100 + a.round ? r : a)).teamId)
    : undefined;
  const recent = [...mine]
    .filter((r) => r.session === "race")
    .sort((a, b) => seasonsById.get(b.seasonId)!.year - seasonsById.get(a.seasonId)!.year || b.round - a.round)
    .slice(0, 30);

  const form = recentForm(id, latestFacts, 5);

  return (
    <div className="space-y-4">
      <RecordVisit kind="driver" label={driverName(row.driver)} detail={row.sourceName} href={`/drivers/${id}`} />
      <ProfileHero
        eyebrow={
          <span className="flex items-center gap-2">
            <UserRound className="size-3.5" aria-hidden /> Driver <FixtureBadge kind={row.sourceKind} />
          </span>
        }
        overline={d.firstName}
        title={d.lastName}
        color={currentTeam?.color}
        meta={[
          {
            label: "Team",
            value: currentTeam ? (
              <Link href={`/teams/${currentTeam.id}`} className="hover:underline">
                {currentTeam.name}
              </Link>
            ) : null,
          },
          {
            label: "Number",
            value: d.racingNumber != null ? `#${d.racingNumber}` : null,
          },
          { label: "Code", value: d.abbreviation },
          { label: "Nationality", value: d.nationality },
          {
            label: "Born",
            value: d.dateOfBirth ? fmtDate(d.dateOfBirth) : null,
          },
          { label: "Career", value: row.sourceKind === "dev_fixture" ? null : row.sourceName },
        ]}
        actions={
          <Link href={`/compare/drivers?ids=${id}${mateIds[0] ? `,${mateIds[0]}` : ""}`} className={buttonClass("secondary")}>
            <GitCompareArrows className="size-4" aria-hidden /> Compare
          </Link>
        }
      >
        <FormChips label={`Form, last ${Math.min(5, form.length) || 5} races`} results={form} />
      </ProfileHero>

      <StatStrip cols={6}>
        <Stat label="Starts" value={career.starts} hint={`${career.classifiedFinishes} classified`} />
        <Stat
          label="Wins"
          value={career.wins}
          tone={career.wins ? "accent" : undefined}
          hint={`Best finish ${career.bestFinish != null ? `P${career.bestFinish}` : "—"}`}
        />
        <Stat label="Podiums" value={career.podiums} hint={`${career.poles} pole${career.poles === 1 ? "" : "s"}`} />
        <Stat label="Points" value={fmtPoints(career.points)} hint={`${fmtNumber(career.pointsPerStart, 2)} per start`} />
        <Stat
          label="Avg finish / grid"
          value={`${fmtNumber(career.avgFinish, 1)} / ${fmtNumber(career.avgGrid, 1)}`}
          hint={`Positions gained ${fmtSigned(career.avgPositionsGained)}`}
        />
        <Stat
          label="DNF rate"
          value={fmtPercent(career.dnfRate)}
          hint={`${career.dnfs} DNF`}
          tone={career.dnfRate != null && career.dnfRate > 0.15 ? "warn" : undefined}
        />
      </StatStrip>

      <Panel title="Season by season" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th>Season</th>
                <th>Team</th>
                <th className="r">Champ.</th>
                <th className="r">Starts</th>
                <th className="r">Wins</th>
                <th className="r">Podiums</th>
                <th className="r">Poles</th>
                <th className="r">Avg fin.</th>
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
                  <td>
                    {s.teams.map((t) => (
                      <span key={t.id} className="mr-3 inline-flex items-center gap-1.5 text-fg-2">
                        <TeamSwatch color={t.color} />
                        {t.name}
                      </span>
                    ))}
                  </td>
                  <td className="r">
                    <PositionCell position={s.pos} />
                  </td>
                  <td className="r num">{s.stats.starts}</td>
                  <td className="r num">{s.stats.wins}</td>
                  <td className="r num">{s.stats.podiums}</td>
                  <td className="r num">{s.stats.poles}</td>
                  <td className="r num text-fg-2">{fmtNumber(s.stats.avgFinish, 1)}</td>
                  <td className="r num font-semibold">{fmtPoints(s.stats.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          {latestSeasonId != null && (
            <Panel
              className="h-full"
              title={`Points per round, ${seasonsById.get(latestSeasonId)?.year}`}
              subtitle="Race and sprint points. A stub on the baseline is a finish without points, a hollow circle a round without a result."
            >
              <PointsPerRoundChart ariaLabel="Points scored per round" labels={latestRounds.map((r) => `R${r}`)} values={perRound} color={currentTeam?.color} />
            </Panel>
          )}
        </div>
        <Panel title="Teammate head-to-head" subtitle={latestSeasonId ? `${seasonsById.get(latestSeasonId)?.year} season, races as teammates` : undefined}>
          {h2h.length ? (
            <div className="space-y-4">
              {h2h.map(({ mate, h }) => {
                const total = h.asTeammates.raceAhead[0] + h.asTeammates.raceAhead[1];
                const qTotal = h.qualifyingAhead[0] + h.qualifyingAhead[1];
                return (
                  <div key={mate.id}>
                    <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                      <span className="font-medium">vs {driverName(mate)}</span>
                      <Link href={`/compare/drivers?ids=${id},${mate.id}`} className="link text-xs font-medium">
                        Detail
                      </Link>
                    </div>
                    <H2HBar label="Race" a={h.asTeammates.raceAhead[0]} b={h.asTeammates.raceAhead[1]} total={total} />
                    <H2HBar label="Qualifying" a={h.qualifyingAhead[0]} b={h.qualifyingAhead[1]} total={qTotal} />
                    <FinishMargin margins={h.asTeammates.finishMargins} />
                  </div>
                );
              })}
              <Explain>
                Race: ahead at the flag when both started; a classified finish beats a retirement. Races where neither was classified are not counted.
                Finish margin: median of own finishing position − teammate&apos;s over races both finished, from {TEAMMATE_MARGIN_MIN} such races.
              </Explain>
            </div>
          ) : (
            <p className="text-[13px] text-fg-3">No teammate data.</p>
          )}
        </Panel>
      </div>

      <Suspense fallback={null}>
        <DriverExtended driverId={id} sourceId={d.sourceId} dateOfBirth={d.dateOfBirth} teamColor={currentTeam?.color ?? null} />
      </Suspense>

      <Panel title="Recent race results" subtitle="Main races, most recent first (up to 30)" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th>Season</th>
                <th className="r">Rd</th>
                <th>Grand Prix</th>
                <th>Team</th>
                <th className="r">Grid</th>
                <th className="r">Finish</th>
                <th>Status</th>
                <th className="r">Pts</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => {
                const race = racesById.get(r.raceId);
                const t = teams.get(r.teamId);
                return (
                  <tr key={`${r.raceId}-${r.session}`}>
                    <td className="num text-fg-2">{seasonsById.get(r.seasonId)?.year}</td>
                    <td className="r num text-fg-3">{r.round}</td>
                    <td>
                      <Link href={`/races/${r.raceId}`} className="hover:text-accent">
                        {race?.name ?? `Round ${r.round}`}
                      </Link>
                    </td>
                    <td>
                      <span className="flex items-center gap-1.5 text-fg-2">
                        <TeamSwatch color={t?.color ?? null} />
                        {t?.name}
                      </span>
                    </td>
                    <td className="r num text-fg-2">{r.gridPosition ?? "—"}</td>
                    <td className="r">
                      <PositionCell position={r.finishPosition} />
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="r num font-semibold">{fmtPoints(r.points)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}

/** Median finishing-position margin to the teammate (calculated), only with enough races both finished. */
function FinishMargin({ margins }: { margins: number[] }) {
  const m = margins.length >= TEAMMATE_MARGIN_MIN ? median(margins) : null;
  return (
    <div className="mt-1 flex justify-between text-[11px] text-fg-3">
      <span>Finish margin, median</span>
      <span className="num" title={`${margins.length} race${margins.length === 1 ? "" : "s"} both finished; negative = ahead`}>
        {m == null ? (
          `— (${margins.length} of ${TEAMMATE_MARGIN_MIN} races)`
        ) : (
          <>
            <span className="text-fg">
              {m === 0 ? "level" : `${fmtNumber(Math.abs(m), Number.isInteger(m) ? 0 : 1)} ${Math.abs(m) === 1 ? "place" : "places"} ${m < 0 ? "ahead" : "behind"}`}
            </span>{" "}
            · {margins.length} races
          </>
        )}
      </span>
    </div>
  );
}

function H2HBar({ label, a, b, total }: { label: string; a: number; b: number; total: number }) {
  const pct = total ? (a / total) * 100 : 50;
  return (
    <div className="mb-1.5">
      <div className="flex justify-between text-[11px] text-fg-3">
        <span className="num text-fg">{a}</span>
        <span>{label}</span>
        <span className="num text-fg">{b}</span>
      </div>
      <div className="mt-0.5 flex h-1.5 overflow-hidden rounded-full bg-elevated" role="img" aria-label={`${label}: ${a} to ${b}`}>
        <div className="bg-accent" style={{ width: `${pct}%` }} />
        <div className="bg-fg-3/60" style={{ width: `${100 - pct}%` }} />
      </div>
    </div>
  );
}
