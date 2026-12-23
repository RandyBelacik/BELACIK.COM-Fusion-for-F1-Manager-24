import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PastPlaces } from "@/components/before/tables";
import { CoreNotes } from "@/components/core/core-notes";
import { FieldFigure } from "@/components/core/field-figure";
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
import { constructorStandings, nextInTable } from "@/lib/analytics";
import { careerLoops } from "@/lib/core/field";
import { fmtDate, fmtPoints, nPoints } from "@/lib/format";
import { listPastStandings, listPastTotals } from "@/services/before";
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
  const [{ results }, allSeasons, { season: context }, snapshot] = await Promise.all([loadFacts({ sourceId: team.sourceId }), listSeasons(), resolveSeason(sp.season), getSnapshot(team.sourceId)]);
  const seasons = allSeasons.filter((s) => s.sourceId === team.sourceId);
  const raced = seasons.filter((s) => results.some((r) => r.seasonId === s.id && r.teamId === id)).sort((a, b) => b.year - a.year);
  const season = raced.find((s) => s.id === context?.id) ?? raced[0];
  const inView = season ?? seasons.find((s) => s.id === context?.id) ?? [...seasons].sort((a, b) => b.year - a.year)[0];
  // Car, money and organisation belong to the date of the save, whichever season is in view.
  const saved = seasons.find((s) => s.year === Number(snapshot?.asOfDate?.slice(0, 4))) ?? season;

  const tabs = [
    ...(season ? [{ id: "season", label: `Season ${season.year}` }] : []),
    ...(snapshot
      ? [
          { id: "car", label: "Car" },
          { id: "money", label: "Money" },
          { id: "organisation", label: "Organisation" },
        ]
      : []),
    ...(season ? [{ id: "history", label: "History" }] : []),
  ];
  const tab = tabs.length ? pickTab(tabs, sp.tab) : null;
  const table = season ? constructorStandings(results.filter((r) => r.seasonId === season.id)) : [];
  const standing = table.find((s) => s.key === id);
  const rival = standing && nextInTable(table, table.indexOf(standing));
  const gap = standing && rival ? standing.points - rival.points : null;
  const loops = careerLoops(results, (r) => r.teamId === id, new Map(seasons.map((s) => [s.id, s.year])), season?.id ?? null, () => team.color);
  const dated = tab === "car" || tab === "money" || tab === "organisation";

  return (
    <>
      <RecordVisit kind="team" label={team.name} detail={row.sourceName} href={`/teams/${id}`} />
      {inView && <SeasonInView seasonId={inView.id} />}
      <ProfileHero
        title={team.name}
        color={team.color}
        badge={
          <>
            <FixtureBadge kind={row.sourceKind} />
            {snapshot?.playerTeamId === id && <Badge>Yours</Badge>}
          </>
        }
        field={loops.length > 0 && <FieldFigure loops={loops} label={`Races of ${team.name}`} reads={`One loop for each car in a race, clockwise by date: the better the finish, the larger. Bright: ${season?.year}. Broken: not classified.`} />}
        meta={[
          { label: `${season?.year ?? ""} championship`, value: standing ? `P${standing.position}` : null },
          { label: "Points", value: standing ? fmtPoints(standing.points) : null },
          { label: gap != null && gap >= 0 ? "Lead" : rival ? `To P${rival.position}` : "", value: gap == null ? null : `${nPoints(Math.abs(gap))}` },
          { label: "Nationality", value: team.nationality },
          { label: "State", value: dated && snapshot?.asOfDate ? fmtDate(snapshot.asOfDate) : null },
        ]}
        actions={
          <>
            <ButtonLink href={`/compare/teams?ids=${[id, rival?.key].filter(Boolean).join(",")}${season ? `&season=${season.id}` : ""}`}>Compare</ButtonLink>
            {season && <ButtonLink href={`/analysis?season=${season.id}&team=${id}`}>Analyse</ButtonLink>}
            <CoreLink node={`team:${id}`} season={inView?.id} />
          </>
        }
      />
      {tab && <Tabs items={tabs} current={tab} label="Constructor" href={(t) => `/teams/${id}?${new URLSearchParams({ ...(season ? { season: String(season.id) } : {}), ...(t === tabs[0].id ? {} : { tab: t }) })}`} />}
      {tab === tabs[0]?.id && loops.length > 0 && <CoreNotes career={team.sourceId} season={season?.id ?? null} node={`team:${id}`} />}
      <div className="mt-4">
        {!tab && <EmptyState title="Nothing stored for this constructor beyond the name" />}
        {tab === "season" && season && <TeamSeason teamId={id} ov={await seasonOverview(season)} seasonId={season.id} stops={(await listSeasonPitStops(season.id)).stops} />}
        {tab === "history" && (await history())}
        {dated && (await savedState())}
      </div>
    </>
  );

  async function history() {
    const [objectives, layouts, drivers, finals, totals] = await Promise.all([listObjectives(team.sourceId), layoutByRace(team.sourceId), listDriversOfSource(team.sourceId), listPastStandings(team.sourceId), listPastTotals(team.sourceId)]);
    return (
      <div className="space-y-6">
        <TeamHistory teamId={id} seasons={seasons} results={results} names={shortNames(drivers)} objectives={objectives} layouts={layouts} isPlayer={snapshot?.playerTeamId === id} />
        <PastPlaces id="team-before" rows={finals.filter((f) => f.championship === "constructor" && f.teamId === id)} totals={totals.find((t) => t.t.teamId === id)?.t} />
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
