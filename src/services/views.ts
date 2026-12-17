/** Page-level view models: combine data access with the analytics engine. */
import "server-only";
import {
  computeDriverStats,
  computeTeamStats,
  constructorStandings,
  driverStandings,
  pointsProgression,
  type QualifyingFact,
  type ResultFact,
} from "@/lib/analytics";
import { getDriversByIds, getTeamsByIds, listRaces, loadFacts, type DriverRow, type TeamRow } from "./data";

/** The team a driver represented in their latest result within the given facts. */
export function latestTeamOf(driverId: number, results: ResultFact[]): number | undefined {
  let best: ResultFact | undefined;
  for (const r of results) {
    if (r.driverId !== driverId) continue;
    if (!best || r.seasonId > best.seasonId || (r.seasonId === best.seasonId && r.round >= best.round)) best = r;
  }
  return best?.teamId;
}

export async function seasonOverview(seasonId: number) {
  const [{ results, qualifying }, raceList] = await Promise.all([loadFacts({ seasonId }), listRaces(seasonId)]);
  const dStand = driverStandings(results);
  const cStand = constructorStandings(results);
  const driverIds = [...new Set(results.map((r) => r.driverId))];
  const teamIds = [...new Set(results.map((r) => r.teamId))];
  const [driverRows, teamRows] = await Promise.all([getDriversByIds(driverIds), getTeamsByIds(teamIds)]);
  const driversById = new Map(driverRows.map((d) => [d.id, d]));
  const teamsById = new Map(teamRows.map((t) => [t.id, t]));

  const driverTable = dStand.map((s) => {
    const stats = computeDriverStats(s.key, results, qualifying);
    const teamIdsOfDriver = [...new Set(results.filter((r) => r.driverId === s.key).map((r) => r.teamId))];
    return {
      ...s,
      driver: driversById.get(s.key)!,
      team: teamsById.get(latestTeamOf(s.key, results) ?? -1),
      teamsCount: teamIdsOfDriver.length,
      stats,
    };
  });
  const teamTable = cStand.map((s) => ({ ...s, team: teamsById.get(s.key)!, stats: computeTeamStats(s.key, results) }));

  const completed = raceList.filter((r) => r.race.completed);
  const roundNames = new Map(raceList.map((r) => [r.race.round, r.race.name]));
  const prog = pointsProgression(results, (r) => r.driverId);
  const teamProg = pointsProgression(results, (r) => r.teamId);
  return { results, qualifying, raceList, completed, driverTable, teamTable, driversById, teamsById, prog, teamProg, roundNames };
}

export type SeasonOverview = Awaited<ReturnType<typeof seasonOverview>>;

export function nameMaps(drivers: DriverRow[], teams: TeamRow[]) {
  return { driversById: new Map(drivers.map((d) => [d.id, d])), teamsById: new Map(teams.map((t) => [t.id, t])) };
}

/** Facts restricted to a subset of seasons (null = all). */
export function filterFacts(results: ResultFact[], qualifying: QualifyingFact[], seasonId: number | null) {
  if (seasonId == null) return { results, qualifying };
  return { results: results.filter((r) => r.seasonId === seasonId), qualifying: qualifying.filter((q) => q.seasonId === seasonId) };
}

/** Career rows for every driver, computed per source (drivers never span sources). */
export async function driverDirectory() {
  const { listDrivers, listSources, listTeams, getSeasonYears } = await import("./data");
  const [rows, sources, teamRows] = await Promise.all([listDrivers(), listSources(), listTeams()]);
  const teamsById = new Map(teamRows.map((t) => [t.team.id, t.team]));
  const out = [];
  for (const src of sources) {
    const { results, qualifying } = await loadFacts({ sourceId: src.id });
    const years = await getSeasonYears([...new Set(results.map((r) => r.seasonId))]);
    for (const row of rows.filter((r) => r.driver.sourceId === src.id)) {
      const d = row.driver;
      const stats = computeDriverStats(d.id, results, qualifying);
      const team = teamsById.get(latestTeamOf(d.id, results) ?? -1);
      const seasons = [...new Set(results.filter((r) => r.driverId === d.id).map((r) => years.get(r.seasonId)!))].sort();
      out.push({
        id: d.id,
        firstName: d.firstName,
        lastName: d.lastName,
        code: d.abbreviation ?? d.lastName.slice(0, 3).toUpperCase(),
        nationality: d.nationality,
        number: d.racingNumber,
        sourceName: row.sourceName,
        sourceKind: row.sourceKind,
        teamId: team?.id ?? null,
        teamName: team?.name ?? null,
        teamColor: team?.color ?? null,
        seasons,
        starts: stats.starts,
        wins: stats.wins,
        podiums: stats.podiums,
        poles: stats.poles,
        points: stats.points,
        avgFinish: stats.avgFinish,
      });
    }
  }
  return out;
}
export type DriverDirectoryRow = Awaited<ReturnType<typeof driverDirectory>>[number];

export async function teamDirectory() {
  const { listTeams, listSources, getDriversByIds } = await import("./data");
  const [rows, sources] = await Promise.all([listTeams(), listSources()]);
  const out = [];
  for (const src of sources) {
    const { results } = await loadFacts({ sourceId: src.id });
    const latestSeason = Math.max(-1, ...results.map((r) => r.seasonId));
    for (const row of rows.filter((r) => r.team.sourceId === src.id)) {
      const t = row.team;
      const stats = computeTeamStats(t.id, results);
      const lineupIds = [...new Set(results.filter((r) => r.teamId === t.id && r.seasonId === latestSeason).map((r) => r.driverId))];
      const lineup = (await getDriversByIds(lineupIds)).map((d) => d.lastName).sort();
      out.push({
        id: t.id,
        name: t.name,
        color: t.color,
        nationality: t.nationality,
        sourceName: row.sourceName,
        sourceKind: row.sourceKind,
        lineup,
        raceWeekends: stats.raceWeekends,
        wins: stats.wins,
        podiums: stats.podiums,
        points: stats.points,
        pointsPerRace: stats.pointsPerRace,
      });
    }
  }
  return out;
}
export type TeamDirectoryRow = Awaited<ReturnType<typeof teamDirectory>>[number];
