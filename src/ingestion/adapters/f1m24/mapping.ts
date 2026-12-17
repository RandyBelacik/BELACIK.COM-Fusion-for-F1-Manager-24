/**
 * F1 Manager 24 table mapping.
 *
 * STATUS: VERIFIED against one real F1 Manager 24 save (game build 1.11.0, a custom-team career in
 * its first season, inspected 2026-12-17). The check covered table and column names, value
 * encodings and semantics, and an end-to-end comparison: championship points derived from
 * Races_Results + Races_SprintResults matched the game's own Races_DriverStandings for every driver
 * of the career season. Findings that shaped this file:
 * - Results tables also hold F2/F3 rows (sprint, qualifying, standings carry RaceFormula; teams carry
 *   Formula). Only Formula 1 is imported.
 * - Seasons before the career start are partial history seeded by the game (some races have only
 *   2 result rows, points do not match the game's standings), so they are not imported.
 * - Races.Day and Player.FirstGameDay are day serials with epoch 1899-12-30 (45353 = 2024-03-02,
 *   the real 2024 Bahrain GP date).
 * - Names are either localisation keys "[StaffName_Forename_Male_Ed]" or literals
 *   "[STRING_LITERAL:Value=|Randy|]".
 * - A save can embed more than one database (one was the career's initial state); the adapter uses
 *   the one with the most race results.
 * Lookups still go through schema introspection, so a different game build fails with a clear
 * schema-mismatch message instead of importing wrong data.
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
  countries: { table: "Countries", required: false },
  player: { table: "Player", required: false },
  driverStandings: { table: "Races_DriverStandings", required: false },
} as const;

/** Candidate column names, first match wins. */
export const F1M24_COLUMNS = {
  staff: { id: ["StaffID"], first: ["FirstName"], last: ["LastName"], country: ["CountryID"], dobIso: ["DOB_ISO"] },
  driverData: { id: ["StaffID"], number: ["LastKnownDriverNumber"], abbreviation: ["DriverCode"] },
  teams: { id: ["TeamID"], name: ["TeamNameLocKey", "TeamName"], fallbackName: ["TeamName"], country: ["CountryID"], formula: ["Formula"] },
  races: { id: ["RaceID"], season: ["SeasonID"], track: ["TrackID"], day: ["Day"], state: ["State"], weekendType: ["WeekendType"] },
  results: {
    race: ["RaceID"],
    driver: ["DriverID"],
    team: ["TeamID"],
    position: ["FinishingPos"],
    points: ["Points"],
    dnf: ["DNF"],
    grid: ["StartingPos"],
    laps: ["Laps"],
    fastestLap: ["FastestLap"],
  },
  sprint: {
    race: ["RaceID"],
    driver: ["DriverID"],
    team: ["TeamID"],
    position: ["FinishingPos"],
    points: ["ChampionshipPoints"],
    dnf: ["DNF"],
    laps: ["LapCount"],
    formula: ["RaceFormula"],
  },
  qualifying: {
    race: ["RaceID"],
    driver: ["DriverID"],
    team: ["TeamID"],
    position: ["FinishingPos"],
    stage: ["QualifyingStage"],
    lap: ["FastestLap"],
    formula: ["RaceFormula"],
    sprintShootout: ["SprintShootout"],
  },
  tracks: { id: ["TrackID"], name: ["Name"], country: ["CountryID"] },
  countries: { id: ["CountryID"], name: ["EnumName"] },
  player: { firstGameDay: ["FirstGameDay"], team: ["TeamID"] },
  driverStandings: { season: ["SeasonID"], driver: ["DriverID"], points: ["Points"], formula: ["RaceFormula"] },
} as const;

/** Races.State value for a completed weekend (Races_Enum_State: 0 Pending, 1 InProgress, 2 Complete). */
export const RACE_STATE_COMPLETE = 2;

/** Converts the game's day serial (days since 1899-12-30) to an ISO date. */
export function gameDayToIso(day: unknown): string | null {
  const n = typeof day === "number" ? day : Number(day);
  if (!Number.isInteger(n) || n < 1 || n > 100000) return null;
  return new Date(Date.UTC(1899, 11, 30) + n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Text fields are literals "[STRING_LITERAL:Value=|Randy|]" (exact) or localisation keys in square
 * brackets "[StaffName_Forename_Male_Ed]". Without the game's string tables a key is shortened to its
 * last underscore-separated segment, which is right for simple names and is reported as heuristic.
 */
export function resolveLocKey(value: unknown): { text: string; heuristic: boolean } {
  const s = typeof value === "string" ? value.trim() : value == null ? "" : String(value);
  const literal = /^\[STRING_LITERAL:Value=\|([\s\S]*)\|\]$/.exec(s);
  if (literal) return { text: literal[1].trim(), heuristic: false };
  const m = /^\[(.+)\]$/.exec(s);
  if (!m) return { text: s, heuristic: false };
  const parts = m[1].split("_").filter(Boolean);
  return { text: parts[parts.length - 1] ?? m[1], heuristic: true };
}

/** "UnitedArabEmirates" -> "United Arab Emirates", "SpaFrancorchamps" -> "Spa Francorchamps". */
export function splitCamel(s: string): string {
  return s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").trim();
}

/**
 * Official event names for the game's track identifiers (Races_Tracks.Name). Event names are public
 * F1 calendar facts; a country alone is ambiguous (three US and two Italian events).
 */
export const GRAND_PRIX_BY_TRACK: Record<string, { event: string; circuit: string }> = {
  AlbertPark: { event: "Australian Grand Prix", circuit: "Albert Park" },
  Bahrain: { event: "Bahrain Grand Prix", circuit: "Bahrain International Circuit" },
  Shanghai: { event: "Chinese Grand Prix", circuit: "Shanghai International Circuit" },
  Baku: { event: "Azerbaijan Grand Prix", circuit: "Baku City Circuit" },
  Barcelona: { event: "Spanish Grand Prix", circuit: "Circuit de Barcelona-Catalunya" },
  Monaco: { event: "Monaco Grand Prix", circuit: "Circuit de Monaco" },
  Montreal: { event: "Canadian Grand Prix", circuit: "Circuit Gilles Villeneuve" },
  PaulRicard: { event: "French Grand Prix", circuit: "Circuit Paul Ricard" },
  RedBullRing: { event: "Austrian Grand Prix", circuit: "Red Bull Ring" },
  Silverstone: { event: "British Grand Prix", circuit: "Silverstone Circuit" },
  Jeddah: { event: "Saudi Arabian Grand Prix", circuit: "Jeddah Corniche Circuit" },
  Hungaroring: { event: "Hungarian Grand Prix", circuit: "Hungaroring" },
  SpaFrancorchamps: { event: "Belgian Grand Prix", circuit: "Circuit de Spa-Francorchamps" },
  Monza: { event: "Italian Grand Prix", circuit: "Monza" },
  MarinaBay: { event: "Singapore Grand Prix", circuit: "Marina Bay Street Circuit" },
  Sochi: { event: "Russian Grand Prix", circuit: "Sochi Autodrom" },
  Suzuka: { event: "Japanese Grand Prix", circuit: "Suzuka" },
  HermanosRodriguez: { event: "Mexico City Grand Prix", circuit: "Autódromo Hermanos Rodríguez" },
  CircuitOfTheAmericas: { event: "United States Grand Prix", circuit: "Circuit of the Americas" },
  Interlagos: { event: "São Paulo Grand Prix", circuit: "Interlagos" },
  YasMarina: { event: "Abu Dhabi Grand Prix", circuit: "Yas Marina Circuit" },
  Miami: { event: "Miami Grand Prix", circuit: "Miami International Autodrome" },
  Zandvoort: { event: "Dutch Grand Prix", circuit: "Zandvoort" },
  Imola: { event: "Emilia Romagna Grand Prix", circuit: "Imola" },
  Vegas: { event: "Las Vegas Grand Prix", circuit: "Las Vegas Strip Circuit" },
  Qatar: { event: "Qatar Grand Prix", circuit: "Lusail International Circuit" },
};
