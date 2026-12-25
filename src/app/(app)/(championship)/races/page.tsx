import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Welcome } from "@/components/layout/welcome";
import { CalendarLight, type CalendarData } from "@/components/stage/calendar-light";
import { Stage } from "@/components/stage/stage";
import { HowClose, type Close } from "@/components/race/how-close";
import { Circuits, type Circuit } from "@/components/race/circuits";
import { RoundList, type Round } from "@/components/race/round-list";
import { StatTable, type StatColumn } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { orderFromStages, placesChanged, type ResultFact } from "@/lib/analytics";
import { careerView } from "@/lib/context";
import { driverName, fmtDate, humanize } from "@/lib/format";
import { outlineOf, RING } from "@/lib/tracks";
import { getDriversByIds, getTeamsByIds, listCareerRaces, listRaces, loadFacts, resolveSeason } from "@/services/data";

export const metadata: Metadata = { title: "Calendar and results" };

export default function RacesPage(props: PageProps<"/races">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Races searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Races({ searchParams }: { searchParams: PageProps<"/races">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole, view, all } = await resolveSeason(sp.season, "/races");
  if (!season) return <Welcome />;
  const career = all.filter((s) => s.sourceId === season.sourceId).sort((a, b) => a.year - b.year);
  const [races, { results, qualifying, stages }] = await Promise.all([
    whole ? listCareerRaces(season.sourceId) : listRaces(season.id),
    loadFacts(whole ? { sourceId: season.sourceId } : { seasonId: season.id }),
  ]);
  const main = Map.groupBy(
    results.filter((r) => r.session === "race"),
    (r) => r.raceId,
  );
  const at = (raceId: number, place: number) => main.get(raceId)?.find((r) => r.finishPosition === place);
  const poles = new Map(qualifying.filter((q) => q.position === 1).map((q) => [q.raceId, q]));
  const sprintPoles = new Map(orderFromStages(stages, "sprint").filter((q) => q.position === 1).map((q) => [q.raceId, q]));
  const sprintWins = new Map(results.filter((r) => r.session === "sprint" && r.finishPosition === 1).map((r) => [r.raceId, r]));
  const shown = [...results.filter((r) => r.finishPosition === 1), ...poles.values(), ...sprintPoles.values()];
  const [driverRows, teamRows] = await Promise.all([getDriversByIds([...new Set(shown.map((r) => r.driverId))]), getTeamsByIds([...new Set(shown.map((r) => r.teamId))])]);
  const driversById = new Map(driverRows.map((d) => [d.id, d]));
  const teamsById = new Map(teamRows.map((t) => [t.id, t]));
  const who = (r?: { driverId: number; teamId: number }) => {
    const d = r && driversById.get(r.driverId);
    return d ? { v: d.lastName, title: driverName(d), color: teamsById.get(r.teamId)?.color ?? null, href: `/drivers/${d.id}?season=${view}` } : null;
  };
  // A gap exists only when second place finished on the winner's lap.
  const margin = (a?: ResultFact, b?: ResultFact) => (a?.totalTimeMs && b?.totalTimeMs && a.lapsCompleted === b.lapsCompleted ? b.totalTimeMs - a.totalTimeMs : null);
  const next = races.find((r) => !r.race.completed)?.race.id;
  const done = races.filter((r) => r.race.completed);
  const has = (test: (r: (typeof races)[number]) => boolean) => done.some(test);
  const extra = has(({ race }) => race.raceTempC != null || race.safetyCars != null);
  const columns: StatColumn[] = [
    { key: "round", label: "Rd", format: "int", firstDir: "asc", mute: true },
    { key: "race", label: "Grand Prix" },
    ...(whole ? [{ key: "season", label: "Season", align: "right", mute: true, filter: "All seasons" } satisfies StatColumn] : []),
    { key: "circuit", label: "Circuit", mute: true, priority: 3, ...(whole ? { filter: "All circuits" } : {}) },
    ...(races.some((r) => r.layout) ? [{ key: "type", label: "Circuit type", mute: true, priority: 3, hidden: true, title: "The game's own circuit type" } satisfies StatColumn] : []),
    { key: "date", label: "Date", format: "date", mute: true, priority: 2 },
    { key: "pole", label: "Pole", priority: 2 },
    { key: "winner", label: "Winner" },
    ...(sprintPoles.size ? [{ key: "sprintPole", label: "Sprint pole", priority: 3, title: "First in sprint qualifying: the best lap of SQ3" } satisfies StatColumn] : []),
    ...(sprintWins.size ? [{ key: "sprintWin", label: "Sprint winner", priority: 3 } satisfies StatColumn] : []),
    { key: "grid", label: "Won from", format: "int", firstDir: "asc", title: "Winner's grid position" },
    { key: "margin", label: "Margin, s", format: "sec3", title: "Gap to second place when both finished on the same lap", priority: 2 },
    { key: "out", label: "Retired", format: "int", title: "Cars that retired from the race", priority: 2 },
    { key: "moved", label: "Places changed", format: "int", hidden: true, title: "Sum of |grid − finish| over classified finishers. Not a count of overtakes." },
    ...(extra
      ? [
          { key: "sc", label: "SC", format: "int", title: "Safety cars", priority: 3 } satisfies StatColumn,
          { key: "vsc", label: "VSC", format: "int", title: "Virtual safety cars", priority: 3 } satisfies StatColumn,
          { key: "air", label: "Conditions", align: "right", title: "Air temperature and rain in the race", priority: 3 } satisfies StatColumn,
        ]
      : []),
  ];
  const lists = [...Map.groupBy(races, (r) => r.year).values()];
  const stops = lists.map((l) => l.map(({ race, circuitName }) => {
    const win = at(race.id, 1);
    return { id: race.id, round: race.round, name: race.name, short: race.name.replace(/ Grand Prix$/, ""), path: outlineOf(circuitName)?.path ?? (circuitName ? RING : null), winner: win ? (driversById.get(win.driverId)?.lastName ?? null) : null, color: win ? (teamsById.get(win.teamId)?.color ?? null) : null, run: race.completed };
  }));
  // The next round stands in front; with none left, the last one that was run.
  const front = stops.flat().find((s) => s.id === next) ?? stops.flat().at(-1);
  const calendar: CalendarData = { turns: stops.map((l, i) => ({ year: lists[i][0]?.year ?? 0, stops: l })).filter((t) => t.stops.length), front: front?.id ?? 0 };
  const rounds: Round[] = whole ? [] : races.map(({ race, circuitName }) => {
    const win = at(race.id, 1);
    const by = margin(win, at(race.id, 2));
    const [driver, team] = [win && driversById.get(win.driverId), win && teamsById.get(win.teamId)];
    return {
      id: race.id, round: race.round, name: race.name, circuit: circuitName, path: outlineOf(circuitName)?.path ?? null, date: race.raceDate ? fmtDate(race.raceDate).slice(0, -5) : null, sprint: race.hasSprint,
      state: race.completed ? "run" : race.id === next ? "next" : "coming",
      winner: driver ? { name: driver.lastName, team: team?.name ?? null, color: team?.color ?? null } : null,
      how: [win?.gridPosition != null && `from P${win.gridPosition}`, by != null && `${(by / 1000).toFixed(3)} s ahead`].filter(Boolean).join(", ") || null,
    };
  });
  const close = done.flatMap(({ race, year }): Close[] => {
    const win = at(race.id, 1);
    const by = margin(win, at(race.id, 2));
    return win && by != null ? [{ id: race.id, race: whole ? `${year} ${race.name}` : race.name, winner: driversById.get(win.driverId)?.lastName ?? "—", ms: by, color: teamsById.get(win.teamId)?.color ?? null }] : [];
  });
  const circuits = [...Map.groupBy(races.filter((r) => r.race.circuitId != null && r.circuitName), (r) => r.race.circuitId!)].map(([id, held]): Circuit => {
    const wins = held.flatMap(({ race }) => { const w = at(race.id, 1); return w ? [w] : []; });
    const most = [...Map.groupBy(wins, (w) => w.driverId).values()].sort((a, b) => b.length - a.length || wins.indexOf(b.at(-1)!) - wins.indexOf(a.at(-1)!))[0];
    const last = held.at(-1)!;
    return {
      id, name: last.circuitName!, country: last.race.country, path: outlineOf(last.circuitName)?.path ?? null, saved: last.saved, races: wins.length,
      best: most ? { name: driversById.get(most[0].driverId)?.lastName ?? "—", wins: most.length, color: teamsById.get(most.at(-1)!.teamId)?.color ?? null } : null,
    };
  }).sort((a, b) => b.races - a.races || a.name.localeCompare(b.name));
  return (
    <>
      <Stage
        tall
        title={whole ? "Calendar and results" : `Calendar ${season.year}`}
        kicker={whole ? `The entire career, ${career[0].year} to ${career.at(-1)!.year}` : "Calendar and results"}
        description={`${done.length} of ${races.length} rounds run`}
        color={front?.run ? front.color : null}
        art={front && <CalendarLight data={calendar} label={`${whole ? "Every race of the career" : `The calendar of ${season.year}`} as one wire of light with the outline of every circuit. ${front.run ? `The last race, ${front.name}, was won by ${front.winner ?? "an unknown driver"}` : `${front.name} is next`}.`} />}
        reads={front && `Every circuit on one wire, in the order of the rounds and the colour of its winner${whole ? ", each ring a season" : ""}.`}
        meta={[
          { label: "Race winners", value: new Set(done.map((r) => at(r.race.id, 1)?.driverId).filter(Boolean)).size || null },
          { label: "Pole sitters", value: new Set([...poles.values()].map((p) => p.driverId)).size || null },
          { label: "Sprint weekends", value: races.filter((r) => r.race.hasSprint).length },
        ]}
      />
      {!whole && (
        <>
          <RoundList rounds={rounds} />
          <p className="-mt-6 mb-10 text-[0.8125rem] text-fg-3">
            A mod has put another circuit in the place of one? Say which among <Link href={`/races?season=${careerView(season.sourceId, true)}#circuits`} className="text-accent underline underline-offset-2 hover:decoration-2">the circuits of the career</Link>.
          </p>
        </>
      )}
      <HowClose races={close} without={done.length - close.length} />
      <StatTable
        key={whole ? "career" : season.id}
        id={whole ? "calendar-career" : "calendar"}
        toggles={whole ? [{ column: "winner", label: "Only races run", defaultOn: true }] : undefined}
        level="primary"
        title={whole ? undefined : "In figures"}
        noun={["round", "rounds"]}
        search="Find a race, circuit or driver"
        columns={columns}
        source={
          extra
            ? "Stored results and session conditions. Scheduled rounds have no conditions: the save does not hold future weather."
            : "Stored results. Pole positions exist for the current season only, because the game deletes older qualifying."
        }
        rows={races.map(({ race, circuitName, layout, year }) => {
          const win = at(race.id, 1);
          const field = main.get(race.id) ?? [];
          return {
            id: race.id,
            href: `/races/${race.id}`,
            className: race.id === next ? "row-next" : undefined,
            cells: {
              race: { v: race.name, badge: [race.hasSprint && "Sprint", race.id === next && "Next"].filter(Boolean).join(", ") || undefined },
              round: race.round,
              season: year,
              circuit: circuitName,
              type: layout && humanize(layout),
              date: { v: race.raceDate, t: race.raceDate && !whole ? fmtDate(race.raceDate).slice(0, -5) : undefined },
              pole: who(poles.get(race.id)),
              winner: who(win),
              sprintPole: who(sprintPoles.get(race.id)),
              sprintWin: who(sprintWins.get(race.id)),
              grid: win?.gridPosition != null ? { v: win.gridPosition, t: `P${win.gridPosition}` } : null,
              margin: margin(win, at(race.id, 2)),
              out: race.completed && field.length ? field.filter((r) => r.status === "dnf").length : null,
              moved: field.length ? placesChanged(field) : null,
              sc: race.safetyCars,
              vsc: race.virtualSafetyCars,
              air: race.raceTempC == null ? null : { v: race.raceTempC, t: `${race.raceTempC.toFixed(0)} °C${race.raceRain ? ", rain" : ""}` },
            },
          };
        })}
      />
      {whole && circuits.length > 0 && <Circuits list={circuits} />}
    </>
  );
}
