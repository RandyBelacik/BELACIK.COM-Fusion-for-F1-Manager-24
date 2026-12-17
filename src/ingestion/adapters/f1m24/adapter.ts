/**
 * F1 Manager 24 adapter: .sav (or an extracted main.db) -> canonical dataset.
 * See mapping.ts for how the mapping was verified. Platform-neutral: zlib inflation and the SQLite
 * engine are injected, so the same code runs on the server and in the browser.
 */
import type { Database } from "sql.js";
import type { CanonicalDatasetInput } from "../../canonical";
import { listTables, queryAll, type SqliteOpener, type TableInfo } from "../../sqlite";
import { SchemaMismatchError, slugify, type AdapterOptions } from "../types";
import { F1M24_COLUMNS, F1M24_TABLES, GRAND_PRIX_BY_TRACK, RACE_STATE_COMPLETE, gameDayToIso, resolveLocKey, splitCamel } from "./mapping";
import { extractExtras } from "./extras";
import { findSqliteDatabases, type InflateFn } from "./unpack";

export type SavePlatform = { inflate: InflateFn; openSqlite: SqliteOpener };
export type ExtractProgress = (step: "unpacking" | "reading", fraction?: number) => void;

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
const posInt = (v: unknown) => {
  const n = num(v);
  return n != null && Number.isInteger(n) && n > 0 ? n : null;
};

export async function extractF1m24(
  bytes: Uint8Array,
  filename: string,
  options: AdapterOptions,
  platform: SavePlatform,
  onProgress?: ExtractProgress,
): Promise<CanonicalDatasetInput> {
  onProgress?.("unpacking", 0);
  const candidates = await findSqliteDatabases(bytes, platform.inflate, undefined, (f) => onProgress?.("unpacking", f));
  onProgress?.("reading");
  const problems: string[] = [];
  let best: { db: Database; tables: TableInfo[]; results: number; index: number } | null = null;
  for (const [i, c] of candidates.entries()) {
    const db = await platform.openSqlite(c.bytes);
    let keep = false;
    try {
      const tables = listTables(db);
      const missing = Object.values(F1M24_TABLES)
        .filter((t) => t.required && !tables.some((x) => x.name === t.table))
        .map((t) => t.table);
      if (missing.length) {
        problems.push(`database #${i + 1} (${tables.length} tables): missing ${missing.join(", ")}`);
        continue;
      }
      const results = tables.find((t) => t.name === F1M24_TABLES.results.table)!.rowCount;
      if (!best || results > best.results) {
        best?.db.close();
        best = { db, tables, results, index: i };
        keep = true;
      }
    } finally {
      if (!keep) db.close();
    }
  }
  if (!best) throw new SchemaMismatchError("No embedded database matches the expected F1 Manager 24 tables.", problems);
  try {
    const ds = mapDatabase(best.db, best.tables, filename, options);
    if (candidates.length > 1) {
      ds.warnings!.push(`The save contains ${candidates.length} databases; the one with the most race results (#${best.index + 1}) was imported.`);
    }
    return ds;
  } finally {
    best.db.close();
  }
}

function mapDatabase(db: Database, tables: TableInfo[], filename: string, options: AdapterOptions): CanonicalDatasetInput {
  const warnings: string[] = [];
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

  const player = pl ? queryAll(db, `SELECT 1 AS x${opt("day", pl.c.firstGameDay)}${opt("team", pl.c.team)} FROM ${q(pl.table)} LIMIT 1`)[0] : undefined;

  // --- Races and career scope ---------------------------------------------------------------
  const raceRows = queryAll(
    db,
    `SELECT ${q(rc.c.id!)} AS id, ${q(rc.c.season!)} AS season${opt("track", rc.c.track)}${opt("day", rc.c.day)}${opt("state", rc.c.state)} FROM ${q(rc.table)}`,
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
      `${opt("dnf", res.c.dnf)}${opt("grid", res.c.grid)}${opt("laps", res.c.laps)}${opt("fl", res.c.fastestLap)} FROM ${q(res.table)}`,
  );
  if (!res.c.dnf) warnings.push("Races_Results has no DNF column: every result is treated as classified.");
  const orphan = new Set(mainRows.map((r) => String(r.race)).filter((id) => !raceSeason.has(id)));
  if (orphan.size) warnings.push(`${orphan.size} race id(s) in results have no Races row and were skipped.`);
  const preCareer = new Set(mainRows.map((r) => String(r.race)).filter((id) => raceSeason.has(id) && !inCareer(id)));
  if (preCareer.size) {
    warnings.push(`${preCareer.size} race(s) before the career start (${careerStart}) were skipped: the game seeds them with partial history that does not add up to its own standings.`);
  }

  const resultsByRace = new Map<string, R[]>();
  const usedDrivers = new Set<string>();
  const usedTeams = new Set<string>();
  const fastest = new Map<string, { lap: number; row: R }>();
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
    };
    push(race, row);
    const lap = num(r.fl);
    if (lap != null && lap > 0 && (!fastest.has(race) || lap < fastest.get(race)!.lap)) fastest.set(race, { lap, row });
  }
  for (const { row } of fastest.values()) row.fastestLap = true;
  if (nonF1) warnings.push(`${nonF1} race result(s) of non-F1 teams were skipped.`);

  // --- Sprints ---------------------------------------------------------------------------------
  if (sp) {
    const sprintRows = queryAll(
      db,
      `SELECT ${q(sp.c.race!)} AS race, ${q(sp.c.driver!)} AS driver${opt("team", sp.c.team)}, ${q(sp.c.position!)} AS pos` +
        `${opt("points", sp.c.points)}${opt("dnf", sp.c.dnf)}${opt("laps", sp.c.laps)} FROM ${q(sp.table)}${sp.c.formula ? ` WHERE ${q(sp.c.formula)} = 1` : ""}`,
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
      });
    }
    if (skipped) warnings.push(`${skipped} sprint row(s) skipped: no team or no main-race result for that weekend.`);
  }

  // --- Qualifying: each driver's row from the latest stage reached (Q3 > Q2 > Q1) --------------
  const qualiByRace = new Map<string, Map<string, { stage: number; row: Q }>>();
  if (ql) {
    const where = [ql.c.formula ? `${q(ql.c.formula)} = 1` : null, ql.c.sprintShootout ? `${q(ql.c.sprintShootout)} = 0` : null].filter(Boolean);
    const qualiRows = queryAll(
      db,
      `SELECT ${q(ql.c.race!)} AS race, ${q(ql.c.driver!)} AS driver${opt("team", ql.c.team)}, ${q(ql.c.position!)} AS pos${opt("stage", ql.c.stage)}${opt("lap", ql.c.lap)}` +
        ` FROM ${q(ql.table)}${where.length ? ` WHERE ${where.join(" AND ")}` : ""}`,
    );
    for (const r of qualiRows) {
      const race = String(r.race);
      if (!inCareer(race) || !resultsByRace.has(race)) continue;
      const driverRef = String(r.driver);
      const teamRef = r.team != null ? String(r.team) : resultsByRace.get(race)!.find((x) => x.driverRef === driverRef)?.teamRef;
      const pos = posInt(r.pos);
      if (!teamRef || !pos || !isF1Team(teamRef)) continue;
      const stage = num(r.stage) ?? 0;
      const lap = num(r.lap);
      const m = qualiByRace.get(race) ?? qualiByRace.set(race, new Map()).get(race)!;
      const prev = m.get(driverRef);
      if (!prev || stage > prev.stage) {
        m.set(driverRef, { stage, row: { driverRef, teamRef, position: pos, bestLapMs: lap != null && lap > 0 ? Math.round(lap * 1000) : null } });
      }
      usedDrivers.add(driverRef);
      usedTeams.add(teamRef);
    }
  }

  // --- Tracks, seasons, races ----------------------------------------------------------------
  const tracks = new Map<string, { name: string; country: string | null }>();
  if (tr) {
    for (const t of queryAll(db, `SELECT ${q(tr.c.id!)} AS id${opt("name", tr.c.name)}${opt("country", tr.c.country)} FROM ${q(tr.table)}`)) {
      tracks.set(String(t.id), { name: resolveLocKey(t.name).text, country: country(t.country) });
    }
  } else {
    warnings.push("No Races_Tracks table: circuits are labelled by track id.");
  }

  const seasonYears = [...new Set([...resultsByRace.keys()].map((id) => raceSeason.get(id)!))].sort((a, b) => a - b);
  const circuits = new Map<string, { ref: string; name: string; country: string | null }>();
  let completeWithoutResults = 0;
  const seasons: CanonicalDatasetInput["seasons"] = seasonYears.map((year) => {
    const rows = raceRows
      .filter((r) => Number(r.season) === year)
      .sort((a, b) => (num(a.day) ?? 0) - (num(b.day) ?? 0) || Number(a.id) - Number(b.id));
    const races = rows.map((r, i) => {
      const id = String(r.id);
      const trackRef = r.track != null ? String(r.track) : null;
      const track = trackRef ? tracks.get(trackRef) : undefined;
      const known = track ? GRAND_PRIX_BY_TRACK[track.name] : undefined;
      if (trackRef) circuits.set(trackRef, { ref: trackRef, name: known?.circuit ?? (track?.name ? splitCamel(track.name) : `Track ${trackRef}`), country: track?.country ?? null });
      const results = resultsByRace.get(id) ?? [];
      if (!results.length && num(r.state) === RACE_STATE_COMPLETE) completeWithoutResults++;
      return {
        ref: id,
        round: i + 1,
        name: known?.event ?? (track?.name ? `${splitCamel(track.name)} Grand Prix` : `Round ${i + 1}`),
        country: track?.country ?? null,
        circuitRef: trackRef,
        raceDate: gameDayToIso(r.day),
        hasSprint: results.some((x) => x.session === "sprint"),
        completed: results.length > 0,
        results,
        qualifying: [...(qualiByRace.get(id)?.values() ?? [])].map((v) => v.row),
      };
    });
    const status = races.length > 0 && races.every((r) => r.completed) ? ("completed" as const) : ("in_progress" as const);
    return { year, status, races };
  });
  if (completeWithoutResults) warnings.push(`${completeWithoutResults} race(s) are marked complete in the game but have no F1 results.`);

  // --- Extended data (ratings, contracts, practice, pit stops, finances, facilities, parts) --------
  const playerTeamRef = player?.team != null ? String(player.team) : null;
  const { extras, byRace } = extractExtras({
    db,
    tables,
    teamRefs: usedTeams,
    driverRefs: usedDrivers,
    raceRefs: new Set(resultsByRace.keys()),
    country,
    playerTeamRef,
    warnings,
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
    `SELECT s.${q(st.c.id!)} AS id, s.${q(st.c.first!)} AS first, s.${q(st.c.last!)} AS last${opt("country", st.c.country, "s.")}${opt("dob", st.c.dobIso, "s.")}` +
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
    const first = resolveLocKey(s.first);
    const last = resolveLocKey(s.last);
    if (first.heuristic || last.heuristic) heuristicNames++;
    const number = num(s.number);
    const abbr = resolveLocKey(s.abbr).text.toUpperCase();
    return {
      ref,
      firstName: first.text,
      lastName: last.text || `Driver ${ref}`,
      abbreviation: /^[A-Z]{2,4}$/.test(abbr) ? abbr : null,
      nationality: country(s.country),
      dateOfBirth: normaliseDate(s.dob),
      racingNumber: number != null && Number.isInteger(number) && number > 0 && number <= 999 ? number : null,
    };
  });
  if (heuristicNames) warnings.push(`${heuristicNames} driver name(s) came from localisation keys and were shortened to the last key segment (e.g. "[StaffName_Forename_Male_Ed]" -> "Ed").`);

  // --- Teams --------------------------------------------------------------------------------------
  const colours = new Map<string, string>();
  if (tables.some((t) => t.name === "Teams_Colours" && ["ColourID", "TeamID", "Colour"].every((c) => t.columns.includes(c)))) {
    for (const r of queryAll(db, `SELECT TeamID AS team, Colour AS argb FROM Teams_Colours ORDER BY ColourID`)) {
      const argb = num(r.argb);
      if (argb != null && !colours.has(String(r.team))) colours.set(String(r.team), `#${(argb & 0xffffff).toString(16).padStart(6, "0").toUpperCase()}`);
    }
  }
  const teams: CanonicalDatasetInput["teams"] = [...usedTeams].map((ref) => {
    const t = teamInfo.get(ref);
    const loc = resolveLocKey(t?.name);
    const name = loc.heuristic ? resolveLocKey(t?.fallback).text || loc.text : loc.text;
    return { ref, name: name || `Team ${ref}`, nationality: country(t?.country), color: colours.get(ref) ?? null };
  });

  // --- Cross-check against the game's own championship table ------------------------------------
  if (ds) {
    const game = queryAll(
      db,
      `SELECT ${q(ds.c.season!)} AS season, ${q(ds.c.driver!)} AS driver, ${q(ds.c.points!)} AS points FROM ${q(ds.table)}${ds.c.formula ? ` WHERE ${q(ds.c.formula)} = 1` : ""}`,
    );
    for (const year of seasonYears) {
      const derived = new Map<string, number>();
      for (const race of seasons.find((s) => s.year === year)!.races) {
        for (const r of race.results ?? []) derived.set(r.driverRef, (derived.get(r.driverRef) ?? 0) + (r.points ?? 0));
      }
      const rows = game.filter((g) => Number(g.season) === year);
      const mismatched = rows.filter((g) => Math.abs((derived.get(String(g.driver)) ?? 0) - (num(g.points) ?? 0)) > 1e-6);
      warnings.push(
        mismatched.length === 0
          ? `Check passed: ${year} points derived from race results match the game's championship table for all ${rows.length} drivers.`
          : `Check FAILED: ${year} points differ from the game's championship table for ${mismatched.length} of ${rows.length} drivers (e.g. driver ${mismatched[0].driver}: game ${mismatched[0].points}, derived ${derived.get(String(mismatched[0].driver)) ?? 0}).`,
      );
    }
  }

  const playerTeam = player?.team != null ? teams.find((t) => t.ref === String(player.team))?.name : undefined;
  const career = options.careerName?.trim() || playerTeam || filename.replace(/\.[a-z0-9]+$/i, "");
  return {
    source: { slug: `f1m24-${slugify(career)}`, name: `F1 Manager 24 · ${career}`.slice(0, 120), game: "f1m24", kind: "game_save" },
    drivers,
    teams,
    circuits: [...circuits.values()],
    seasons,
    extras,
    warnings,
  };
}

/** The game stores some dates unpadded ("2000-7-9"). */
function normaliseDate(v: unknown): string | null {
  const m = typeof v === "string" ? /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v.trim()) : null;
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}
