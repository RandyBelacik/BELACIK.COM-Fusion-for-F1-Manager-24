/** Page-level view models: combine data access with the analytics engine. */
import "server-only";
import {
  computeDriverStats,
  computeTeamStats,
  constructorStandings,
  driverStandings,
  pointsAvailable,
  pointsProgression,
  positionProgression,
  recentForm,
  rulesFromResults,
  standingsMovement,
  titleHistory,
  titleStatus,
  type CalendarRound,
  type EntrantKind,
  type PointsRules,
  type ResultFact,
} from "@/lib/analytics";
import type { LinkedRow } from "@/components/analysis/linked-standings";
import { driverName } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listDrivers, listRaces, listSeasons, listSources, listTeams, loadFacts, type DriverRow, type SeasonSummary } from "./data";
import { getSnapshot } from "./extended";

/** The team a driver represented in the last of the given facts, which arrive in order of season and round. */
export function latestTeamOf(driverId: number, results: ResultFact[]): number | undefined {
  for (let i = results.length - 1; i >= 0; i--) if (results[i].driverId === driverId) return results[i].teamId;
  return undefined;
}

/** Last names, with an initial where two drivers of the set share one. */
export function shortNames(list: DriverRow[]): Map<number, string> {
  const count = new Map<string, number>();
  for (const d of list) count.set(d.lastName, (count.get(d.lastName) ?? 0) + 1);
  return new Map(list.map((d) => [d.id, count.get(d.lastName)! > 1 ? `${d.firstName.charAt(0)}. ${d.lastName}` : d.lastName]));
}

/** Points rules of a season: from the save's regulations, otherwise read off its results. */
export function rulesOf(season: SeasonSummary, results: ResultFact[]): PointsRules | null {
  const r = season.rules;
  return r
    ? { racePoints: r.racePoints, sprintPoints: r.sprintPoints, fastestLapPoint: r.fastestLapPoint, polePoint: r.polePoint, doubleLastRace: r.doubleLastRace, derived: r.sprintAssumed }
    : rulesFromResults(results);
}

export async function seasonOverview(season: SeasonSummary) {
  const [{ results, qualifying, stages }, raceList, snapshot] = await Promise.all([loadFacts({ seasonId: season.id }), listRaces(season.id), getSnapshot(season.sourceId)]);
  const dStand = driverStandings(results);
  const cStand = constructorStandings(results);
  const dMove = standingsMovement(results, driverStandings);
  const cMove = standingsMovement(results, constructorStandings);
  const [driverRows, teamRows] = await Promise.all([getDriversByIds(dStand.map((s) => s.key)), getTeamsByIds(cStand.map((s) => s.key))]);
  const driversById = new Map(driverRows.map((d) => [d.id, d]));
  const teamsById = new Map(teamRows.map((t) => [t.id, t]));
  const short = shortNames(driverRows);
  const playerTeamId = snapshot?.playerTeamId ?? null;

  const driverTable = dStand.map((s) => ({
    ...s,
    driver: driversById.get(s.key)!,
    team: teamsById.get(latestTeamOf(s.key, results) ?? -1),
    teamsCount: new Set(results.filter((r) => r.driverId === s.key).map((r) => r.teamId)).size,
    movement: dMove.get(s.key),
    stats: computeDriverStats(s.key, results, qualifying),
  }));
  const teamTable = cStand.map((s) => ({ ...s, team: teamsById.get(s.key)!, movement: cMove.get(s.key), stats: computeTeamStats(s.key, results) }));

  const completed = raceList.filter((r) => r.race.completed);
  const calendar: CalendarRound[] = raceList.map(({ race }) => ({ round: race.round, completed: race.completed, sprint: race.hasSprint }));
  const rules = rulesOf(season, results);
  const remaining = calendar.filter((r) => !r.completed).length;
  const title = (kind: EntrantKind) => {
    if (!rules || !results.length) return null;
    const standings = kind === "driver" ? driverStandings : constructorStandings;
    const status = titleStatus(kind === "driver" ? dStand : cStand, pointsAvailable(calendar, rules, kind), remaining);
    return status && { ...status, history: titleHistory(results, calendar, rules, kind, standings) };
  };
  const drivers = title("driver");
  const constructors = title("constructor");

  const rowsOf = (kind: EntrantKind): LinkedRow[] => {
    const driver = kind === "driver";
    const prog = pointsProgression(results, (r) => (driver ? r.driverId : r.teamId));
    const pos = positionProgression(results, driver ? driverStandings : constructorStandings, prog.series.map((s) => s.key));
    const cumulative = new Map(prog.series.map((s) => [s.key, s.cumulative]));
    const positions = new Map(pos.series.map((s) => [s.key, s.positions]));
    const shared = (key: number) => ({ cumulative: cumulative.get(key) ?? [], positions: positions.get(key) ?? [] });
    return driver
      ? driverTable.map((d) => ({
          key: d.key,
          href: `/drivers/${d.key}?season=${season.id}`,
          position: d.position,
          name: driverName(d.driver),
          shortName: short.get(d.key)!,
          teamName: d.team?.name ?? null,
          color: d.team?.color ?? null,
          wins: d.wins,
          podiums: d.podiums,
          points: d.points,
          movement: d.movement,
          form: recentForm(d.key, results, 5),
          alive: drivers?.alive.has(d.key),
          own: d.team != null && d.team.id === playerTeamId,
          note: d.teamsCount > 1 ? `${d.teamsCount} teams` : undefined,
          ...shared(d.key),
        }))
      : teamTable.map((t) => ({
          key: t.key,
          href: `/teams/${t.key}?season=${season.id}`,
          position: t.position,
          name: t.team.name,
          shortName: t.team.name,
          teamName: t.team.name,
          color: t.team.color,
          wins: t.wins,
          podiums: t.podiums,
          points: t.points,
          movement: t.movement,
          alive: constructors?.alive.has(t.key),
          own: t.key === playerTeamId,
          ...shared(t.key),
        }));
  };
  const rounds = [...new Set(results.map((r) => r.round))].sort((a, b) => a - b);
  return { results, qualifying, stages, raceList, completed, calendar, rules, driverTable, teamTable, driversById, teamsById, short, rounds, rowsOf, title: { drivers, constructors }, playerTeamId, snapshot };
}
export type SeasonOverview = Awaited<ReturnType<typeof seasonOverview>>;

/** Career rows for every driver, computed per source (drivers never span sources). */
/** Every driver of one career, or of all careers of the workspace. */
export async function driverDirectory(sourceId?: number) {
  const [rows, every, teamRows, seasons] = await Promise.all([listDrivers(), listSources(), listTeams(), listSeasons()]);
  const teamsById = new Map(teamRows.map((t) => [t.team.id, t.team]));
  const years = new Map(seasons.map((s) => [s.id, s.year]));
  const sources = every.filter((s) => sourceId == null || s.id === sourceId);
  const facts = await Promise.all(sources.map(async (src) => ({ src, ...(await loadFacts({ sourceId: src.id })) })));
  return facts.flatMap(({ src, results, qualifying }) => {
    const mine = Map.groupBy(results, (r) => r.driverId);
    return rows
      .filter((r) => r.driver.sourceId === src.id)
      .map(({ driver: d, sourceName, sourceKind }) => {
        const own = mine.get(d.id) ?? [];
        const stats = computeDriverStats(d.id, own, qualifying);
        const team = teamsById.get(own.at(-1)?.teamId ?? -1);
        return {
          id: d.id,
          name: driverName(d),
          lastName: d.lastName,
          nationality: d.nationality,
          number: d.racingNumber,
          sourceName,
          sourceKind,
          teamName: team?.name ?? null,
          teamColor: team?.color ?? null,
          seasons: [...new Set(own.map((r) => years.get(r.seasonId)!))].sort(),
          stats,
        };
      });
  });
}

export async function teamDirectory(sourceId?: number) {
  const [rows, every, drivers] = await Promise.all([listTeams(), listSources(), listDrivers()]);
  const names = new Map(drivers.map((d) => [d.driver.id, d.driver.lastName]));
  const sources = every.filter((s) => sourceId == null || s.id === sourceId);
  const facts = await Promise.all(sources.map(async (src) => ({ src, ...(await loadFacts({ sourceId: src.id })) })));
  return facts.flatMap(({ src, results }) => {
    const latestSeason = results.at(-1)?.seasonId;
    return rows
      .filter((r) => r.team.sourceId === src.id)
      .map(({ team: t, sourceName, sourceKind }) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        nationality: t.nationality,
        sourceName,
        sourceKind,
        lineup: [...new Set(results.filter((r) => r.teamId === t.id && r.seasonId === latestSeason).map((r) => names.get(r.driverId)!))].sort(),
        stats: computeTeamStats(t.id, results),
      }));
  });
}
