import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Aperture, ChevronLeft, ChevronRight } from "lucide-react";
import { BarRows } from "@/components/charts/rows";
import { CoreNotes } from "@/components/core/core-notes";
import { CoreLink } from "@/components/layout/core-link";
import { formText } from "@/components/layout/profile-hero";
import { RecordVisit } from "@/components/layout/record-visit";
import { SeasonInView } from "@/components/layout/season-in-view";
import { RaceLight } from "@/components/stage/race-light";
import { RaceReplay } from "@/components/stage/race-replay";
import { Stage } from "@/components/stage/stage";
import { TrackChoice } from "@/components/race/track-choice";
import { Classification } from "@/components/race/classification";
import { RaceBrief } from "@/components/race/race-brief";
import { conditions, FactLines, type RaceRow, weekendFacts } from "@/components/race/race-summary";
import { PitStopTable, PracticeTable, QualifyingTable } from "@/components/race/sessions";
import { StatTable } from "@/components/tables/stat-table";
import { Badge, FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pickTab, Tabs, type TabItem } from "@/components/ui/tabs";
import { driverStandings, orderFromStages, raceGaps, standingsMovement, type RaceRun } from "@/lib/analytics";
import { outlineOf, RING } from "@/lib/tracks";
import { driverName, fmtDate, fmtGap, fmtSigned } from "@/lib/format";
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
  const known = outlineOf(circuit?.name)?.path;
  const path = known ?? (circuit ? RING : undefined);
  const run = path && circuit && winner?.result.totalTimeMs && laps ? runOf(path, circuit.lengthKm, laps, winner.result.totalTimeMs, main, x.stops) : null;

  return (
    <div>
      <RecordVisit kind="race" label={`${season.year} ${race.name}`} detail={`Round ${race.round}`} href={`/races/${id}`} />
      <SeasonInView view={String(season.id)} />
      <Stage
        title={race.name}
        kicker={<>Round {race.round} of {season.year}, {fmtDate(race.raceDate)}</>}
        badge={<>{race.hasSprint && <Badge>Sprint weekend</Badge>} <FixtureBadge kind={found.sourceKind} /></>}
        color={winner?.team.color}
        art={path && (run
          ? <RaceReplay run={run} label={`${known ? "" : "A ring in place of "}${circuit?.name}, with the cars where they were when the winner finished: ${run.cars.slice(0, 3).map((c) => `${c.name} ${c.gap}`).join(", ")}.`} />
          : <RaceLight data={{ path, run: null, now: 1, color: winner?.team.color }} label={known ? `The outline of ${circuit?.name}.` : `A ring in place of ${circuit?.name}, whose outline is not known.`} />)}
        reads={!path ? undefined : !known ? `Nobody has an outline of ${circuit?.name} here, so ${run ? "the race runs on a ring" : "a ring stands for it"}.` : run ? undefined : main.length ? "The circuit, in the colour of the car that won." : "The circuit of a race that has not been run yet."}
        description={[circuit?.name, laps ? `${laps} laps` : null].filter(Boolean).join(", ")}
        actions={
          <>
            {circuit && <TrackChoice id={circuit.id} name={circuit.name} saved={found.saved} />}
            <CoreLink node={`race:${race.id}`} />
            {main.length > 0 && <ButtonLink href={`/poster?of=race:${race.id}`} variant="ghost"><Aperture aria-hidden className="size-4" />Poster</ButtonLink>}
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

/** The race as a film: what the save holds of every car that started, first the classified ones in their order. */
function runOf(path: string, lengthKm: number | null, laps: number, ms: number, rows: RaceRow[], stops: Awaited<ReturnType<typeof getRaceExtended>>["stops"]): RaceRun {
  return {
    path, laps, ms,
    // The boxes of a grid are eight metres apart; without a stored length the circuit counts as five kilometres.
    slot: 8 / ((lengthKm || 5) * 1000),
    cars: rows.filter((r) => r.result.status !== "dns").toSorted((a, b) => (a.result.finishPosition ?? 99) - (b.result.finishPosition ?? 99)).map(({ result: r, driver, team }) => {
      const down = laps - (r.lapsCompleted ?? laps);
      const gap = r.finishPosition === 1 ? "Winner" : down > 0 ? `+${down} ${down === 1 ? "lap" : "laps"}` : r.totalTimeMs != null ? fmtGap(r.totalTimeMs - ms) : "—";
      return {
        id: driver.id, name: driverName(driver), short: driver.lastName, color: team.color, grid: r.gridPosition, place: r.finishPosition, laps: r.lapsCompleted ?? 0, ms: r.totalTimeMs, gap,
        out: r.finishPosition != null ? null : r.status === "dnf" ? r.lapsCompleted != null ? `out, lap ${r.lapsCompleted}` : "out" : formText({ status: r.status, finishPosition: null }),
        stops: stops.filter((x) => x.driver.id === driver.id && x.s.lap != null).map((x): [number, number] => [x.s.lap!, x.s.durationMs]),
      };
    }),
  };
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
