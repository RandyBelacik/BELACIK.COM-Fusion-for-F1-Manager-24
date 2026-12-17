/**
 * F1 Manager 24 table mapping.
 *
 * STATUS: UNVERIFIED HYPOTHESIS. The table and column names below come from publicly discussed
 * F1 Manager community tooling and could not be checked against DatabaseEditor's source or a real
 * F1 Manager 24 save in this development environment. That is why every lookup goes through
 * schema introspection with candidate column names, and a mismatch fails the import with the
 * list of tables actually found, instead of importing wrong data.
 * Run `npm run inspect:save -- <file.sav>` on a real save and update this file accordingly.
 */
export const F1M24_TABLES = {
  staff: { table: "Staff_BasicData", required: true },
  driverData: { table: "Staff_DriverData", required: true },
  teams: { table: "Teams", required: true },
  races: { table: "Races", required: true },
  results: { table: "Races_Results", required: true },
  sprint: { table: "Races_SprintResults", required: false },
  qualifying: { table: "Races_QualifyingResults", required: false },
  tracks: { table: "Races_Tracks", required: false },
} as const;

/** Candidate column names, first match wins. */
export const F1M24_COLUMNS = {
  staff: { id: ["StaffID"], first: ["FirstName"], last: ["LastName"], nationality: ["Nationality"], dobIso: ["DOB_ISO"] },
  driverData: { id: ["StaffID"], number: ["Number", "RaceNumber"], abbreviation: ["DriverCode", "Abbreviation"] },
  teams: { id: ["TeamID"], name: ["TeamName", "Name", "TeamNameLocKey"], nationality: ["Nationality", "Country"] },
  races: { id: ["RaceID"], season: ["SeasonID", "Season"], track: ["TrackID"], day: ["Day"], weekendType: ["WeekendType"] },
  results: {
    race: ["RaceID"],
    season: ["Season", "SeasonID"],
    driver: ["DriverID"],
    team: ["TeamID"],
    position: ["FinishingPos", "Position"],
    points: ["Points"],
    dnf: ["DNF"],
    grid: ["StartingPos", "GridPosition", "GridPos"],
    laps: ["Laps", "LapsCompleted"],
    formula: ["Formula"],
  },
  sprint: {
    race: ["RaceID"],
    season: ["SeasonID", "Season"],
    driver: ["DriverID"],
    team: ["TeamID"],
    position: ["FinishingPos", "Position"],
    points: ["ChampionshipPoints", "Points"],
    dnf: ["DNF"],
    grid: ["StartingPos", "GridPosition"],
  },
  qualifying: {
    race: ["RaceID"],
    season: ["SeasonID", "Season"],
    driver: ["DriverID"],
    team: ["TeamID"],
    position: ["FinishingPos", "Position"],
    stage: ["QualifyingStage"],
    lap: ["FastestLap", "BestLap"],
  },
  tracks: { id: ["TrackID"], name: ["Name", "TrackName"], country: ["Country", "CountryName"] },
} as const;

/**
 * Some text fields in F1 Manager databases are localisation keys in square brackets
 * (e.g. "[StaffName_Forename_Male_Example]"). Without the game's string tables we can only
 * take the last underscore-separated segment, which is right for simple names and flagged
 * as a warning otherwise.
 */
export function resolveLocKey(value: unknown): { text: string; heuristic: boolean } {
  const s = typeof value === "string" ? value.trim() : value == null ? "" : String(value);
  const m = /^\[(.+)\]$/.exec(s);
  if (!m) return { text: s, heuristic: false };
  const parts = m[1].split("_").filter(Boolean);
  return { text: parts[parts.length - 1] ?? m[1], heuristic: true };
}
