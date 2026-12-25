import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReachTable } from "@/components/before/reach-table";
import { PastPlaces, PastSeasons } from "@/components/before/tables";
import { CoreNotes } from "@/components/core/core-notes";
import { LifeView } from "@/components/core/life-view";
import { CoreLink, ShareLink } from "@/components/layout/core-link";
import { FollowButton } from "@/components/layout/follow";
import { RecordVisit } from "@/components/layout/record-visit";
import { SeasonInView } from "@/components/layout/season-in-view";
import { Numbers } from "@/components/stage/numbers";
import { ropeOf, skyOf, spanText } from "@/components/stage/people";
import { Skyline } from "@/components/stage/skyline";
import { Stage } from "@/components/stage/stage";
import { TeamLight } from "@/components/stage/team-light";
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
import { fmtDate, fmtNumber, fmtPoints } from "@/lib/format";
import { listEarlier, listFinals, listPastTotals } from "@/services/before";
import { getRacesByIds, getTeam, layoutByRace, listDriversOfSource, listTeamsOfSource, listRaces, listSeasons, loadFacts, resolveSeason } from "@/services/data";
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
  // What the opening shows: the whole career, or the season chosen in the header.
  const shown = life ? raced : season ? [season] : [];
  const facts = life || !season ? results : results.filter((r) => r.seasonId === season.id);
  const stats = computeTeamStats(id, facts);
  const span = spanText(shown.map((s) => s.year));
  const [drivers, raceRows] = await Promise.all([listDriversOfSource(team.sourceId), getRacesByIds([...new Set(facts.filter((r) => r.teamId === id).map((r) => r.raceId))])]);
  const names = shortNames(drivers);
  const races = new Map(raceRows.map((r) => [r.id, r.name]));
  const years = new Map(seasons.map((s) => [s.id, s.year]));
  const yearOf = new Map(facts.map((r) => [r.raceId, years.get(r.seasonId)]));
  const rope = ropeOf(facts, id, (d) => names.get(d) ?? "", (r) => `${yearOf.get(r) ?? ""} ${races.get(r) ?? ""}`, years, team.color);
  const dated = tab === "car" || tab === "money" || tab === "organisation";

  const skyline = shown.map((s) => {
    const own = results.filter((r) => r.seasonId === s.id);
    const st = computeTeamStats(id, own);
    const standings = constructorStandings(own);
    const place = standings.find((x) => x.key === id)?.position ?? null;
    return {
      key: s.id, title: String(s.year), href: life ? `/teams/${id}?season=${s.id}` : undefined, place: life ? place : undefined,
      champion: place === 1 && s.totalRaces > 0 && s.completedRaces >= s.totalRaces,
      facts: life
        ? [{ label: "Points", value: fmtPoints(st.points) }, { label: "Wins", value: String(st.wins) }, { label: "Podiums", value: String(st.podiums) }]
        : [{ label: "Wins", value: String(st.wins) }, { label: "Podiums", value: String(st.podiums) }, { label: "One-twos", value: String(st.oneTwos) }, { label: "Average finish", value: fmtNumber(st.avgFinish, 1) }],
      races: skyOf(own, { team: id }, (r) => races.get(r) ?? "", () => team.color, (d) => names.get(d) ?? ""),
    };
  });

  return (
    <>
      <RecordVisit kind="team" label={team.name} detail={row.sourceName} href={`/teams/${id}`} />
      <SeasonInView view={view} />
      <Stage
        tall={tab === (tabs[0]?.id ?? null)}
        title={team.name}
        color={team.color}
        badge={
          <>
            <FixtureBadge kind={row.sourceKind} />
            {snapshot?.playerTeamId === id && <Badge>Yours</Badge>}
          </>
        }
        kicker={
          <>
            {span && <span>{span}</span>}
            {team.nationality && <span>{team.nationality}</span>}
            {dated && snapshot?.asOfDate && <span>State of {fmtDate(snapshot.asOfDate)}</span>}
          </>
        }
        art={rope && <TeamLight data={rope} label={`Both cars of ${team.name} in ${rope.races.length} races, ${span}. The tables below hold every result.`} />}
        reads={rope && "One car above the middle, one below, through every race, the last one nearest: the further out, the better the finish. Thick where both scored; the largest dots are wins."}
        actions={
          <>
            <ButtonLink href={`/compare/teams?ids=${[id, rival?.key].filter(Boolean).join(",")}&season=${view}`}>Compare</ButtonLink>
            {season && <ButtonLink href={`/analysis?season=${view}&team=${id}`}>Analyse</ButtonLink>}
            <CoreLink node={`team:${id}`} view={view} />
            <FollowButton who={{ k: "team", id: String(id), n: team.name }} />
            {stats.raceWeekends > 0 && <ShareLink node={`team:${id}`} />}
          </>
        }
      >
        {stats.raceWeekends > 0 && (
          <Numbers
            items={
              life || !standing
                ? [{ label: "Wins", value: stats.wins }, { label: "Podiums", value: stats.podiums }, { label: "Points", value: fmtPoints(stats.points) }]
                : [
                    { label: `${season?.year} championship`, value: `P${standing.position}` },
                    { label: "Points", value: fmtPoints(standing.points) },
                    ...(gap == null || !rival ? [] : [{ label: gap >= 0 ? "Points ahead" : `Points to P${rival.position}`, value: fmtPoints(Math.abs(gap)) }]),
                  ]
            }
          />
        )}
      </Stage>
      {tab && <Tabs items={tabs} current={tab} label="Constructor" href={(t) => `/teams/${id}?${new URLSearchParams({ season: view, ...(t === tabs[0].id ? {} : { tab: t }) })}`} />}
      {tab === tabs[0]?.id && (
        <div className="mt-10">
          <Skyline rows={skyline} large={skyline.length === 1} label="Both cars in every race, season by season" />
          <p className="mt-4 text-xs text-fg-3">The better placed car stands on the line, the other one hangs under it. Longer is better, the brightest are wins.</p>
        </div>
      )}
      {tab === tabs[0]?.id && rope && <CoreNotes career={team.sourceId} view={view} node={`team:${id}`} without="rank-wins" />}
      <div className="mt-8">
        {!tab && <EmptyState title="Nothing stored for this constructor beyond the name" />}
        {tab === "season" && season && <TeamSeason teamId={id} ov={await seasonOverview(season)} seasonId={season.id} stops={(await listSeasonPitStops(season.id)).stops} />}
        {tab === "history" && (await history())}
        {tab === "history" && rope && <div className="people-room mt-14"><LifeView career={team.sourceId} of={`team:${id}`} view="marks" /></div>}
        {dated && (await savedState())}
      </div>
    </>
  );

  async function history() {
    const [earlier, objectives, layouts, finals, totals] = await Promise.all([listEarlier(team.sourceId), listObjectives(team.sourceId), layoutByRace(team.sourceId), listFinals(team.sourceId), listPastTotals(team.sourceId)]);
    const own = computeTeamStats(id, results);
    const past = earlier.teams.get(id);
    const titles = seasons.filter((s) => s.totalRaces > 0 && s.completedRaces >= s.totalRaces && constructorStandings(results.filter((r) => r.seasonId === s.id))[0]?.key === id).length;
    return (
      <div className="space-y-14">
        <TeamHistory teamId={id} seasons={seasons} results={results} names={names} objectives={objectives} layouts={layouts} isPlayer={snapshot?.playerTeamId === id} />
        <ReachTable id="team-reach" races="Races" before={past} career={own.raceWeekends ? { ...NONE, starts: own.raceWeekends, wins: own.wins, podiums: own.podiums, fastestLaps: results.filter((r) => r.teamId === id && r.session === "race" && r.fastestLap).length, points: own.points, titles } : null} />
        {past?.real ? <PastSeasons id="team-before" seasons={past.seasons} name={past.real} /> : <PastPlaces id="team-before" rows={finals.filter((f) => f.championship === "constructor" && f.teamId === id)} totals={totals.find((t) => t.t.teamId === id)?.t} />}
      </div>
    );
  }

  /** The highest newest balance of all constructors: where the scale of this one ends. */
  function richest(balances: Awaited<ReturnType<typeof listTeamBalances>>, teams: Awaited<ReturnType<typeof listTeamsOfSource>>) {
    const newest = [...Map.groupBy(balances, (b) => b.teamId)].map(([t, list]) => ({ team: t, balance: list.reduce((a, b) => (b.date > a.date ? b : a)).balance })).sort((a, b) => b.balance - a.balance);
    return newest.length > 1 ? { ...newest[0], name: newest[0].team === id ? null : (teams.find((t) => t.id === newest[0].team)?.name ?? null), rank: 1 + newest.findIndex((x) => x.team === id), of: newest.length } : null;
  }

  async function savedState() {
    const x = await getTeamExtended(id);
    const asOf = snapshot?.asOfDate ?? null;
    if (tab === "money") {
      const [budgets, balances, teams] = await Promise.all([listBudgets(team.sourceId), listTeamBalances(team.sourceId), listTeamsOfSource(team.sourceId)]);
      return <TeamMoney budgets={budgets.filter((b) => b.teamId === id)} balances={balances.filter((b) => b.teamId === id)} txns={x.txns} isPlayer={snapshot?.playerTeamId === id} color={team.color} richest={richest(balances, teams)} />;
    }
    if (tab === "organisation") {
      const history = await listFacilityHistory(team.sourceId);
      return <TeamOrganisation {...x} history={history.filter((h) => h.teamId === id)} asOf={asOf} color={team.color} />;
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
        color={team.color}
        asOf={asOf}
        rules={saved?.rules ?? null}
      />
    );
  }
}
