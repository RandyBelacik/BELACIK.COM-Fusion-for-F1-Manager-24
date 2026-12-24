/**
 * What the save holds from before the career: final tables, races and totals. Read apart from everything else, so no
 * figure of the career can take it in. Scoped to the visitor's workspace like every other read.
 */
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { and, asc, eq, inArray, lt } from "drizzle-orm";
import { circuits, driverCareerRecords, drivers as driverTable, pastRaces, pastResults, pastStandings, pastTeamTotals, races, seasons, teams } from "@/db/schema";
import { earlierSeasons, NONE, type Earlier, type RecordRow, type TableRow } from "@/lib/analytics/earlier";
import { realHistory, withReal } from "@/lib/analytics/real";
import { driverName } from "@/lib/format";
import { HISTORY_COOKIE, loadReference, usesReal } from "@/lib/reference/load";
import { scoped } from "./data";

/** First season of the career with a finished race. A later save can list a season of the career as history: the career wins. */
const began = cache(async (sourceId: number): Promise<number> => {
  const { db, sourceIds } = await scoped();
  const [first] = await db.select({ year: seasons.year }).from(seasons).innerJoin(races, eq(races.seasonId, seasons.id))
    .where(and(eq(seasons.sourceId, sourceId), inArray(seasons.sourceId, sourceIds), eq(races.completed, true))).orderBy(asc(seasons.year)).limit(1);
  return first?.year ?? 9999;
});

const team = { teamId: teams.id, teamName: teams.name, teamColor: teams.color };

export const listPastStandings = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db.select({ season: pastStandings.season, championship: pastStandings.championship, name: pastStandings.name, driverId: pastStandings.driverId, position: pastStandings.position, points: pastStandings.points, engine: pastStandings.engine, ...team })
    .from(pastStandings).leftJoin(teams, eq(teams.id, pastStandings.teamId))
    .where(and(eq(pastStandings.sourceId, sourceId), inArray(pastStandings.sourceId, sourceIds), lt(pastStandings.season, await began(sourceId))))
    .orderBy(asc(pastStandings.season), asc(pastStandings.championship), asc(pastStandings.position));
});
/** The final tables with the engines of the real seasons: a mod can store others for a season that was not played. */
export const listFinals = cache(async (sourceId: number) => {
  const [rows, { teams: past }] = await Promise.all([listPastStandings(sourceId), listEarlier(sourceId)]);
  return rows.map((r) => ({ ...r, engine: (r.teamId != null && r.championship === "constructor" ? past.get(r.teamId)?.seasons.find((s) => s.season === r.season && s.real)?.engine : null) ?? r.engine }));
});
export type PastStanding = Awaited<ReturnType<typeof listPastStandings>>[number];

export const listPastResults = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db.select({ id: pastResults.id, raceId: pastRaces.id, season: pastRaces.season, race: pastRaces.name, date: pastRaces.raceDate, circuit: circuits.name, name: pastResults.name, driverId: pastResults.driverId, position: pastResults.position, grid: pastResults.grid, points: pastResults.points, retired: pastResults.retired, ...team })
    .from(pastResults).innerJoin(pastRaces, eq(pastRaces.id, pastResults.raceId)).leftJoin(teams, eq(teams.id, pastResults.teamId)).leftJoin(circuits, eq(circuits.id, pastRaces.circuitId))
    .where(and(eq(pastRaces.sourceId, sourceId), inArray(pastRaces.sourceId, sourceIds), lt(pastRaces.season, await began(sourceId))))
    .orderBy(asc(pastRaces.raceDate), asc(pastRaces.id), asc(pastResults.position));
});
export type PastResult = Awaited<ReturnType<typeof listPastResults>>[number];

export const listPastTotals = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  return db.select({ t: pastTeamTotals, name: teams.name, color: teams.color }).from(pastTeamTotals).innerJoin(teams, eq(teams.id, pastTeamTotals.teamId))
    .where(and(eq(pastTeamTotals.sourceId, sourceId), inArray(pastTeamTotals.sourceId, sourceIds))).orderBy(asc(teams.id));
});
export type PastTotals = Awaited<ReturnType<typeof listPastTotals>>[number];

/**
 * Earlier seasons of every driver and constructor, for figures that take them in on request, and the season records the
 * game keeps of the career itself (its poles outlive the qualifying results).
 */
export const listEarlier = cache(async (sourceId: number) => {
  const { db, sourceIds } = await scoped();
  const [first, records, tables, raced, totals] = await Promise.all([
    began(sourceId),
    db.select().from(driverCareerRecords).where(and(eq(driverCareerRecords.sourceId, sourceId), inArray(driverCareerRecords.sourceId, sourceIds), eq(driverCareerRecords.series, 1))),
    listPastStandings(sourceId), listPastResults(sourceId), listPastTotals(sourceId),
  ]);
  const seasonsOf = records.filter((r) => r.scope === "season" && r.season != null);
  const rows = (r: (typeof records)[number]): RecordRow => ({ season: r.season!, starts: r.starts, wins: r.wins, podiums: r.podiums, poles: r.poles, fastestLaps: r.fastestLaps, points: r.points, titles: r.championships });
  // Only some races of a season may be stored, so what is counted from them is a lower limit.
  const counted = (list: typeof raced): RecordRow[] => [...Map.groupBy(list, (r) => r.season)].map(([season, l]) => ({ season, wins: l.filter((r) => r.position === 1).length, podiums: l.filter((r) => r.position <= 3 && !r.retired).length, partial: ["wins", "podiums"] }));
  const table = (t: PastStanding): TableRow => ({ season: t.season, place: t.position, points: t.points });
  const drivers = new Map<number, Earlier>();
  for (const id of new Set([...records.map((r) => r.driverId), ...tables.flatMap((t) => (t.championship === "driver" && t.driverId ? [t.driverId] : []))])) {
    const own = seasonsOf.filter((r) => r.driverId === id).map(rows);
    const all = records.find((r) => r.driverId === id && r.scope === "before_game");
    const kept = new Set(own.map((r) => r.season));
    drivers.set(id, {
      seasons: earlierSeasons([...own, ...counted(raced.filter((r) => r.driverId === id && !kept.has(r.season)))], tables.filter((t) => t.championship === "driver" && t.driverId === id).map(table), first),
      total: all ? { ...NONE, starts: all.starts, wins: all.wins, podiums: all.podiums, poles: all.poles, fastestLaps: all.fastestLaps, points: all.points, titles: all.championships, first: all.firstRaceYear, firstWin: all.firstWinYear } : null,
    });
  }
  const teamsOut = new Map<number, Earlier>();
  for (const id of new Set([...tables.flatMap((t) => (t.championship === "constructor" && t.teamId ? [t.teamId] : [])), ...totals.map((t) => t.t.teamId)])) {
    const t = totals.find((x) => x.t.teamId === id)?.t;
    teamsOut.set(id, {
      seasons: earlierSeasons(counted(raced.filter((r) => r.teamId === id)), tables.filter((x) => x.championship === "constructor" && x.teamId === id).map(table), first),
      total: t && t.wins != null ? { ...NONE, starts: t.starts, wins: t.wins, podiums: t.podiums, poles: t.poles, fastestLaps: t.fastestLaps, points: t.points, titles: t.constructorTitles, first: t.firstRaceYear, firstWin: t.firstWinYear } : null,
    });
  }
  // The real results take the place of what the save says about the same seasons, unless the visitor wants the save alone.
  const real = usesReal((await cookies()).get(HISTORY_COOKIE)?.value) && first < 9999 ? realHistory<string>(
    await loadReference(),
    [...(await db.select().from(driverTable).where(and(eq(driverTable.sourceId, sourceId), inArray(driverTable.sourceId, sourceIds)))).map((d) => ({ key: `d${d.id}`, name: driverName(d), last: d.lastName, born: d.dateOfBirth })),
      ...[...new Set(tables.filter((t) => t.championship === "driver" && t.driverId == null).map((t) => t.name))].map((name) => ({ key: name, name, last: name, born: null }))],
    tables.filter((t) => t.championship === "driver").map((t) => ({ season: t.season, key: t.driverId == null ? t.name : `d${t.driverId}`, place: t.position, points: t.points })),
    tables.filter((t) => t.championship === "constructor").map((t) => ({ season: t.season, key: t.teamId == null ? null : `t${t.teamId}`, place: t.position, points: t.points })),
    first,
  ) : null;
  if (real) {
    const since = Math.min(...[...drivers.values(), ...teamsOut.values()].flatMap((e) => e.seasons.map((s) => s.season)));
    const ok = new Set(real.years);
    for (const [k, life] of real.drivers) if (/^d\d+$/.test(k)) drivers.set(Number(k.slice(1)), withReal(drivers.get(Number(k.slice(1))), life, ok, since, first)!);
    for (const [k, life] of real.teams) teamsOut.set(Number(k.slice(1)), withReal(teamsOut.get(Number(k.slice(1))), life, ok, since, first)!);
  }
  const years = [...new Set([...drivers.values(), ...teamsOut.values()].flatMap((e) => e.seasons.flatMap((s) => (s.old ? [] : [s.season]))))].sort((a, b) => a - b);
  return { drivers, teams: teamsOut, /** First season stored one by one. */ since: years[0] ?? null, totals: [...drivers.values(), ...teamsOut.values()].some((e) => e.total || e.seasons.some((s) => s.old)), /** The save keeps what people had done before the career. */ kept: records.length > 0 || real != null, real: !!real?.years.length, played: seasonsOf.filter((r) => r.season! >= first) };
});
