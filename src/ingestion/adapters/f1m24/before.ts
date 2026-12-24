/**
 * The time before the career, as far as the save holds it: final championship tables, race results of a few seasons, and
 * the totals of the constructors up to the game's start.
 *
 * The game seeds this history and never uses it for more than its record pages, so it is incomplete and in part wrong:
 * some races have two rows, some no points, and in some the constructors are mixed up. What contradicts itself is left
 * empty here instead of being shown as a result. It never joins the results of the career.
 */
import type { Database } from "sql.js";
import type { CanonicalBefore } from "../../canonical";
import { queryAll, type TableInfo } from "../../sqlite";
import { raceOf } from "../../../lib/tracks";
import { gameDayToIso, gameTrack, GRAND_PRIX_BY_TRACK, trackName } from "./mapping";

type Row = CanonicalBefore["races"][number]["results"][number];
type Context = {
  db: Database;
  tables: TableInfo[];
  /** First season of the career with a result: everything earlier is history. */
  first: number;
  /** Name of anyone in the save's staff table. */
  person: (ref: string) => string | null;
  team: (ref: string) => string | null;
  isF1Team: (ref: string) => boolean;
  driverRefs: ReadonlySet<string>;
  teamRefs: ReadonlySet<string>;
  circuitRefs: ReadonlySet<string>;
  /** Internal name of a track, by its id. */
  track: (ref: string) => string | null;
};

const int = (v: unknown) => (v == null || v === "" || !Number.isInteger(Number(v)) ? null : Number(v));
const count = (v: unknown) => ((n) => (n != null && n >= 0 && n <= 100_000 ? n : null))(int(v));
const year = (v: unknown) => ((n) => (n != null && n >= 1950 && n <= 2100 ? n : null))(int(v));

export function readBefore(c: Context): { before: CanonicalBefore; notes: string[] } {
  const has = (name: string, cols: string[]) => c.tables.some((t) => t.name === name && cols.every((x) => t.columns.includes(x)));
  const before: CanonicalBefore = { finals: [], races: [], teams: [] };
  const notes: string[] = [];
  const own = (set: ReadonlySet<string>, ref: string) => (set.has(ref) ? ref : null);

  // Engine suppliers per season.
  const engine = new Map<string, string>();
  if (has("Parts_TeamHistory", ["SeasonID", "TeamID", "EngineManufacturer"]) && has("Parts_Enum_EngineManufacturers", ["Value", "Name"])) {
    const names = new Map(queryAll(c.db, "SELECT Value AS id, Name AS name FROM Parts_Enum_EngineManufacturers").map((r) => [Number(r.id), String(r.name)]));
    for (const r of queryAll(c.db, "SELECT SeasonID AS season, TeamID AS team, EngineManufacturer AS engine FROM Parts_TeamHistory")) {
      const name = names.get(Number(r.engine));
      if (name) engine.set(`${r.season}|${r.team}`, name);
    }
  }

  // Final tables.
  if (has("Races_DriverStandings", ["SeasonID", "DriverID", "Points", "Position", "RaceFormula"])) {
    for (const r of queryAll(c.db, "SELECT SeasonID AS season, DriverID AS ref, Points AS points, Position AS pos FROM Races_DriverStandings WHERE RaceFormula = 1 AND SeasonID < ? ORDER BY SeasonID, Position", [c.first])) {
      const [season, ref, name, position] = [year(r.season), String(r.ref), c.person(String(r.ref)), int(r.pos)];
      if (season && name && position && position > 0) before.finals.push({ season, table: "driver", ref, name, driverRef: own(c.driverRefs, ref), teamRef: null, position, points: Number(r.points) || 0, engine: null });
    }
  }
  if (has("Races_TeamStandings", ["SeasonID", "TeamID", "Points", "Position", "RaceFormula"])) {
    for (const r of queryAll(c.db, "SELECT SeasonID AS season, TeamID AS ref, Points AS points, Position AS pos FROM Races_TeamStandings WHERE RaceFormula = 1 AND SeasonID < ? ORDER BY SeasonID, Position", [c.first])) {
      const [season, ref, name, position] = [year(r.season), String(r.ref), c.team(String(r.ref)), int(r.pos)];
      if (season && name && position && position > 0) before.finals.push({ season, table: "constructor", ref, name, driverRef: null, teamRef: own(c.teamRefs, ref), position, points: Number(r.points) || 0, engine: engine.get(`${season}|${ref}`) ?? null });
    }
  }

  // Race results.
  if (has("Races_Results", ["Season", "RaceID", "FinishingPos", "DriverID", "TeamID", "Points", "DNF", "StartingPos"]) && has("Races", ["RaceID", "TrackID", "Day"])) {
    const races = new Map<string, { season: number; track: string; date: string | null; rows: Row[]; teams: string[] }>();
    for (const r of queryAll(c.db, "SELECT x.Season AS season, x.RaceID AS race, r.TrackID AS track, r.Day AS day, x.FinishingPos AS pos, x.DriverID AS driver, x.TeamID AS team, x.Points AS points, x.DNF AS dnf, x.StartingPos AS grid FROM Races_Results x JOIN Races r ON r.RaceID = x.RaceID WHERE x.Season < ? ORDER BY r.Day, x.RaceID, x.FinishingPos", [c.first])) {
      const [season, position, ref] = [year(r.season), int(r.pos), String(r.driver)];
      const name = c.person(ref);
      if (!season || !position || position < 1 || position > 60 || !name || !c.isF1Team(String(r.team))) continue;
      const race = races.get(String(r.race)) ?? races.set(String(r.race), { season, track: String(r.track), date: gameDayToIso(r.day), rows: [], teams: [] }).get(String(r.race))!;
      if (race.rows.some((x) => x.ref === ref)) continue;
      const grid = int(r.grid);
      race.rows.push({ ref, name, driverRef: own(c.driverRefs, ref), teamRef: own(c.teamRefs, String(r.team)), position, grid: grid && grid > 0 && grid <= 60 ? grid : null, points: Number(r.points) || 0, retired: Number(r.dnf) === 1 });
      race.teams.push(String(r.team));
    }
    let [partial, points, teams] = [0, 0, 0];
    for (const [ref, race] of races) {
      const rows = race.rows;
      if (rows.length < 10) partial++;
      // Points fall with the place; one is added for the fastest lap. Anything else is not the points of this race.
      const usable = rows.some((r) => (r.points ?? 0) > 0) && rows.every((r, i) => i === 0 || (r.points ?? 0) <= (rows[i - 1].points ?? 0) + 1) && (rows[0].points ?? 0) <= 26 && rows.every((r) => r.position <= 10 || (r.points ?? 0) === 0);
      if (!usable) {
        points++;
        for (const r of rows) r.points = null;
      }
      if (Math.max(...race.teams.map((t) => race.teams.filter((x) => x === t).length)) > 2) {
        teams++;
        for (const r of rows) r.teamRef = null;
      }
      // Races before the career were held on the game's own circuit, whatever a mod has put in its place since.
      const now = c.track(race.track);
      const track = now && GRAND_PRIX_BY_TRACK[now] ? now : (gameTrack(race.track) ?? now);
      before.races.push({ season: race.season, ref, name: (track && GRAND_PRIX_BY_TRACK[track]?.event) || (track ? raceOf(trackName(track)) : `Race ${ref}`), raceDate: race.date, circuitRef: !now || now === track ? own(c.circuitRefs, race.track) : null, results: rows });
    }
    if (races.size) notes.push(`${races.size} race(s) from before the career are kept apart from it. The game's own history is incomplete: ${partial} hold only the first places, ${points} no usable points, and in ${teams} the constructors contradict each other and are left empty.`);
  }

  // Totals of the constructors.
  const entered = new Map(has("Teams", ["TeamID", "SeasonsEnteredBeforeGameStart"]) ? queryAll(c.db, "SELECT TeamID AS id, SeasonsEnteredBeforeGameStart AS n FROM Teams").map((r) => [String(r.id), count(r.n)]) : []);
  const NEED = ["TeamID", "FirstRace", "FirstWin", "LastWin", "TotalDriverStarts", "TotalDriverWins", "TotalDriverPodiums", "TotalDriverPoles", "TotalDriverPoints", "TotalDriverFastestLaps", "TotalDriverChampionshipWins", "TotalConstructorChampionshipWins"];
  const totals = new Map(has("Teams_RaceRecordBeforeGameStart", NEED) ? queryAll(c.db, `SELECT ${NEED.join(", ")} FROM Teams_RaceRecordBeforeGameStart`).map((r) => [String(r.TeamID), r]) : []);
  for (const teamRef of c.teamRefs) {
    const r = totals.get(teamRef);
    const seasonsEntered = entered.get(teamRef) ?? null;
    // A constructor that never raced before has a row of zeros.
    const raced = !!r && (count(r.TotalDriverStarts) ?? 0) > 0;
    if (!raced && !seasonsEntered) continue;
    const n = (k: string) => (raced ? count(r[k]) : null);
    const y = (k: string) => (raced ? year(r[k]) : null);
    before.teams.push({ teamRef, seasonsEntered, starts: n("TotalDriverStarts"), wins: n("TotalDriverWins"), podiums: n("TotalDriverPodiums"), poles: n("TotalDriverPoles"), fastestLaps: n("TotalDriverFastestLaps"), points: n("TotalDriverPoints"), driverTitles: n("TotalDriverChampionshipWins"), constructorTitles: n("TotalConstructorChampionshipWins"), firstRaceYear: y("FirstRace"), firstWinYear: y("FirstWin"), lastWinYear: y("LastWin") });
  }
  return { before, notes };
}
