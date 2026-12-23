import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DriverAbility } from "@/components/driver/ability-view";
import { PastPlaces } from "@/components/before/tables";
import { DriverCareer } from "@/components/driver/career-view";
import { DriverContract } from "@/components/driver/contract-view";
import { DriverSeason } from "@/components/driver/season-view";
import { DriverWeekends } from "@/components/driver/weekends-view";
import { CoreNotes } from "@/components/core/core-notes";
import { FieldFigure } from "@/components/core/field-figure";
import { CoreLink } from "@/components/layout/core-link";
import { FormChips, ProfileHero } from "@/components/layout/profile-hero";
import { RecordVisit } from "@/components/layout/record-visit";
import { SeasonInView } from "@/components/layout/season-in-view";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { recentForm } from "@/lib/analytics";
import { careerLoops } from "@/lib/core/field";
import { ageAt, driverName } from "@/lib/format";
import { listPastStandings } from "@/services/before";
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
  const [{ results, qualifying, stages }, allSeasons, { season: context }, snapshot, x, teamRows] = await Promise.all([
    loadFacts({ sourceId: d.sourceId }),
    listSeasons(),
    resolveSeason(sp.season),
    getSnapshot(d.sourceId),
    getDriverExtended(id),
    listTeamsOfSource(d.sourceId),
  ]);
  const teams = new Map(teamRows.map((t) => [t.id, t]));
  const seasons = allSeasons.filter((s) => s.sourceId === d.sourceId);
  const mine = results.filter((r) => r.driverId === id);
  // The season in view when the driver raced in it, otherwise the last one.
  const raced = seasons.filter((s) => mine.some((r) => r.seasonId === s.id)).sort((a, b) => b.year - a.year);
  const season = raced.find((s) => s.id === context?.id) ?? raced[0];

  const inView = season ?? seasons.find((s) => s.id === context?.id) ?? [...seasons].sort((a, b) => b.year - a.year)[0];

  const tabs = [
    ...(season ? [{ id: "season", label: `Season ${season.year}` }] : []),
    ...(season || x.records.length ? [{ id: "career", label: "Career" }] : []),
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
  const loops = careerLoops(results, (r) => r.driverId === id, new Map(seasons.map((s) => [s.id, s.year])), season?.id ?? null, (t) => teams.get(t)?.color ?? null);

  const [ov, market, states, raceRows] = await Promise.all([
    tab === "season" && season ? seasonOverview(season) : null,
    tab === "ability" || tab === "contract" ? listDriverMarket(d.sourceId) : [],
    tab === "ability" || tab === "contract" ? listDriverStates(id) : [],
    tab === "weekends" ? getRacesByIds([...new Set(mine.map((r) => r.raceId))]) : [],
  ]);

  return (
    <>
      <RecordVisit kind="driver" label={driverName(d)} detail={row.sourceName} href={`/drivers/${id}`} />
      {/* A driver without a start still belongs to a career, which the header has to name. */}
      {inView && <SeasonInView seasonId={inView.id} />}
      <ProfileHero
        title={driverName(d)}
        color={team?.color}
        badge={<FixtureBadge kind={row.sourceKind} />}
        field={loops.length > 0 && <FieldFigure loops={loops} label={`Races of ${driverName(d)}`} reads={`One loop for each race, clockwise by date: the better the finish, the larger. Bright: ${season?.year}. Broken: not classified.`} />}
        meta={[
          {
            label: raceTeam || x.contract ? "Constructor" : "",
            value: team && (
              <Link href={`/teams/${team.id}${season ? `?season=${season.id}` : ""}`} className="hover:text-accent">
                {team.name}
              </Link>
            ),
          },
          { label: "Number", value: d.racingNumber },
          { label: "Age", value: ageAt(d.dateOfBirth, snapshot?.asOfDate) },
          { label: "Nationality", value: d.nationality },
        ]}
        actions={
          <>
            <ButtonLink href={`/compare/drivers?ids=${[id, mate].filter(Boolean).join(",")}${season ? `&season=${season.id}` : ""}`}>Compare</ButtonLink>
            {season && <ButtonLink href={`/analysis?season=${season.id}&d=${id}`}>Analyse</ButtonLink>}
            <CoreLink node={`driver:${id}`} season={inView?.id} />
          </>
        }
      >
        <FormChips label="Last races" results={form} />
      </ProfileHero>
      {tab && <Tabs items={tabs} current={tab} label="Driver" href={(t) => `/drivers/${id}?${new URLSearchParams({ ...(season ? { season: String(season.id) } : {}), ...(t === tabs[0].id ? {} : { tab: t }) })}`} />}
      {tab === tabs[0]?.id && mine.length > 0 && <CoreNotes career={d.sourceId} season={season?.id ?? null} node={`driver:${id}`} />}
      <div className="mt-4">
        {!tab && <EmptyState title="Nothing stored for this driver beyond the name" />}
        {ov && season && <DriverSeason driverId={id} ov={ov} year={season.year} seasonId={season.id} />}
        {tab === "career" && (
          <div className="space-y-6">
            <DriverCareer driverId={id} seasons={seasons} results={results} qualifying={qualifying} teams={teams} records={x.records} />
            <PastPlaces id="driver-finals" rows={(await listPastStandings(row.driver.sourceId)).filter((f) => f.driverId === id)} />
          </div>
        )}
        {tab === "ability" && <DriverAbility driverId={id} market={market} states={states} asOf={snapshot?.asOfDate ?? null} />}
        {tab === "contract" && <DriverContract driverId={id} contract={x.contract} market={market} states={states} teams={teams} asOf={snapshot?.asOfDate ?? null} />}
        {tab === "weekends" && <DriverWeekends driverId={id} seasons={seasons} results={results} qualifying={qualifying} stages={stages} races={new Map(raceRows.map((r) => [r.id, r]))} teams={teams} practice={x.practice} />}
      </div>
    </>
  );
}
