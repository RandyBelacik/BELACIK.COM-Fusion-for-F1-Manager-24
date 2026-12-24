import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReachTable } from "@/components/before/reach-table";
import { PastPlaces, PastSeasons } from "@/components/before/tables";
import { CoreNotes } from "@/components/core/core-notes";
import { FieldFigure } from "@/components/core/field-figure";
import { LifeView } from "@/components/core/life-view";
import { CoreLink } from "@/components/layout/core-link";
import { ProfileHero } from "@/components/layout/profile-hero";
import { RecordVisit } from "@/components/layout/record-visit";
import { SeasonInView } from "@/components/layout/season-in-view";
import { TeamCar } from "@/components/team/car-view";
import { TeamHistory } from "@/components/team/history-view";
import { TeamMoney } from "@/components/team/money-view";
import { TeamOrganisation } from "@/components/team/organisation-view";
import { TeamSeason } from "@/components/team/season-view";
import { Badge, FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { computeTeamStats, constructorStandings, nextInTable, NONE } from "@/lib/analytics";
import { careerView } from "@/lib/context";
import { careerLoops } from "@/lib/core/field";
import { fmtDate, fmtPoints, nPoints } from "@/lib/format";
import { listEarlier, listFinals, listPastTotals } from "@/services/before";
import { getTeam, layoutByRace, listDriversOfSource, listRaces, listSeasons, loadFacts, resolveSeason } from "@/services/data";
import { getSnapshot, getTeamExtended, listBudgets, listCarParts, listExpertise, listFacilityHistory, listObjectives, listPowertrain, listSeasonPitStops, listTeamBalances } from "@/services/extended";
import { seasonOverview, shortNames } from "@/services/views";

export const metadata: Metadata = { title: "Constructor" };

export default function TeamPage(props: PageProps<"/teams/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Team params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Team({ params, searchParams }: Pick<PageProps<"/teams/[id]">, "params" | "searchParams">) {
  await connection();
  const id = Number((await params).id);
  const sp = await searchParams;
  const row = Number.isInteger(id) ? await getTeam(id) : undefined;
  if (!row) notFound();
  const { team } = row;
  const [{ results }, allSeasons, { season: context, whole, view: asked }, snapshot] = await Promise.all([loadFacts({ sourceId: team.sourceId }), listSeasons(), resolveSeason(sp.season, "/teams"), getSnapshot(team.sourceId)]);
  const seasons = allSeasons.filter((s) => s.sourceId === team.sourceId);
  const raced = seasons.filter((s) => results.some((r) => r.seasonId === s.id && r.teamId === id)).sort((a, b) => b.year - a.year);
  const season = raced.find((s) => s.id === context?.id) ?? raced[0];
  // The entry can belong to another career than the one chosen in the bar.
  const view = context?.sourceId === team.sourceId ? asked : careerView(team.sourceId);
  /** The whole career comes first where it is more than the one season. */
  const life = (whole || view !== asked) && raced.length > 1;
  // Car, money and organisation belong to the date of the save, whichever season is in view.
  const saved = seasons.find((s) => s.year === Number(snapshot?.asOfDate?.slice(0, 4))) ?? season;

  const tabs = [
    ...(life ? [{ id: "history", label: "Entire career" }] : []),
    ...(season ? [{ id: "season", label: `Season ${season.year}` }] : []),
    ...(snapshot
      ? [
          { id: "car", label: "Car" },
          { id: "money", label: "Money" },
          { id: "organisation", label: "Organisation" },
        ]
      : []),
    ...(season && !life ? [{ id: "history", label: "Career" }] : []),
  ];
  const tab = tabs.length ? pickTab(tabs, sp.tab) : null;
  const table = season ? constructorStandings(results.filter((r) => r.seasonId === season.id)) : [];
  const standing = table.find((s) => s.key === id);
  const rival = standing && nextInTable(table, table.indexOf(standing));
  const gap = standing && rival ? standing.points - rival.points : null;
  const loops = careerLoops(results, (r) => r.teamId === id, new Map(seasons.map((s) => [s.id, s.year])), life ? null : (season?.id ?? null), () => team.color);
  const dated = tab === "car" || tab === "money" || tab === "organisation";

  return (
    <>
      <RecordVisit kind="team" label={team.name} detail={row.sourceName} href={`/teams/${id}`} />
      <SeasonInView view={view} />
      <ProfileHero
        title={team.name}
        color={team.color}
        badge={
          <>
            <FixtureBadge kind={row.sourceKind} />
            {snapshot?.playerTeamId === id && <Badge>Yours</Badge>}
          </>
        }
        field={loops.length > 0 && <FieldFigure loops={loops} label={`Races of ${team.name}`} reads={`One loop for each car in a race, clockwise by date: the better the finish, the larger.${life ? "" : ` Bright: ${season?.year}.`} Broken: not classified.`} />}
        meta={[
          { label: `${season?.year ?? ""} championship`, value: standing ? `P${standing.position}` : null },
          { label: "Points", value: standing ? fmtPoints(standing.points) : null },
          { label: gap != null && gap >= 0 ? "Lead" : rival ? `To P${rival.position}` : "", value: gap == null ? null : `${nPoints(Math.abs(gap))}` },
          { label: "Nationality", value: team.nationality },
          { label: "State", value: dated && snapshot?.asOfDate ? fmtDate(snapshot.asOfDate) : null },
        ]}
        actions={
          <>
            <ButtonLink href={`/compare/teams?ids=${[id, rival?.key].filter(Boolean).join(",")}&season=${view}`}>Compare</ButtonLink>
            {season && <ButtonLink href={`/analysis?season=${view}&team=${id}`}>Analyse</ButtonLink>}
            <CoreLink node={`team:${id}`} view={view} />
          </>
        }
      />
      {tab && <Tabs items={tabs} current={tab} label="Constructor" href={(t) => `/teams/${id}?${new URLSearchParams({ season: view, ...(t === tabs[0].id ? {} : { tab: t }) })}`} />}
      {tab === tabs[0]?.id && loops.length > 0 && <CoreNotes career={team.sourceId} view={view} node={`team:${id}`} />}
      <div className="mt-4">
        {!tab && <EmptyState title="Nothing stored for this constructor beyond the name" />}
        {tab === "season" && season && <TeamSeason teamId={id} ov={await seasonOverview(season)} seasonId={season.id} stops={(await listSeasonPitStops(season.id)).stops} />}
        {tab === "history" && <LifeView career={team.sourceId} of={`team:${id}`} />}
        {tab === "history" && (await history())}
        {dated && (await savedState())}
      </div>
    </>
  );

  async function history() {
    const [earlier, objectives, layouts, drivers, finals, totals] = await Promise.all([listEarlier(team.sourceId), listObjectives(team.sourceId), layoutByRace(team.sourceId), listDriversOfSource(team.sourceId), listFinals(team.sourceId), listPastTotals(team.sourceId)]);
    const own = computeTeamStats(id, results);
    const past = earlier.teams.get(id);
    const titles = seasons.filter((s) => s.totalRaces > 0 && s.completedRaces >= s.totalRaces && constructorStandings(results.filter((r) => r.seasonId === s.id))[0]?.key === id).length;
    return (
      <div className="space-y-6">
        <TeamHistory teamId={id} seasons={seasons} results={results} names={shortNames(drivers)} objectives={objectives} layouts={layouts} isPlayer={snapshot?.playerTeamId === id} />
        <ReachTable id="team-reach" races="Races" before={past} career={own.raceWeekends ? { ...NONE, starts: own.raceWeekends, wins: own.wins, podiums: own.podiums, fastestLaps: results.filter((r) => r.teamId === id && r.session === "race" && r.fastestLap).length, points: own.points, titles } : null} />
        {past?.real ? <PastSeasons id="team-before" seasons={past.seasons} name={past.real} /> : <PastPlaces id="team-before" rows={finals.filter((f) => f.championship === "constructor" && f.teamId === id)} totals={totals.find((t) => t.t.teamId === id)?.t} />}
      </div>
    );
  }

  async function savedState() {
    const x = await getTeamExtended(id);
    const asOf = snapshot?.asOfDate ?? null;
    if (tab === "money") {
      const [budgets, balances] = await Promise.all([listBudgets(team.sourceId), listTeamBalances(team.sourceId)]);
      return <TeamMoney budgets={budgets.filter((b) => b.teamId === id)} balances={balances.filter((b) => b.teamId === id)} txns={x.txns} isPlayer={snapshot?.playerTeamId === id} />;
    }
    if (tab === "organisation") {
      const history = await listFacilityHistory(team.sourceId);
      return <TeamOrganisation {...x} history={history.filter((h) => h.teamId === id)} asOf={asOf} />;
    }
    const [parts, usage, expertise, races] = await Promise.all([listCarParts(team.sourceId), saved ? listPowertrain(saved.id) : [], listExpertise(team.sourceId), saved ? listRaces(saved.id) : []]);
    const inSeason = new Set(races.map((r) => r.race.id));
    return (
      <TeamCar
        designs={x.designs}
        parts={parts.filter((p) => p.teamId === id)}
        usage={usage.filter((u) => u.teamId === id)}
        expertise={expertise.filter((e) => e.teamId === id)}
        stops={x.stops.filter((s) => inSeason.has(s.raceId))}
        races={races.map(({ race }) => ({ round: race.round, name: race.name, date: race.raceDate, completed: race.completed }))}
        asOf={asOf}
        rules={saved?.rules ?? null}
      />
    );
  }
}
