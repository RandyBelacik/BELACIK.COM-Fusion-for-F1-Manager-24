import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DriverAbility } from "@/components/driver/ability-view";
import { DriverCareer } from "@/components/driver/career-view";
import { DriverContract } from "@/components/driver/contract-view";
import { DriverSeason } from "@/components/driver/season-view";
import { DriverWeekends } from "@/components/driver/weekends-view";
import { CoreNotes } from "@/components/core/core-notes";
import { LifeView } from "@/components/core/life-view";
import { CoreLink, ShareLink } from "@/components/layout/core-link";
import { FollowButton } from "@/components/layout/follow";
import { FormChips } from "@/components/layout/profile-hero";
import { RecordVisit } from "@/components/layout/record-visit";
import { SeasonInView } from "@/components/layout/season-in-view";
import { DriverLight } from "@/components/stage/driver-light";
import { spanText, skyOf, wheelOf } from "@/components/stage/people";
import { Person } from "@/components/stage/person";
import { Skyline } from "@/components/stage/skyline";
import { Stage } from "@/components/stage/stage";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { computeDriverStats, driverStandings, recentForm } from "@/lib/analytics";
import { careerView } from "@/lib/context";
import { ageAt, driverName, fmtNumber, fmtPoints } from "@/lib/format";
import { listEarlier } from "@/services/before";
import { getDriver, getRacesByIds, listSeasons, listTeamsOfSource, loadFacts, resolveSeason } from "@/services/data";
import { getDriverExtended, getSnapshot, listDriverMarket, listDriverStates } from "@/services/extended";
import { latestTeamOf, seasonOverview } from "@/services/views";

export const metadata: Metadata = { title: "Driver" };

export default function DriverPage(props: PageProps<"/drivers/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Driver params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Driver({ params, searchParams }: Pick<PageProps<"/drivers/[id]">, "params" | "searchParams">) {
  await connection();
  const id = Number((await params).id);
  const sp = await searchParams;
  const row = Number.isInteger(id) ? await getDriver(id) : undefined;
  if (!row) notFound();
  const d = row.driver;
  const [{ results, qualifying, stages }, allSeasons, { season: context, whole, view: asked }, snapshot, x, teamRows] = await Promise.all([
    loadFacts({ sourceId: d.sourceId }),
    listSeasons(),
    resolveSeason(sp.season, "/drivers"),
    getSnapshot(d.sourceId),
    getDriverExtended(id),
    listTeamsOfSource(d.sourceId),
  ]);
  const teams = new Map(teamRows.map((t) => [t.id, t]));
  const seasons = allSeasons.filter((s) => s.sourceId === d.sourceId);
  const mine = results.filter((r) => r.driverId === id);
  // The season chosen when the driver raced in it, otherwise the last one.
  const raced = seasons.filter((s) => mine.some((r) => r.seasonId === s.id)).sort((a, b) => b.year - a.year);
  const season = raced.find((s) => s.id === context?.id) ?? raced[0];

  // The entry can belong to another career than the one chosen in the bar.
  const view = context?.sourceId === d.sourceId ? asked : careerView(d.sourceId);
  /** The whole career comes first where it is more than the one season. */
  const life = (whole || view !== asked) && raced.length > 1;

  const tabs = [
    ...(life ? [{ id: "career", label: "Entire career" }] : []),
    ...(season ? [{ id: "season", label: `Season ${season.year}` }] : []),
    ...(!life && (season || x.records.length) ? [{ id: "career", label: "Career" }] : []),
    ...(x.attributes.length ? [{ id: "ability", label: "Ability" }] : []),
    ...(snapshot ? [{ id: "contract", label: "Contract" }] : []),
    ...(mine.length ? [{ id: "weekends", label: "Weekends" }] : []),
  ];
  const tab = tabs.length ? pickTab(tabs, sp.tab) : null;
  const inSeason = season ? results.filter((r) => r.seasonId === season.id) : [];
  const raceTeam = teams.get(latestTeamOf(id, inSeason) ?? -1);
  const team = raceTeam ?? x.contract?.team;
  // Comparisons start with the usual teammate, the only driver with the same car.
  const shared = Map.groupBy(inSeason.filter((r) => r.session === "race" && r.driverId !== id && inSeason.some((m) => m.driverId === id && m.raceId === r.raceId && m.teamId === r.teamId)), (r) => r.driverId);
  const mate = [...shared].sort((a, b) => b[1].length - a[1].length)[0]?.[0];
  const form = recentForm(id, inSeason, 5);
  // What the opening shows: the whole career, or the season chosen in the header.
  const shown = life ? raced : season ? [season] : [];
  const facts = life ? results : inSeason;
  const stats = computeDriverStats(id, facts, []);
  const finals = new Map(shown.map((s) => [s.id, s.completedRaces >= s.totalRaces ? (driverStandings(results.filter((r) => r.seasonId === s.id)).find((r) => r.key === id)?.position ?? null) : null]));
  const span = spanText(shown.map((s) => s.year));

  const [ov, market, states, raceRows] = await Promise.all([
    tab === "season" && season ? seasonOverview(season) : null,
    tab === "ability" || tab === "contract" ? listDriverMarket(d.sourceId) : [],
    tab === "ability" || tab === "contract" ? listDriverStates(id) : [],
    getRacesByIds([...new Set(mine.map((r) => r.raceId))]),
  ]);

  const races = new Map(raceRows.map((r) => [r.id, r]));
  const wheel = wheelOf(facts, id, (r) => races.get(r)?.name ?? "", new Map(seasons.map((s) => [s.id, s.year])), finals, (t) => teams.get(t)?.color ?? null);
  const age = ageAt(d.dateOfBirth, snapshot?.asOfDate);

  const kicker = (
    <>
            {span && <span>{span}</span>}
            {team && <Link href={`/teams/${team.id}?season=${view}`} className="underline decoration-line-strong underline-offset-4 hover:text-fg">{team.name}</Link>}
            {d.racingNumber != null && <span>No. {d.racingNumber}</span>}
            {d.nationality && <span>{d.nationality}</span>}
            {age != null && <span>{age} years old</span>}
          </>
  );
  const actions = (
    <>
            <ButtonLink href={`/compare/drivers?ids=${[id, mate].filter(Boolean).join(",")}&season=${view}`}>Compare</ButtonLink>
            {season && <ButtonLink href={`/analysis?season=${view}&d=${id}`}>Analyse</ButtonLink>}
            <CoreLink node={`driver:${id}`} view={view} />
            <FollowButton who={{ k: "driver", id: String(id), n: driverName(d) }} />
            {stats.starts > 0 && <ShareLink node={`driver:${id}`} />}
          </>
  );
  const raceName = (r: number) => races.get(r)?.name ?? "";
  const skyline = shown.map((s) => {
    const own = results.filter((r) => r.seasonId === s.id);
    const st = computeDriverStats(id, own, []);
    return {
      key: s.id, title: String(s.year), href: life ? `/drivers/${id}?season=${s.id}` : undefined, champion: finals.get(s.id) === 1,
      place: driverStandings(own).find((r) => r.key === id)?.position ?? null,
      facts: life
        ? [{ label: "Points", value: fmtPoints(st.points) }, { label: "Wins", value: String(st.wins) }, { label: "Podiums", value: String(st.podiums) }]
        : [{ label: "Average finish", value: fmtNumber(st.avgFinish, 1) }, { label: "Points per start", value: fmtNumber(st.pointsPerStart, 1) }, { label: "Fastest laps", value: String(st.fastestLaps) }],
      races: skyOf(own, { driver: id }, raceName, (t) => teams.get(t)?.color ?? null),
    };
  });

  return (
    <>
      <RecordVisit kind="driver" label={driverName(d)} detail={row.sourceName} href={`/drivers/${id}`} />
      {/* A driver without a start still belongs to a career, which the header has to name. */}
      <SeasonInView view={view} />
      {wheel ? (
        <Person
          tall={tab === (tabs[0]?.id ?? null)}
          first={d.firstName ?? ""}
          name={d.lastName}
          color={team?.color}
          badge={<FixtureBadge kind={row.sourceKind} />}
          kicker={kicker}
          numbers={[{ label: "Wins", value: stats.wins }, { label: "Podiums", value: stats.podiums }, { label: "Points", value: fmtPoints(stats.points) }]}
          art={<DriverLight data={wheel} label={`${wheel.rays.length} races of ${driverName(d)}, ${span}. The tables below hold every result.`} />}
          reads="One ray for each race, clockwise by date: the longer, the better the finish. Dots mark wins and podiums, a golden arc a championship."
          foot={<><FormChips label="Last races" results={form} /><div className="stage-actions no-print">{actions}</div></>}
        />
      ) : (
        <Stage title={driverName(d)} color={team?.color} badge={<FixtureBadge kind={row.sourceKind} />} kicker={kicker} actions={actions} />
      )}
      {tab && <Tabs items={tabs} current={tab} label="Driver" href={(t) => `/drivers/${id}?${new URLSearchParams({ season: view, ...(t === tabs[0].id ? {} : { tab: t }) })}`} />}
      {tab === tabs[0]?.id && <div className="mt-10"><Skyline rows={skyline} large={skyline.length === 1} label="Every race, season by season" /></div>}
      {tab === tabs[0]?.id && mine.length > 0 && <CoreNotes career={d.sourceId} view={view} node={`driver:${id}`} without="rank-wins" />}
      <div className="mt-8">
        {!tab && <EmptyState title="Nothing stored for this driver beyond the name" />}
        {ov && season && <DriverSeason driverId={id} ov={ov} year={season.year} seasonId={season.id} />}
        {tab === "career" && (
          <DriverCareer driverId={id} seasons={seasons} results={results} qualifying={qualifying} teams={teams} records={x.records} earlier={(await listEarlier(row.driver.sourceId)).drivers.get(id)} />
        )}
        {tab === "career" && mine.some((r) => r.session === "race") && <div className="people-room mt-14"><LifeView career={d.sourceId} of={`driver:${id}`} view="races" /></div>}
        {tab === "ability" && <DriverAbility driverId={id} market={market} states={states} asOf={snapshot?.asOfDate ?? null} />}
        {tab === "contract" && <DriverContract driverId={id} contract={x.contract} market={market} states={states} teams={teams} asOf={snapshot?.asOfDate ?? null} />}
        {tab === "weekends" && <DriverWeekends driverId={id} seasons={seasons} results={results} qualifying={qualifying} stages={stages} races={races} teams={teams} practice={x.practice} />}
      </div>
    </>
  );
}
