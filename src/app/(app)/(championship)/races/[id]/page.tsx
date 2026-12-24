import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BarRows } from "@/components/charts/rows";
import { CoreNotes } from "@/components/core/core-notes";
import { CoreLink } from "@/components/layout/core-link";
import { RecordVisit } from "@/components/layout/record-visit";
import { SeasonInView } from "@/components/layout/season-in-view";
import { RaceLight } from "@/components/stage/race-light";
import { Stage } from "@/components/stage/stage";
import { Classification } from "@/components/race/classification";
import { RaceBrief } from "@/components/race/race-brief";
import { conditions, FactLines, weekendFacts } from "@/components/race/race-summary";
import { PitStopTable, PracticeTable, QualifyingTable } from "@/components/race/sessions";
import { StatTable } from "@/components/tables/stat-table";
import { Badge, FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pickTab, Tabs, type TabItem } from "@/components/ui/tabs";
import { atTheFlag, driverStandings, orderFromStages, raceGaps, standingsMovement } from "@/lib/analytics";
import { CIRCUITS } from "@/lib/core/geo";
import { driverName, fmtDate, fmtSigned } from "@/lib/format";
import { getDriversByIds, getRace, getRaceNeighbours, getRaceResults, getTeamsByIds, loadFacts } from "@/services/data";
import { getRaceExtended } from "@/services/extended";
import { latestTeamOf } from "@/services/views";

export const metadata: Metadata = { title: "Race weekend" };

export default function RacePage(props: PageProps<"/races/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Race params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Race({ params, searchParams }: Pick<PageProps<"/races/[id]">, "params" | "searchParams">) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const found = await getRace(id);
  if (!found) notFound();
  const { race, season, circuit } = found;
  const [weekend, x, nav] = await Promise.all([getRaceResults(id), getRaceExtended(id), getRaceNeighbours(season.id, race.round)]);
  const main = weekend.results.filter((r) => r.result.session === "race");
  const sprint = weekend.results.filter((r) => r.result.session === "sprint");
  const tabs: TabItem[] = [
    { id: "race", label: "Race" },
    { id: "qualifying", label: "Qualifying" },
    ...(x.stages.some((s) => s.s.shootout) ? [{ id: "sprint-qualifying", label: "Sprint qualifying" }] : []),
    ...(sprint.length ? [{ id: "sprint", label: "Sprint" }] : []),
    ...(x.practice.length ? [{ id: "practice", label: "Practice" }] : []),
    ...(x.stops.length ? [{ id: "stops", label: "Pit stops", count: x.stops.length }] : []),
  ];
  const tab = pickTab(tabs, (await searchParams).tab);
  const winner = main.find((r) => r.result.finishPosition === 1);
  const laps = winner?.result.lapsCompleted;
  const stopsOf = new Map<number, number>();
  for (const s of x.stops) stopsOf.set(s.driver.id, (stopsOf.get(s.driver.id) ?? 0) + 1);
  const name = `${season.year}-r${race.round}`;
  const path = circuit && CIRCUITS[circuit.name]?.path;
  const known = new Map(main.map((r) => [r.driver.id, r]));
  const flag = main.length ? atTheFlag((await loadFacts({ seasonId: season.id })).results.filter((r) => r.raceId === id)).map((x) => {
    const r = known.get(x.driverId)!;
    const ms = r.result.totalTimeMs! - winner!.result.totalTimeMs!;
    return { id: x.driverId, name: driverName(r.driver), short: r.driver.lastName, color: r.team.color, place: r.result.finishPosition!, behind: x.behind, laps: x.laps, gap: x.laps ? `+${x.laps} ${x.laps === 1 ? "lap" : "laps"}` : ms ? `+${(ms / 1000).toFixed(3)}` : "Winner" };
  }) : [];

  return (
    <div>
      <RecordVisit kind="race" label={`${season.year} ${race.name}`} detail={`Round ${race.round}`} href={`/races/${id}`} />
      <SeasonInView view={String(season.id)} />
      <Stage
        title={race.name}
        kicker={<>Round {race.round} of {season.year}, {fmtDate(race.raceDate)}</>}
        badge={<>{race.hasSprint && <Badge>Sprint weekend</Badge>} <FixtureBadge kind={found.sourceKind} /></>}
        color={winner?.team.color}
        art={path && <RaceLight data={{ path, cars: flag, color: winner?.team.color }} label={flag.length ? `${circuit?.name}, with the first cars where they were when the winner finished: ${flag.slice(0, 3).map((x) => `${x.name} ${x.gap}`).join(", ")}.` : `The outline of ${circuit?.name}.`} />}
        reads={!path ? undefined : flag.length ? "Every car where it was on the circuit as the winner took the flag, worked out from the stored times and average laps." : main.length ? "The circuit, in the colour of the car that won." : "The circuit of a race that has not been run yet."}
        description={[circuit?.name, laps ? `${laps} laps` : null].filter(Boolean).join(", ")}
        actions={
          <>
            <CoreLink node={`race:${race.id}`} />
            {nav.prev && (
              <ButtonLink href={`/races/${nav.prev.id}`} variant="ghost" aria-label={`R${nav.prev.round}, previous: ${nav.prev.name}`}>
                <ChevronLeft className="size-4" /> R{nav.prev.round}
              </ButtonLink>
            )}
            {nav.next && (
              <ButtonLink href={`/races/${nav.next.id}`} variant="ghost" aria-label={`R${nav.next.round}, next: ${nav.next.name}`}>
                R{nav.next.round} <ChevronRight className="size-4" />
              </ButtonLink>
            )}
          </>
        }
      />
      {!race.completed ? (
        <RaceBrief race={race} circuit={circuit} season={season} sourceId={season.sourceId} />
      ) : (
        <>
          <Tabs label="Sessions" items={tabs} current={tab} href={(t) => `/races/${id}${t === "race" ? "" : `?tab=${t}`}`} />
          {tab === "race" && <CoreNotes career={season.sourceId} node={`race:${id}`} />}
          <div className="mt-4">
            {tab === "race" && (
              <>
                <Classification id="race-result" title="Classification" rows={main} stops={stopsOf} exportName={`${name}-race`} />
                <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
                  <Panel title="Weekend" flush source={conditions(race).length ? "Air temperature and rain as stored per session." : undefined}>
                    <FactLines items={[...weekendFacts(weekend), ...conditions(race)]} />
                  </Panel>
                  <RacePace seasonId={season.id} raceId={id} rows={main} />
                  <AfterRound seasonId={season.id} round={race.round} />
                </div>
              </>
            )}
            {tab === "qualifying" && <QualifyingTable id="race-qualifying" title="Qualifying" stages={x.stages} qualifying={weekend.qualifying} grid={main} />}
            {tab === "sprint-qualifying" && <QualifyingTable id="race-shootout" title="Sprint qualifying" stages={x.stages} qualifying={[]} grid={sprint} shootout />}
            {tab === "sprint" && <Classification id="race-sprint" title="Sprint classification" rows={sprint} qualified={sprintOrder(x.stages)} exportName={`${name}-sprint`} />}
            {tab === "practice" && <PracticeTable practice={x.practice} rain={race.practiceRain} />}
            {tab === "stops" && <PitStopTable stops={x.stops} stages={x.stopStages} awards={x.awards} />}
          </div>
        </>
      )}
    </div>
  );
}

/** Place of every driver in sprint qualifying. */
const sprintOrder = (stages: Awaited<ReturnType<typeof getRaceExtended>>["stages"]) =>
  new Map(orderFromStages(stages.map(({ s, driver, team }) => ({ ...s, driverId: driver.id, teamId: team.id, seasonId: 0, round: 0 })), "sprint").map((q) => [q.driverId, q.position]));

/** Average lap of every classified car against the winner's, lapped cars included. */
async function RacePace({ seasonId, raceId, rows }: { seasonId: number; raceId: number; rows: Awaited<ReturnType<typeof getRaceResults>>["results"] }) {
  const facts = (await loadFacts({ seasonId })).results.filter((r) => r.raceId === raceId);
  const gaps = rows
    .flatMap(({ driver, team }) => raceGaps(driver.id, facts).map((g) => ({ driver, team, g })))
    .sort((a, b) => a.g.gapPerLapMs - b.g.gapPerLapMs);
  return (
    <Panel chart="race-gaps" title="Average lap against the winner" subtitle="seconds per lap" source="Calculated: total time ÷ own laps, minus the winner's. Stops, tyres and safety cars are inside the value.">
      {gaps.length ? (
        <BarRows
          labelWidth="8rem"
          valueWidth="4rem"
          rows={gaps.filter((r) => r.g.gapPerLapMs !== 0).map(({ driver, team, g }) => ({ key: driver.id, label: driver.lastName, color: team.color, href: `/drivers/${driver.id}`, value: Math.max(0, g.gapPerLapMs), text: fmtSigned(g.gapPerLapMs / 1000, 3) }))}
        />
      ) : (
        <EmptyState title="No race times stored">Import the save again to add them.</EmptyState>
      )}
    </Panel>
  );
}

async function AfterRound({ seasonId, round }: { seasonId: number; round: number }) {
  const results = (await loadFacts({ seasonId })).results.filter((r) => r.round <= round);
  const table = driverStandings(results);
  const moves = standingsMovement(results, driverStandings);
  const teamOf = new Map(table.map((s) => [s.key, latestTeamOf(s.key, results)!]));
  const [drivers, teams] = await Promise.all([getDriversByIds(table.map((s) => s.key)), getTeamsByIds([...new Set(teamOf.values())])]);
  return (
    <StatTable
      id="race-standings"
      title="Championship after this round"
      headActions={
        <Link href={`/seasons/${seasonId}`} className="link text-xs">
          Season
        </Link>
      }
      noun={["driver", "drivers"]}
      columns={[
        { key: "pos", label: "Pos", format: "pos" },
        { key: "driver", label: "Driver" },
        { key: "move", label: "+/−", format: "signed", title: "Change since the previous round" },
        { key: "points", label: "Pts", format: "points", strong: true },
      ]}
      rows={table.map((s) => {
        const d = drivers.find((x) => x.id === s.key)!;
        const m = moves.get(s.key);
        return {
          id: s.key,
          href: `/drivers/${s.key}`,
          cells: {
            driver: { v: driverName(d), color: teams.find((t) => t.id === teamOf.get(s.key))?.color ?? null },
            pos: s.position,
            move: m === "new" ? { v: null, t: "new" } : m == null ? null : m === 0 ? { v: 0, t: "=", tone: "mute" } : { v: m, tone: m > 0 ? "pos" : "neg" },
            points: s.points,
          },
        };
      })}
    />
  );
}
