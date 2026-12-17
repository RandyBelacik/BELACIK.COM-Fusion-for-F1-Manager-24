/**
 * F1 Manager 24 adapter: .sav (or extracted main.db) -> canonical dataset.
 * See mapping.ts for the verification status of the table mapping.
 */
import type { Database } from "sql.js";
import type { CanonicalDatasetInput } from "../../canonical";
import { listTables, openSqlite, queryAll, type TableInfo } from "../../sqlite";
import { SchemaMismatchError, slugify, type AdapterOptions, type DataSourceAdapter } from "../types";
import { F1M24_COLUMNS, F1M24_TABLES, resolveLocKey } from "./mapping";
import { findSqliteDatabases, GVAS_MAGIC, SQLITE_MAGIC } from "./unpack";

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

export const f1m24Adapter: DataSourceAdapter = {
  id: "f1m24",
  label: "F1 Manager 24 save",
  detect(head) {
    const b = Buffer.from(head.buffer, head.byteOffset, Math.min(head.byteLength, 16));
    return b.subarray(0, 4).equals(GVAS_MAGIC) || b.equals(SQLITE_MAGIC);
  },
  async extract(bytes, filename, options) {
    const candidates = findSqliteDatabases(bytes);
    const problems: string[] = [];
    for (const [i, c] of candidates.entries()) {
      const db = await openSqlite(c.bytes);
      try {
        const tables = listTables(db);
        const missing = Object.values(F1M24_TABLES)
          .filter((t) => t.required && !tables.some((x) => x.name === t.table))
          .map((t) => t.table);
        if (missing.length) {
          problems.push(`database #${i + 1} (${tables.length} tables): missing ${missing.join(", ")}`);
          continue;
        }
        return mapDatabase(db, tables, filename, options);
      } finally {
        db.close();
      }
    }
    throw new SchemaMismatchError("No embedded database matches the expected F1 Manager 24 tables.", problems);
  },
};

function mapDatabase(db: Database, tables: TableInfo[], filename: string, options: AdapterOptions): CanonicalDatasetInput {
  const warnings: string[] = [];
  const info = (key: keyof typeof F1M24_TABLES) => tables.find((t) => t.name === F1M24_TABLES[key].table);
  const require = <T extends Record<string, readonly string[]>>(key: keyof typeof F1M24_TABLES, cols: T, needed: (keyof T)[]) => {
    const t = info(key);
    if (!t) return null;
    const c = resolveColumns(t, cols);
    const absent = needed.filter((k) => c[k] === null).map(String);
    if (absent.length) {
      throw new SchemaMismatchError(`Table ${t.name} lacks expected columns: ${absent.join(", ")}`, [`${t.name} columns: ${t.columns.join(", ")}`]);
    }
    return { table: t.name, c };
  };

  const res = require("results", F1M24_COLUMNS.results, ["race", "driver", "team", "position", "points"])!;
  const rc = require("races", F1M24_COLUMNS.races, ["id", "season"])!;
  const st = require("staff", F1M24_COLUMNS.staff, ["id", "first", "last"])!;
  const dd = require("driverData", F1M24_COLUMNS.driverData, ["id"])!;
  const tm = require("teams", F1M24_COLUMNS.teams, ["id"])!;
  const sp = require("sprint", F1M24_COLUMNS.sprint, ["race", "driver", "position"]);
  const ql = require("qualifying", F1M24_COLUMNS.qualifying, ["race", "driver", "position"]);
  const tr = info("tracks") ? require("tracks", F1M24_COLUMNS.tracks, ["id"]) : null;

  // --- Races -------------------------------------------------------------------------------
  const raceRows = queryAll(
    db,
    `SELECT ${q(rc.c.id!)} AS id, ${q(rc.c.season!)} AS season${rc.c.track ? `, ${q(rc.c.track)} AS track` : ""}${rc.c.day ? `, ${q(rc.c.day)} AS day` : ""}${rc.c.weekendType ? `, ${q(rc.c.weekendType)} AS wt` : ""} FROM ${q(rc.table)}`,
  );
  if (!rc.c.day) warnings.push("Races has no Day column: rounds are ordered by RaceID.");
  warnings.push("Race dates are not imported: the game's day numbering has not been verified.");

  // --- Results (main race) ----------------------------------------------------------------
  const formulaFilter = res.c.formula ? ` WHERE ${q(res.c.formula)} = 1` : "";
  if (res.c.formula) warnings.push("Races_Results has a Formula column: only rows with Formula = 1 were imported (assumed F1).");
  const mainRows = queryAll(
    db,
    `SELECT ${q(res.c.race!)} AS race, ${q(res.c.driver!)} AS driver, ${q(res.c.team!)} AS team, ${q(res.c.position!)} AS pos, ${q(res.c.points!)} AS points` +
      `${res.c.dnf ? `, ${q(res.c.dnf)} AS dnf` : ""}${res.c.grid ? `, ${q(res.c.grid)} AS grid` : ""}${res.c.laps ? `, ${q(res.c.laps)} AS laps` : ""} FROM ${q(res.table)}${formulaFilter}`,
  );
  if (!res.c.dnf) warnings.push("Races_Results has no DNF column: every result is treated as classified.");
  if (!res.c.grid) warnings.push("No grid position column found: average grid and positions gained are unavailable.");
  warnings.push("Fastest-lap flags are not imported (column semantics unverified).");

  const sprintRows = sp
    ? queryAll(
        db,
        `SELECT ${q(sp.c.race!)} AS race, ${q(sp.c.driver!)} AS driver${sp.c.team ? `, ${q(sp.c.team)} AS team` : ""}, ${q(sp.c.position!)} AS pos` +
          `${sp.c.points ? `, ${q(sp.c.points)} AS points` : ""}${sp.c.dnf ? `, ${q(sp.c.dnf)} AS dnf` : ""}${sp.c.grid ? `, ${q(sp.c.grid)} AS grid` : ""} FROM ${q(sp.table)}`,
      )
    : [];
  const qualiRows = ql
    ? queryAll(
        db,
        `SELECT ${q(ql.c.race!)} AS race, ${q(ql.c.driver!)} AS driver${ql.c.team ? `, ${q(ql.c.team)} AS team` : ""}, ${q(ql.c.position!)} AS pos` +
          `${ql.c.stage ? `, ${q(ql.c.stage)} AS stage` : ""} FROM ${q(ql.table)}`,
      )
    : [];

  const racesWithResults = new Set(mainRows.map((r) => String(r.race)));
  const raceSeason = new Map(raceRows.map((r) => [String(r.id), Number(r.season)]));
  const raceIdsInScope = new Set([...racesWithResults].filter((id) => raceSeason.has(id)));
  const orphanResults = [...racesWithResults].filter((id) => !raceSeason.has(id));
  if (orphanResults.length) warnings.push(`${orphanResults.length} race id(s) in results have no Races row and were skipped.`);

  // Seasons that have at least one race with results define the import scope; their full calendars are imported.
  const seasonYears = [...new Set([...raceIdsInScope].map((id) => raceSeason.get(id)!))].sort((a, b) => a - b);

  // --- Tracks ------------------------------------------------------------------------------
  const trackNames = new Map<string, { name: string; country: string | null }>();
  if (tr) {
    for (const t of queryAll(db, `SELECT ${q(tr.c.id!)} AS id${tr.c.name ? `, ${q(tr.c.name)} AS name` : ""}${tr.c.country ? `, ${q(tr.c.country)} AS country` : ""} FROM ${q(tr.table)}`)) {
      const name = resolveLocKey(t.name).text || `Track ${t.id}`;
      trackNames.set(String(t.id), { name, country: t.country ? resolveLocKey(t.country).text : null });
    }
  } else {
    warnings.push("No Races_Tracks table: circuits are labelled by track id.");
  }

  // --- Main race results -> canonical -------------------------------------------------------
  type R = NonNullable<CanonicalDatasetInput["seasons"][number]["races"][number]["results"]>[number];
  type Q = NonNullable<CanonicalDatasetInput["seasons"][number]["races"][number]["qualifying"]>[number];
  const resultsByRace = new Map<string, R[]>();
  const usedDrivers = new Set<string>();
  const usedTeams = new Set<string>();
  const mainTeam = new Map<string, string>();
  for (const r of mainRows) {
    const race = String(r.race);
    if (!raceIdsInScope.has(race)) continue;
    const dnf = truthy(r.dnf);
    const pos = num(r.pos);
    const row: R = {
      session: "race",
      driverRef: String(r.driver),
      teamRef: String(r.team),
      gridPosition: num(r.grid) && num(r.grid)! > 0 ? num(r.grid) : null,
      finishPosition: dnf || !pos || pos <= 0 ? null : pos,
      status: dnf || !pos || pos <= 0 ? "dnf" : "finished",
      points: num(r.points) ?? 0,
      lapsCompleted: num(r.laps),
      fastestLap: false,
    };
    usedDrivers.add(row.driverRef);
    usedTeams.add(row.teamRef);
    mainTeam.set(`${race}|${row.driverRef}`, row.teamRef);
    (resultsByRace.get(race) ?? resultsByRace.set(race, []).get(race)!).push(row);
  }
  let sprintSkipped = 0;
  for (const r of sprintRows) {
    const race = String(r.race);
    if (!raceIdsInScope.has(race)) continue;
    const driverRef = String(r.driver);
    const teamRef = r.team != null ? String(r.team) : mainTeam.get(`${race}|${driverRef}`);
    if (!teamRef) {
      sprintSkipped++;
      continue;
    }
    const dnf = truthy(r.dnf);
    const pos = num(r.pos);
    resultsByRace.get(race)!.push({
      session: "sprint",
      driverRef,
      teamRef,
      gridPosition: num(r.grid) && num(r.grid)! > 0 ? num(r.grid) : null,
      finishPosition: dnf || !pos || pos <= 0 ? null : pos,
      status: dnf || !pos || pos <= 0 ? "dnf" : "finished",
      points: num(r.points) ?? 0,
      lapsCompleted: null,
      fastestLap: false,
    });
    usedDrivers.add(driverRef);
    usedTeams.add(teamRef);
  }
  if (sprintSkipped) warnings.push(`${sprintSkipped} sprint row(s) skipped: team could not be determined.`);

  // Qualifying: keep each driver's row from the latest stage reached (Q3 > Q2 > Q1).
  const qualiByRace = new Map<string, Map<string, { stage: number; row: Q }>>();
  for (const r of qualiRows) {
    const race = String(r.race);
    if (!raceIdsInScope.has(race)) continue;
    const driverRef = String(r.driver);
    const teamRef = r.team != null ? String(r.team) : mainTeam.get(`${race}|${driverRef}`);
    const pos = num(r.pos);
    if (!teamRef || !pos || pos <= 0) continue;
    const stage = num(r.stage) ?? 0;
    const m = qualiByRace.get(race) ?? qualiByRace.set(race, new Map()).get(race)!;
    const prev = m.get(driverRef);
    if (!prev || stage > prev.stage) m.set(driverRef, { stage, row: { driverRef, teamRef, position: pos, bestLapMs: null } });
    usedDrivers.add(driverRef);
    usedTeams.add(teamRef);
  }

  // --- Seasons / races --------------------------------------------------------------------
  const circuits = new Map<string, { ref: string; name: string; country: string | null }>();
  const seasons: CanonicalDatasetInput["seasons"] = seasonYears.map((year) => {
    const rows = raceRows
      .filter((r) => Number(r.season) === year)
      .sort((a, b) => (num(a.day) ?? 0) - (num(b.day) ?? 0) || Number(a.id) - Number(b.id));
    const races = rows.map((r, i) => {
      const id = String(r.id);
      const trackRef = r.track != null ? String(r.track) : null;
      const track = trackRef ? trackNames.get(trackRef) : undefined;
      if (trackRef) circuits.set(trackRef, { ref: trackRef, name: track?.name ?? `Track ${trackRef}`, country: track?.country ?? null });
      const results = resultsByRace.get(id) ?? [];
      return {
        ref: id,
        round: i + 1,
        name: track ? `${track.country ?? track.name} Grand Prix` : `Round ${i + 1}`,
        country: track?.country ?? null,
        circuitRef: trackRef,
        raceDate: null,
        hasSprint: results.some((x) => x.session === "sprint"),
        completed: results.length > 0,
        results,
        qualifying: [...(qualiByRace.get(id)?.values() ?? [])].map((v) => v.row),
      };
    });
    const status = races.length > 0 && races.every((r) => r.completed) ? ("completed" as const) : ("in_progress" as const);
    return { year, status, races };
  });

  // --- Drivers / teams (only those that appear in imported sessions) ------------------------
  let heuristicNames = 0;
  const staffRows = queryAll(
    db,
    `SELECT s.${q(st.c.id!)} AS id, s.${q(st.c.first!)} AS first, s.${q(st.c.last!)} AS last` +
      `${st.c.nationality ? `, s.${q(st.c.nationality)} AS nat` : ""}${st.c.dobIso ? `, s.${q(st.c.dobIso)} AS dob` : ""}` +
      `${dd.c.number ? `, d.${q(dd.c.number)} AS number` : ""}${dd.c.abbreviation ? `, d.${q(dd.c.abbreviation)} AS abbr` : ""}` +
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
    const dob = typeof s.dob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.dob) ? s.dob : null;
    const number = num(s.number);
    const abbr = typeof s.abbr === "string" && /^[A-Za-z]{2,4}$/.test(s.abbr) ? s.abbr.toUpperCase() : null;
    const nat = typeof s.nat === "string" && s.nat.trim() && !/^\d+$/.test(s.nat) ? resolveLocKey(s.nat).text : null;
    return {
      ref,
      firstName: first.text,
      lastName: last.text || `Driver ${ref}`,
      abbreviation: abbr,
      nationality: nat,
      dateOfBirth: dob,
      racingNumber: number != null && number >= 0 && number <= 999 ? number : null,
    };
  });
  if (heuristicNames) warnings.push(`${heuristicNames} driver name(s) were localisation keys and were shortened heuristically.`);

  const teamRows = queryAll(
    db,
    `SELECT ${q(tm.c.id!)} AS id${tm.c.name ? `, ${q(tm.c.name)} AS name` : ""}${tm.c.nationality ? `, ${q(tm.c.nationality)} AS nat` : ""} FROM ${q(tm.table)}`,
  );
  const teamInfo = new Map(teamRows.map((r) => [String(r.id), r]));
  if (!tm.c.name) warnings.push("Teams has no name column: teams are labelled by id.");
  const teams: CanonicalDatasetInput["teams"] = [...usedTeams].map((ref) => {
    const t = teamInfo.get(ref);
    const name = t?.name ? resolveLocKey(t.name).text : "";
    const nat = typeof t?.nat === "string" && t.nat.trim() && !/^\d+$/.test(t.nat) ? resolveLocKey(t.nat).text : null;
    return { ref, name: name || `Team ${ref}`, nationality: nat };
  });

  const career = options.careerName?.trim() || filename;
  return {
    source: { slug: `f1m24-${slugify(career)}`, name: `F1 Manager 24 · ${career}`, game: "f1m24", kind: "game_save" },
    drivers,
    teams,
    circuits: [...circuits.values()],
    seasons,
    warnings,
  };
}
