/**
 * F1 Manager 24 adapter: .sav (or an extracted main.db) -> canonical dataset.
 * See mapping.ts for how the mapping was verified. Platform-neutral: zlib inflation and the SQLite
 * engine are injected, so the same code runs on the server and in the browser.
 */
import type { Database } from "sql.js";
import type { CanonicalDatasetInput } from "../../canonical";
import { listTables, queryAll, type SqliteOpener, type TableInfo } from "../../sqlite";
import { SchemaMismatchError, slugify, type AdapterOptions } from "../types";
import { profileDatabase, type RawTableProfile } from "../../raw/profile";
import { CIRCUIT_LAYOUT, F1M24_COLUMNS, F1M24_TABLES, GRAND_PRIX_BY_TRACK, RACE_STATE_COMPLETE, WEEKEND_SPRINT, birthDate, gameDayToIso, resolveLocKey, resolvePersonName, splitCamel, trackName } from "./mapping";
import { isCashNeutral } from "../../../lib/analytics/extended";
import { nameTracks } from "../../../lib/tracks";
import { readBefore } from "./before";
import { extractExtras } from "./extras";
import { readSaveMetadata } from "./header";
import { findSqliteDatabases, type InflateFn } from "./unpack";

/**
 * Raised whenever the adapter reads something new. A file that was already imported counts as a duplicate
 * only for the same or a newer version, so users can upload it again and receive the new fields.
 */
export const F1M24_ADAPTER_VERSION = 4;

export type SavePlatform = { inflate: InflateFn; openSqlite: SqliteOpener };
/** Steps of the extraction as they start; `done` and `total` count databases and career states. */
export type ExtractStep = "unpacking" | "states" | "reading";
export type ExtractProgress = (step: ExtractStep, done?: number, total?: number) => void;
/** Hears of the tables of the newest state: all of them with their rows, then each one when it has been read. */
export type TableWatch = { found: (tables: [name: string, rows: number][]) => void; read: (table: string) => void };

type Cols<T extends Record<string, readonly string[]>> = { [K in keyof T]: string | null };

function resolveColumns<T extends Record<string, readonly string[]>>(info: TableInfo, wanted: T): Cols<T> {
  const out = {} as Cols<T>;
  for (const key of Object.keys(wanted) as (keyof T)[]) {
    out[key] = wanted[key].find((c) => info.columns.includes(c)) ?? null;
  }
  return out;
}

const q = (name: string) => `"${name.replaceAll('"', '""')}"`;
const num = (v: unknown): number | null => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
const truthy = (v: unknown) => v === 1 || v === "1" || v === true;
/** Seconds as the game stores them -> whole milliseconds; 0 and FLT_MAX mean "no time". */
const seconds = (v: unknown) => {
  const n = num(v);
  return n != null && n > 0 && n < 86_400 ? Math.round(n * 1000) : null;
};
const code = (v: unknown, max: number) => {
  const n = num(v);
  return n != null && Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};
const posInt = (v: unknown) => {
  const n = num(v);
  return n != null && Number.isInteger(n) && n > 0 ? n : null;
};

type Opened = { db: Database; tables: TableInfo[]; results: number; day: number; index: number };

export async function extractF1m24(
  bytes: Uint8Array,
  filename: string,
  options: AdapterOptions,
  platform: SavePlatform,
  onProgress?: ExtractProgress,
  watch?: TableWatch,
): Promise<CanonicalDatasetInput> {
  onProgress?.("unpacking");
  const candidates = await findSqliteDatabases(bytes, platform.inflate, undefined, (found) => onProgress?.("unpacking", found));
  const offset = candidates[0]?.streamOffset;
  const meta = offset ? readSaveMetadata(bytes.subarray(0, offset)) : null;
  onProgress?.("states", 0, candidates.length);
  const problems: string[] = [];
  const opened: Opened[] = [];
  try {
    for (const [i, c] of candidates.entries()) {
      const db = await platform.openSqlite(c.bytes);
      onProgress?.("states", i + 1, candidates.length);
      const entry: Opened = { db, tables: listTables(db), results: 0, day: 0, index: i };
      opened.push(entry);
      const missing = Object.values(F1M24_TABLES)
        .filter((t) => t.required && !entry.tables.some((x) => x.name === t.table))
        .map((t) => t.table);
      if (missing.length) {
        problems.push(`database #${i + 1} (${entry.tables.length} tables): missing ${missing.join(", ")}`);
        entry.day = -1;
        continue;
      }
      entry.results = entry.tables.find((t) => t.name === F1M24_TABLES.results.table)!.rowCount;
      if (entry.tables.some((t) => t.name === "Player_State" && t.columns.includes("Day"))) entry.day = num(queryAll(db, "SELECT Day AS day FROM Player_State LIMIT 1")[0]?.day) ?? 0;
    }
    // The current state is the latest in-game day; the number of results decides when there is no day.
    const usable = opened.filter((o) => o.day >= 0).sort((a, b) => b.day - a.day || b.results - a.results || a.index - b.index);
    if (!usable.length) throw new SchemaMismatchError("No embedded database matches the expected F1 Manager 24 tables.", problems);
    onProgress?.("reading", 0, usable.length);
    watch?.found(usable[0].tables.map((t) => [t.name, t.rowCount]));
    const mapped = usable.map((o, i) => {
      const read = { o, raw: profileDatabase(o.db, i === 0 ? watch?.read : undefined), ds: mapDatabase(o.db, o.tables, filename, options) };
      onProgress?.("reading", i + 1, usable.length);
      return read;
    });
    const main = mapped[0];
    const ds = main.ds;
    if (problems.length) ds.warnings!.push(`${problems.length} embedded database(s) could not be used: ${problems.join("; ")}.`);
    ds.source.careerGuid = meta?.careerId ?? null;
    ds.profile = compactProfile(main.raw);
    const metaFor = (o: Opened) => meta?.states.find((s) => s.day === o.day);
    ds.states = [];
    for (const { o, ds: d, raw } of mapped) {
      const state = stateOf(d, o === main.o, metaFor(o)?.checksum ?? null, raw);
      if (!state || ds.states.some((s) => s.asOfDate === state.asOfDate && s.completedRounds === state.completedRounds)) continue;
      // People and teams that only an older state knows still need a record of their own.
      for (const x of d.drivers) if (!ds.drivers.some((y) => y.ref === x.ref) && state.driverProfiles.some((p) => p.driverRef === x.ref)) ds.drivers.push(x);
      for (const x of d.teams) if (!ds.teams.some((y) => y.ref === x.ref)) ds.teams.push(x);
      ds.states.push(state);
    }
    if (meta?.states.length) {
      const matching = meta.states.filter((s) => opened.some((o) => o.day === s.day)).length;
      ds.report!.checks!.unshift({ label: "Dates in the file header", passed: matching === meta.states.length, detail: `${matching} of ${meta.states.length} states carry the date their database holds.` });
    }
    ds.report!.gameVersion = meta?.gameVersion ?? null;
    ds.report!.editedByTool = meta?.states.length ? (metaFor(main.o)?.editedByTool ?? null) : null;
    return ds;
  } finally {
    for (const o of opened) o.db.close();
  }
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
function compactProfile(raw: RawTableProfile[]): NonNullable<CanonicalDatasetInput["profile"]> {
  return raw
    .filter((t) => IDENTIFIER.test(t.name))
    .map((t) => [t.name, t.rows, t.hash, t.columns.filter((c) => IDENTIFIER.test(c.name)).map((c) => [c.name, c.type.slice(0, 64), c.pk, c.nonNull, c.distinct, c.min, c.max])]);
}

/** The dated facts of one state: what the game overwrites, so a later save no longer has it. */
function stateOf(d: CanonicalDatasetInput, primary: boolean, databaseMd5: string | null, raw: RawTableProfile[]): NonNullable<CanonicalDatasetInput["states"]>[number] | null {
  const x = d.extras;
  if (!x?.asOfDate) return null;
  const season = Number(x.asOfDate.slice(0, 4));
  const ledger = new Map<string, number>();
  let ledgerFrom: string | null = null;
  for (const t of x.transactions ?? []) {
    if (!ledgerFrom || t.date < ledgerFrom) ledgerFrom = t.date;
    if (!isCashNeutral(t)) ledger.set(t.teamRef, (ledger.get(t.teamRef) ?? 0) + t.amount);
  }
  return {
    asOfDate: x.asOfDate,
    season,
    completedRounds: d.seasons.find((s) => s.year === season)?.races.filter((r) => r.completed).length ?? 0,
    primary,
    databaseMd5,
    playerTeamRef: x.playerTeamRef ?? null,
    driverProfiles: x.driverProfiles ?? [],
    contracts: (x.contracts ?? []).filter((c) => c.driverRef),
    ledgerFrom,
    teamFinances: (x.teamFinances ?? []).map((f) => ({ ...f, ledger: ledgerFrom ? (ledger.get(f.teamRef) ?? 0) : null })),
    facilities: x.facilities ?? [],
    tableHashes: Object.fromEntries(raw.filter((t) => IDENTIFIER.test(t.name)).map((t) => [t.name, [t.rows, t.hash]])),
  };
}

function mapDatabase(db: Database, tables: TableInfo[], filename: string, options: AdapterOptions): CanonicalDatasetInput {
  const warnings: string[] = [];
  const checks: { label: string; passed: boolean; detail: string }[] = [];
  const info = (key: keyof typeof F1M24_TABLES) => tables.find((t) => t.name === F1M24_TABLES[key].table);
  const need = <T extends Record<string, readonly string[]>>(key: keyof typeof F1M24_TABLES, cols: T, needed: (keyof T)[]) => {
    const t = info(key);
    if (!t) return null;
    const c = resolveColumns(t, cols);
    const absent = needed.filter((k) => c[k] === null).map(String);
    if (absent.length) {
      throw new SchemaMismatchError(`Table ${t.name} lacks expected columns: ${absent.join(", ")}`, [`${t.name} columns: ${t.columns.join(", ")}`]);
    }
    return { table: t.name, c };
  };
  const opt = (alias: string, col: string | null, prefix = "") => (col ? `, ${prefix}${q(col)} AS ${alias}` : "");

  const res = need("results", F1M24_COLUMNS.results, ["race", "driver", "team", "position", "points"])!;
  const rc = need("races", F1M24_COLUMNS.races, ["id", "season"])!;
  const st = need("staff", F1M24_COLUMNS.staff, ["id", "first", "last"])!;
  const dd = need("driverData", F1M24_COLUMNS.driverData, ["id"])!;
  const tm = need("teams", F1M24_COLUMNS.teams, ["id"])!;
  const sp = need("sprint", F1M24_COLUMNS.sprint, ["race", "driver", "position"]);
  const ql = need("qualifying", F1M24_COLUMNS.qualifying, ["race", "driver", "position"]);
  const tr = need("tracks", F1M24_COLUMNS.tracks, ["id"]);
  const co = need("countries", F1M24_COLUMNS.countries, ["id", "name"]);
  const pl = need("player", F1M24_COLUMNS.player, []);
  const ds = need("driverStandings", F1M24_COLUMNS.driverStandings, ["season", "driver", "points"]);

  // --- Lookups ------------------------------------------------------------------------------
  const countries = new Map<string, string>();
  if (co) for (const r of queryAll(db, `SELECT ${q(co.c.id!)} AS id, ${q(co.c.name!)} AS name FROM ${q(co.table)}`)) countries.set(String(r.id), splitCamel(String(r.name ?? "")));
  const country = (id: unknown) => (id == null ? null : (countries.get(String(id)) ?? null));

  const teamRows = queryAll(db, `SELECT ${q(tm.c.id!)} AS id${opt("name", tm.c.name)}${opt("fallback", tm.c.fallbackName)}${opt("country", tm.c.country)}${opt("formula", tm.c.formula)} FROM ${q(tm.table)}`);
  const teamInfo = new Map(teamRows.map((r) => [String(r.id), r]));
  const isF1Team = (ref: string) => !tm.c.formula || num(teamInfo.get(ref)?.formula) === 1;

  const teamName = (ref: string) => {
    const t = teamInfo.get(ref);
    const loc = resolveLocKey(t?.name);
    return (loc.heuristic ? resolveLocKey(t?.fallback).text || loc.text : loc.text) || null;
  };

  const player = pl ? queryAll(db, `SELECT 1 AS x${opt("day", pl.c.firstGameDay)}${opt("team", pl.c.team)}${opt("seed", pl.c.seed)} FROM ${q(pl.table)} LIMIT 1`)[0] : undefined;

  // --- Races and career scope ---------------------------------------------------------------
  const raceRows = queryAll(
    db,
    `SELECT ${q(rc.c.id!)} AS id, ${q(rc.c.season!)} AS season${opt("track", rc.c.track)}${opt("day", rc.c.day)}${opt("state", rc.c.state)}${opt("weekend", rc.c.weekendType)}` +
      `${opt("weather", rc.c.weather)}${opt("pt", rc.c.practiceTemp)}${opt("qt", rc.c.qualifyingTemp)}${opt("rt", rc.c.raceTemp)}${opt("pr", rc.c.practiceRain)}${opt("qr", rc.c.qualifyingRain)}${opt("rr", rc.c.raceRain)} FROM ${q(rc.table)}`,
  );
  const raceSeason = new Map(raceRows.map((r) => [String(r.id), Number(r.season)]));
  const firstDay = num(player?.day);
  let careerStart: number | null = null;
  if (firstDay != null && rc.c.day) {
    const seasonsAfter = raceRows.filter((r) => (num(r.day) ?? -1) >= firstDay).map((r) => Number(r.season));
    careerStart = seasonsAfter.length ? Math.min(...seasonsAfter) : null;
  }
  if (careerStart == null) warnings.push("Career start could not be determined (Player.FirstGameDay): every season with results was imported, including the game's pre-career history.");
  const inCareer = (raceId: string) => raceSeason.has(raceId) && (careerStart == null || raceSeason.get(raceId)! >= careerStart);

  // --- Main race results ----------------------------------------------------------------------
  type R = NonNullable<CanonicalDatasetInput["seasons"][number]["races"][number]["results"]>[number];
  type Q = NonNullable<CanonicalDatasetInput["seasons"][number]["races"][number]["qualifying"]>[number];
  const mainRows = queryAll(
    db,
    `SELECT ${q(res.c.race!)} AS race, ${q(res.c.driver!)} AS driver, ${q(res.c.team!)} AS team, ${q(res.c.position!)} AS pos, ${q(res.c.points!)} AS points` +
      `${opt("dnf", res.c.dnf)}${opt("grid", res.c.grid)}${opt("laps", res.c.laps)}${opt("fl", res.c.fastestLap)}${opt("time", res.c.time)}` +
      `${opt("ow", res.c.overtakesWon)}${opt("ol", res.c.overtakesLost)}${opt("dw", res.c.defencesWon)}${opt("dl", res.c.defencesLost)}${opt("sc", res.c.safetyCars)}${opt("vsc", res.c.virtualSafetyCars)}${opt("perf", res.c.performance)} FROM ${q(res.table)}`,
  );
  if (!res.c.dnf) warnings.push("Races_Results has no DNF column: every result is treated as classified.");
  const orphan = new Set(mainRows.map((r) => String(r.race)).filter((id) => !raceSeason.has(id)));
  if (orphan.size) warnings.push(`${orphan.size} race id(s) in results have no Races row and were skipped.`);

  const resultsByRace = new Map<string, R[]>();
  const usedDrivers = new Set<string>();
  const usedTeams = new Set<string>();
  const fastest = new Map<string, { lap: number; row: R }>();
  const safety = new Map<string, { sc: number | null; vsc: number | null }>();
  let nonF1 = 0;
  const push = (race: string, row: R) => {
    usedDrivers.add(row.driverRef);
    usedTeams.add(row.teamRef);
    (resultsByRace.get(race) ?? resultsByRace.set(race, []).get(race)!).push(row);
  };
  for (const r of mainRows) {
    const race = String(r.race);
    if (!inCareer(race)) continue;
    const teamRef = String(r.team);
    if (!isF1Team(teamRef)) {
      nonF1++;
      continue;
    }
    const dnf = truthy(r.dnf);
    const pos = posInt(r.pos);
    const row: R = {
      session: "race",
      driverRef: String(r.driver),
      teamRef,
      gridPosition: posInt(r.grid),
      finishPosition: dnf || !pos ? null : pos,
      status: dnf || !pos ? "dnf" : "finished",
      points: num(r.points) ?? 0,
      lapsCompleted: num(r.laps),
      fastestLap: false,
      totalTimeMs: seconds(r.time),
      bestLapMs: seconds(r.fl),
      overtakesWon: num(r.ow),
      overtakesLost: num(r.ol),
      defencesWon: num(r.dw),
      defencesLost: num(r.dl),
      performance: code(r.perf, 3),
    };
    // One value per race, repeated on every row.
    if (!safety.has(race)) safety.set(race, { sc: num(r.sc), vsc: num(r.vsc) });
    push(race, row);
    const lap = num(r.fl);
    if (lap != null && lap > 0 && (!fastest.has(race) || lap < fastest.get(race)!.lap)) fastest.set(race, { lap, row });
  }
  for (const { row } of fastest.values()) row.fastestLap = true;
  addTargets(db, tables, resultsByRace);
  if (nonF1) warnings.push(`${nonF1} race result(s) of non-F1 teams were skipped.`);

  // --- Sprints ---------------------------------------------------------------------------------
  if (sp) {
    const sprintRows = queryAll(
      db,
      `SELECT ${q(sp.c.race!)} AS race, ${q(sp.c.driver!)} AS driver${opt("team", sp.c.team)}, ${q(sp.c.position!)} AS pos` +
        `${opt("points", sp.c.points)}${opt("dnf", sp.c.dnf)}${opt("laps", sp.c.laps)}${opt("time", sp.c.time)}${opt("lap", sp.c.lap)}${opt("perf", sp.c.performance)} FROM ${q(sp.table)}${sp.c.formula ? ` WHERE ${q(sp.c.formula)} = 1` : ""}`,
    );
    if (!sp.c.formula) warnings.push("Races_SprintResults has no RaceFormula column: all rows were treated as F1.");
    let skipped = 0;
    for (const r of sprintRows) {
      const race = String(r.race);
      if (!inCareer(race)) continue;
      const driverRef = String(r.driver);
      const teamRef = r.team != null ? String(r.team) : resultsByRace.get(race)?.find((x) => x.driverRef === driverRef)?.teamRef;
      if (!teamRef || !resultsByRace.has(race)) {
        skipped++;
        continue;
      }
      const dnf = truthy(r.dnf);
      const pos = posInt(r.pos);
      push(race, {
        session: "sprint",
        driverRef,
        teamRef,
        gridPosition: null,
        finishPosition: dnf || !pos ? null : pos,
        status: dnf || !pos ? "dnf" : "finished",
        points: num(r.points) ?? 0,
        lapsCompleted: num(r.laps),
        fastestLap: false,
        totalTimeMs: seconds(r.time),
        bestLapMs: seconds(r.lap),
        performance: code(r.perf, 3),
      });
    }
    if (skipped) warnings.push(`${skipped} sprint row(s) skipped: no team or no main-race result for that weekend.`);
  }

  // --- Qualifying: each driver's row from the latest stage reached (Q3 > Q2 > Q1) --------------
  const qualiByRace = new Map<string, Map<string, { stage: number; row: Q }>>();
  type S = NonNullable<CanonicalDatasetInput["seasons"][number]["races"][number]["stages"]>[number];
  const stagesByRace = new Map<string, S[]>();
  if (ql) {
    const where = ql.c.formula ? ` WHERE ${q(ql.c.formula)} = 1` : "";
    const qualiRows = queryAll(
      db,
      `SELECT ${q(ql.c.race!)} AS race, ${q(ql.c.driver!)} AS driver${opt("team", ql.c.team)}, ${q(ql.c.position!)} AS pos${opt("stage", ql.c.stage)}${opt("lap", ql.c.lap)}${opt("laps", ql.c.laps)}${opt("shootout", ql.c.sprintShootout)} FROM ${q(ql.table)}${where}`,
    );
    for (const r of qualiRows) {
      const race = String(r.race);
      if (!inCareer(race) || !resultsByRace.has(race)) continue;
      const driverRef = String(r.driver);
      const teamRef = r.team != null ? String(r.team) : resultsByRace.get(race)!.find((x) => x.driverRef === driverRef)?.teamRef;
      const pos = posInt(r.pos);
      if (!teamRef || !pos || !isF1Team(teamRef)) continue;
      const stage = num(r.stage) ?? 0;
      const shootout = truthy(r.shootout);
      if (stage >= 1 && stage <= 3) {
        const list = stagesByRace.get(race) ?? stagesByRace.set(race, []).get(race)!;
        list.push({ shootout, stage, driverRef, teamRef, position: pos, lapMs: seconds(r.lap), laps: num(r.laps) });
      }
      usedDrivers.add(driverRef);
      usedTeams.add(teamRef);
      if (shootout) continue; // decides the sprint grid, not the race grid
      const m = qualiByRace.get(race) ?? qualiByRace.set(race, new Map()).get(race)!;
      const prev = m.get(driverRef);
      if (!prev || stage > prev.stage) {
        m.set(driverRef, { stage, row: { driverRef, teamRef, position: pos, bestLapMs: seconds(r.lap) } });
      }
    }
  }

  // --- Tracks, seasons, races ----------------------------------------------------------------
  type Track = { name: string; country: string | null } & Pick<NonNullable<CanonicalDatasetInput["circuits"]>[number], "raceLaps" | "lengthKm" | "layout" | "lapRecordMs" | "lapRecordYear" | "firstRaceYear">;
  const tracks = new Map<string, Track>();
  if (tr) {
    for (const t of queryAll(db, `SELECT ${q(tr.c.id!)} AS id${opt("name", tr.c.name)}${opt("country", tr.c.country)}${opt("laps", tr.c.laps)}${opt("length", tr.c.length)}${opt("layout", tr.c.layout)}${opt("record", tr.c.record)}${opt("year", tr.c.recordYear)}${opt("since", tr.c.firstRace)} FROM ${q(tr.table)}`)) {
      const length = num(t.length);
      const year = posInt(t.year);
      const since = posInt(t.since);
      tracks.set(String(t.id), {
        name: resolveLocKey(t.name).text,
        country: country(t.country),
        raceLaps: posInt(t.laps),
        lengthKm: length != null && length > 0 && length < 100 ? length : null,
        layout: CIRCUIT_LAYOUT[num(t.layout) as keyof typeof CIRCUIT_LAYOUT] ?? null,
        lapRecordMs: seconds(t.record),
        lapRecordYear: year != null && year >= 1950 && year <= 2100 ? year : null,
        firstRaceYear: since != null && since >= 1900 && since <= 2100 ? since : null,
      });
    }
  } else {
    warnings.push("No Races_Tracks table: circuits are labelled by track id.");
  }

  const seasonYears = [...new Set([...resultsByRace.keys()].map((id) => raceSeason.get(id)!))].sort((a, b) => a - b);
  // A save from before the first race still describes its season.
  const stateDay = tables.some((t) => t.name === "Player_State" && t.columns.includes("Day")) ? gameDayToIso(queryAll(db, "SELECT Day AS day FROM Player_State LIMIT 1")[0]?.day) : null;
  const currentSeason = stateDay ? Number(stateDay.slice(0, 4)) : null;
  if (currentSeason != null && !seasonYears.includes(currentSeason) && currentSeason >= (careerStart ?? currentSeason) && raceRows.some((r) => Number(r.season) === currentSeason)) seasonYears.push(currentSeason);
  const confidence = new Map(
    tables.some((t) => t.name === "Board_Confidence" && ["Season", "Confidence"].every((c) => t.columns.includes(c)))
      ? queryAll(db, "SELECT Season AS season, Confidence AS value FROM Board_Confidence").flatMap((r): [number, number][] => ((v) => (v != null && Number.isInteger(v) && v >= 0 && v <= 100 ? [[Number(r.season), v]] : []))(num(r.value)))
      : [],
  );
  const circuits = new Map<string, NonNullable<CanonicalDatasetInput["circuits"]>[number]>();
  /** Circuits that are not among the 26 of the game, and which one their name was taken for. */
  const brought = new Map<string, string | null>();
  let completeWithoutResults = 0;
  const seasons: CanonicalDatasetInput["seasons"] = seasonYears.map((year) => {
    const rows = raceRows
      .filter((r) => Number(r.season) === year)
      .sort((a, b) => (num(a.day) ?? 0) - (num(b.day) ?? 0) || Number(a.id) - Number(b.id));
    // Mods bring circuits of their own, so the name decides, never the id of the track.
    const held = [...new Set(rows.flatMap((r) => (r.track != null && tracks.get(String(r.track))?.name ? [String(r.track)] : [])))];
    const named = new Map(nameTracks(held.map((ref) => trackName(tracks.get(ref)!.name))).map((t, i) => [held[i], t]));
    const races = rows.map((r, i) => {
      const id = String(r.id);
      const trackRef = r.track != null ? String(r.track) : null;
      const track = trackRef ? tracks.get(trackRef) : undefined;
      const known = trackRef ? named.get(trackRef) : undefined;
      const custom = track?.name && !GRAND_PRIX_BY_TRACK[track.name];
      // A mod often leaves the country of the circuit it replaced.
      const land = (custom && known?.country) || track?.country || null;
      if (custom) brought.set(trackName(track.name), known!.known ? known!.circuit : null);
      if (trackRef) circuits.set(trackRef, { ...track, ref: trackRef, name: known?.circuit ?? `Track ${trackRef}`, country: land });
      const results = resultsByRace.get(id) ?? [];
      // Weather of races still to come is already in the save; it stays out because it would be a spoiler.
      const weather = results.length > 0 && (num(r.weather) ?? 0) > 0;
      const temp = (v: unknown) => (weather && num(v) != null ? Math.round(num(v)! * 10) / 10 : null);
      const rain = (v: unknown) => (weather && v != null ? truthy(v) : null);
      const sc = safety.get(id);
      if (!results.length && num(r.state) === RACE_STATE_COMPLETE) completeWithoutResults++;
      return {
        ref: id,
        round: i + 1,
        name: known?.event ?? `Round ${i + 1}`,
        country: land,
        circuitRef: trackRef,
        raceDate: gameDayToIso(r.day),
        hasSprint: num(r.weekend) === WEEKEND_SPRINT || results.some((x) => x.session === "sprint"),
        completed: results.length > 0,
        results,
        qualifying: [...(qualiByRace.get(id)?.values() ?? [])].map((v) => v.row),
        stages: stagesByRace.get(id) ?? [],
        conditions: results.length
          ? { practiceTempC: temp(r.pt), qualifyingTempC: temp(r.qt), raceTempC: temp(r.rt), practiceRain: rain(r.pr), qualifyingRain: rain(r.qr), raceRain: rain(r.rr), safetyCars: sc?.sc ?? null, virtualSafetyCars: sc?.vsc ?? null }
          : null,
      };
    });
    const status = races.length > 0 && races.every((r) => r.completed) ? ("completed" as const) : ("in_progress" as const);
    return { year, status, races, rules: year === currentSeason ? readRules(db, tables, seasonResults(races, resultsByRace)) : null, boardConfidence: confidence.get(year) ?? null };
  });
  for (const [name, circuit] of brought) warnings.push(circuit ? `"${name}" is not a circuit of the game. It was taken for ${circuit} by its name.` : `"${name}" is not a circuit of the game, and nobody knows its outline. It is shown under its name.`);
  if (completeWithoutResults) warnings.push(`${completeWithoutResults} race(s) are marked complete in the game but have no F1 results.`);

  // --- Extended data (ratings, contracts, practice, pit stops, finances, facilities, parts) --------
  const playerTeamRef = player?.team != null ? String(player.team) : null;
  // F1 teams that employ a driver belong to the dataset even before their first race.
  if (tm.c.formula && tables.some((t) => t.name === "Staff_Contracts" && ["TeamID", "ContractType"].every((c) => t.columns.includes(c)))) {
    for (const r of queryAll(db, `SELECT DISTINCT TeamID AS team FROM Staff_Contracts WHERE ContractType = 0`)) if (teamInfo.has(String(r.team)) && isF1Team(String(r.team))) usedTeams.add(String(r.team));
  }
  const currentRaces = new Map(currentSeason == null ? [] : raceRows.filter((r) => Number(r.season) === currentSeason && r.track != null && resultsByRace.has(String(r.id))).map((r) => [String(r.track), String(r.id)]));
  const { extras, byRace, missing } = extractExtras({
    db,
    tables,
    teamRefs: usedTeams,
    driverRefs: usedDrivers,
    raceRefs: new Set(resultsByRace.keys()),
    country,
    playerTeamRef,
    raceByTrack: currentRaces,
  });
  for (const season of seasons) {
    for (const race of season.races) {
      const x = byRace.get(race.ref);
      if (x) Object.assign(race, x);
    }
  }

  // --- Drivers ------------------------------------------------------------------------------------
  let heuristicNames = 0;
  const staffRows = queryAll(
    db,
    `SELECT s.${q(st.c.id!)} AS id, s.${q(st.c.first!)} AS first, s.${q(st.c.last!)} AS last${opt("country", st.c.country, "s.")}${opt("dob", st.c.dob, "s.")}${opt("dobIso", st.c.dobIso, "s.")}` +
      `${opt("number", dd.c.number, "d.")}${opt("abbr", dd.c.abbreviation, "d.")}` +
      ` FROM ${q(st.table)} s LEFT JOIN ${q(dd.table)} d ON d.${q(dd.c.id!)} = s.${q(st.c.id!)}`,
  );
  const staff = new Map(staffRows.map((r) => [String(r.id), r]));
  const drivers: CanonicalDatasetInput["drivers"] = [...usedDrivers].map((ref) => {
    const s = staff.get(ref);
    if (!s) {
      warnings.push(`Driver ${ref} appears in results but not in ${st.table}.`);
      return { ref, firstName: "", lastName: `Driver ${ref}` };
    }
    const first = resolvePersonName(s.first);
    const last = resolvePersonName(s.last);
    if (first.heuristic || last.heuristic) heuristicNames++;
    const number = num(s.number);
    const abbr = resolveLocKey(s.abbr).text.toUpperCase();
    return {
      ref,
      firstName: first.text,
      lastName: last.text || `Driver ${ref}`,
      abbreviation: /^[A-Z]{2,4}$/.test(abbr) ? abbr : null,
      nationality: country(s.country),
      dateOfBirth: birthDate(s.dob, s.dobIso),
      racingNumber: number != null && Number.isInteger(number) && number > 0 && number <= 999 ? number : null,
    };
  });
  if (heuristicNames) warnings.push(`${heuristicNames} driver names are stored as text keys; the name was taken from the end of the key.`);

  // --- Before the career -------------------------------------------------------------------------
  // It ends where the first stored result begins: a career can start with a season the save holds no race of.
  const history = readBefore({
    db,
    tables,
    first: Math.min(...[...resultsByRace.keys()].map((id) => raceSeason.get(id)!), ...(resultsByRace.size ? [] : [careerStart ?? 0])),
    person: (ref) => {
      const s = staff.get(ref);
      return s ? `${resolvePersonName(s.first).text} ${resolvePersonName(s.last).text}`.trim() || null : null;
    },
    team: (ref) => teamName(ref),
    isF1Team,
    driverRefs: usedDrivers,
    teamRefs: usedTeams,
    circuitRefs: new Set(circuits.keys()),
    track: (ref) => tracks.get(ref)?.name ?? null,
  });
  extras.before = history.before;
  warnings.push(...history.notes);

  // --- Teams --------------------------------------------------------------------------------------
  const colours = new Map<string, string>();
  if (tables.some((t) => t.name === "Teams_Colours" && ["ColourID", "TeamID", "Colour"].every((c) => t.columns.includes(c)))) {
    for (const r of queryAll(db, `SELECT TeamID AS team, Colour AS argb FROM Teams_Colours ORDER BY ColourID`)) {
      const argb = num(r.argb);
      if (argb != null && !colours.has(String(r.team))) colours.set(String(r.team), `#${(argb & 0xffffff).toString(16).padStart(6, "0").toUpperCase()}`);
    }
  }
  const teams: CanonicalDatasetInput["teams"] = [...usedTeams].map((ref) => {
    return { ref, name: teamName(ref) || `Team ${ref}`, nationality: country(teamInfo.get(ref)?.country), color: colours.get(ref) ?? null };
  });

  // --- Cross-checks against the game's own championship tables -----------------------------------
  const crossCheck = (kind: "driver" | "constructor", game: { season: number; ref: string; points: number }[]) => {
    for (const { year, races } of seasons) {
      if (!races.some((r) => r.completed)) continue;
      const derived = new Map<string, number>();
      for (const r of races.flatMap((x) => x.results)) {
        const ref = kind === "driver" ? r.driverRef : r.teamRef;
        derived.set(ref, (derived.get(ref) ?? 0) + r.points);
      }
      const rows = game.filter((g) => g.season === year);
      if (!rows.length) continue;
      const off = rows.filter((g) => Math.abs((derived.get(g.ref) ?? 0) - g.points) > 1e-6);
      checks.push({
        label: `${year} ${kind} points`,
        passed: off.length === 0,
        detail: off.length === 0
          ? `Points added up from the results equal the game's own table for all ${rows.length} ${kind}s.`
          : `${off.length} of ${rows.length} ${kind}s differ from the game's own table (id ${off[0].ref}: game ${off[0].points}, results ${derived.get(off[0].ref) ?? 0}).`,
      });
    }
  };
  if (ds) {
    const rows = queryAll(db, `SELECT ${q(ds.c.season!)} AS season, ${q(ds.c.driver!)} AS ref, ${q(ds.c.points!)} AS points FROM ${q(ds.table)}${ds.c.formula ? ` WHERE ${q(ds.c.formula)} = 1` : ""}`);
    crossCheck("driver", rows.map((r) => ({ season: Number(r.season), ref: String(r.ref), points: num(r.points) ?? 0 })));
  }
  if (tables.some((t) => t.name === "Races_TeamStandings" && ["SeasonID", "TeamID", "Points", "RaceFormula"].every((c) => t.columns.includes(c)))) {
    const rows = queryAll(db, "SELECT SeasonID AS season, TeamID AS ref, Points AS points FROM Races_TeamStandings WHERE RaceFormula = 1");
    crossCheck("constructor", rows.map((r) => ({ season: Number(r.season), ref: String(r.ref), points: num(r.points) ?? 0 })));
  }

  const playerTeam = player?.team != null ? teams.find((t) => t.ref === String(player.team))?.name : undefined;
  const career = options.careerName?.trim() || playerTeam || filename.replace(/\.[a-z0-9]+$/i, "");
  return {
    source: { slug: `f1m24-${slugify(career)}`, name: `F1 Manager 24 · ${career}`.slice(0, 120), game: "f1m24", kind: "game_save", named: !!options.careerName?.trim(), careerFingerprint: posInt(player?.seed) && firstDay != null ? `${posInt(player?.seed)}:${firstDay}` : null },
    drivers,
    teams,
    circuits: [...circuits.values()],
    seasons,
    extras,
    warnings,
    report: { missing, checks },
  };
}

type RaceRow = CanonicalDatasetInput["seasons"][number]["races"][number];
const seasonResults = (races: { ref: string }[], byRace: Map<string, RaceRow["results"]>) => races.flatMap((r) => byRace.get(r.ref) ?? []);

/** Usual sprint scale. Used, and labelled as assumed, until a sprint result shows the real one. */
const SPRINT_SCALE = [8, 7, 6, 5, 4, 3, 2, 1];

/**
 * Sponsor target of each driver and race. The game offers three difficulties and stores which one was chosen and
 * whether it was met. A driver with no choice or two (seen after a change of team) has no usable target.
 */
function addTargets(db: Database, tables: TableInfo[], byRace: Map<string, RaceRow["results"]>) {
  const t = tables.find((x) => x.name === "Sponsorship_RaceBonuses");
  if (!t || !["DriverID", "RaceID", "Difficulty", "Position", "Selected", "Achieved"].every((c) => t.columns.includes(c))) return;
  const LEVELS = ["hard", "medium", "easy"] as const;
  const chosen = new Map<string, Record<string, unknown>[]>();
  for (const r of queryAll(db, "SELECT DriverID AS driver, RaceID AS race, Difficulty AS level, Position AS pos, Achieved AS met FROM Sponsorship_RaceBonuses WHERE Selected = 1")) {
    const k = `${r.race}|${r.driver}`;
    (chosen.get(k) ?? chosen.set(k, []).get(k)!).push(r);
  }
  for (const [race, results] of byRace) {
    for (const row of results) {
      const rows = chosen.get(`${race}|${row.driverRef}`);
      const [position, level] = [Number(rows?.[0].pos), LEVELS[Number(rows?.[0].level)]];
      if (rows?.length === 1 && level && Number.isInteger(position) && position >= 1 && position <= 100) row.target = { position, level, met: Number(rows[0].met) === 1 };
    }
  }
}

/** Sporting rules in force at the save date. The game does not keep the rules of past seasons. */
function readRules(db: Database, tables: TableInfo[], results: RaceRow["results"]): CanonicalDatasetInput["seasons"][number]["rules"] {
  const has = (name: string, cols: string[]) => tables.some((t) => t.name === name && cols.every((c) => t.columns.includes(c)));
  if (!has("Regulations_Enum_Changes", ["Name", "CurrentValue"]) || !has("Regulations_NonTechnical_PointSchemes", ["PointScheme", "RacePos", "Points"])) return null;
  const value = new Map(queryAll(db, "SELECT Name AS name, CurrentValue AS v FROM Regulations_Enum_Changes").map((r) => [String(r.name), num(r.v)]));
  const racePoints = queryAll(db, "SELECT Points AS p FROM Regulations_NonTechnical_PointSchemes WHERE PointScheme = ? ORDER BY RacePos", [value.get("PointScheme") ?? -1]).map((r) => num(r.p) ?? 0);
  if (!racePoints.length) return null;
  const sprint: number[] = [];
  for (const r of results) if (r.session === "sprint" && r.finishPosition && r.points) sprint[r.finishPosition - 1] = r.points;
  const seen = sprint.length > 0 && Object.keys(sprint).length === sprint.length;
  return {
    racePoints,
    sprintPoints: seen ? sprint : SPRINT_SCALE,
    sprintAssumed: !seen,
    fastestLapPoint: value.get("FastestLapBonusPoint") === 1,
    polePoint: value.get("PolePositionBonusPoint") === 1,
    doubleLastRace: value.get("DoubleLastRacePoints") === 1,
    spendingCap: value.get("SpendingCap") ?? null,
    engineLimit: value.get("EngineLimit") ?? null,
    ersLimit: value.get("ErsLimit") ?? null,
    gearboxLimit: value.get("GearboxLimit") ?? null,
  };
}
