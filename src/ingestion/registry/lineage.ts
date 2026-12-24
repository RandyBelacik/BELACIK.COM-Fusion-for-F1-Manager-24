/**
 * Where a raw save field goes in Fusion: which stored columns hold it, what happens on the way, which figures are
 * calculated from it and which pages show it. Kept together with the adapter; tests/registry.test.ts fails when the
 * adapter reads a field that is not listed here, or when a listed raw field or stored column does not exist.
 */
export type Lineage = {
  /** Raw field, "Table.Column". */
  raw: string;
  /** Database columns that hold it, "table.column". Empty: read for a rule, a link or a check, not stored. */
  stored: string[];
  /** What happens on the way, in words. */
  transform: string;
  /** Calculated parameters and metrics built on it. */
  metrics: string[];
  /** Pages that show it or something calculated from it (keys of LINEAGE_PAGES). */
  pages: LineagePage[];
  /** Automatic check that covers it, when there is one. */
  check?: string;
};

export const LINEAGE_PAGES = {
  overview: { label: "Overview", href: "/dashboard" },
  seasons: { label: "Seasons", href: "/seasons" },
  races: { label: "Races", href: "/races" },
  drivers: { label: "Drivers", href: "/drivers" },
  teams: { label: "Constructors", href: "/teams" },
  analysis: { label: "Analysis workspace", href: "/analysis" },
  qualifying: { label: "Qualifying", href: "/qualifying" },
  reliability: { label: "Reliability", href: "/reliability" },
  compare: { label: "Compare", href: "/compare/drivers" },
  career: { label: "Career states", href: "/career" },
  market: { label: "Contracts and market", href: "/paddock/market" },
  finances: { label: "Finances", href: "/paddock/finances" },
  development: { label: "Car development", href: "/paddock/development" },
  facilities: { label: "Facilities", href: "/paddock/facilities" },
  pitcrews: { label: "Pit crews", href: "/paddock/pit-stops" },
  history: { label: "Import history", href: "/data/history" },
  before: { label: "Before the career", href: "/before" },
} as const;
export type LineagePage = keyof typeof LINEAGE_PAGES;

type Field = string | string[] | { to?: string | string[]; how?: string; metrics?: string[]; pages?: LineagePage[]; check?: string };
type Group = { table: string; pages: LineagePage[]; check?: string; fields: Record<string, Field> };

const LINK = "links records";
const DATE = "day number to ISO date";
const MS = "seconds to milliseconds";
const ENUM = "code to name";
const POINTS_CHECK = "Points added up per season against the game's own standings";
const HEADER_CHECK = "Date in the file header against the date in the database";
const STANDINGS = "seasons before the career are stored; those of the career are only compared, because their standings are calculated from results";
const RANGE = "Range or format rule of the database";

/* A plain string means: stored in that column as it is. An empty `to` means: read, but not stored. */
const GROUPS: Group[] = [
  {
    table: "Races_Results",
    pages: ["races", "seasons", "overview", "drivers", "teams"],
    fields: {
      Season: { how: "a race before the first one of the career is kept apart", pages: ["before"] },
      RaceID: { to: ["race_results.race_id", "past_results.race_id"], how: LINK },
      DriverID: { to: ["race_results.driver_id", "past_results.driver_id"], how: LINK },
      TeamID: { to: ["race_results.team_id", "past_results.team_id"], how: `${LINK}; the team of that race, not of today` },
      FinishingPos: { to: ["race_results.finish_position", "race_results.status", "past_results.position"], how: "removed for retirements", metrics: ["Wins, podiums, average finish", "Finish distribution", "Head to head", "Places gained"], check: RANGE },
      Points: { to: ["race_results.points", "past_results.points"], metrics: ["Standings", "Points per start", "Title chances", "Share of points"], check: POINTS_CHECK },
      DNF: { to: ["race_results.status", "past_results.retired"], how: "flag to status", metrics: ["Retirement rate", "Consecutive finishes"], pages: ["reliability"] },
      StartingPos: { to: ["race_results.grid_position", "past_results.grid"], how: "0 means unknown", metrics: ["Average grid", "Places gained for the grid slot", "Grid to result"], check: RANGE },
      Laps: { to: "race_results.laps_completed", metrics: ["Laps completed share", "Race pace to the winner"] },
      FastestLap: { to: ["race_results.best_lap_ms", "race_results.fastest_lap"], how: `${MS}; the best of a race marks the fastest lap`, metrics: ["Best lap to the fastest"] },
      Time: { to: "race_results.total_time_ms", how: MS, metrics: ["Race pace to the winner", "Gap to the winner"] },
      SuccessfulOvertakes: { to: "race_results.overtakes_won", pages: ["races"] },
      FailedOvertakes: { to: "race_results.overtakes_lost", pages: ["races"] },
      SuccessfulDefends: { to: "race_results.defences_won", pages: ["races"] },
      FailedDefends: { to: "race_results.defences_lost", pages: ["races"] },
      SafetyCarDeployments: { to: "races.safety_cars", how: "one value per race", pages: ["races"] },
      VirtualSafetyCarDeployments: { to: "races.virtual_safety_cars", how: "one value per race", pages: ["races"] },
      Performance: { to: "race_results.performance", pages: ["races"] },
    },
  },
  {
    table: "Sponsorship_RaceBonuses",
    pages: ["races", "drivers", "analysis"],
    fields: {
      RaceID: { how: LINK },
      DriverID: { how: LINK },
      Selected: { how: "keeps the chosen difficulty; a driver with none or two has no target" },
      Difficulty: { to: "race_results.target_level", how: ENUM },
      Position: { to: "race_results.target_position", metrics: ["Finish against the target"], check: RANGE },
      Achieved: { to: "race_results.target_met", how: "flag to yes or no", metrics: ["Sponsor targets met"] },
    },
  },
  {
    table: "Races_SprintResults",
    pages: ["races", "seasons", "overview", "drivers", "teams"],
    fields: {
      RaceID: { to: "race_results.race_id", how: LINK },
      RaceFormula: { how: "keeps Formula 1 only" },
      DriverID: { to: "race_results.driver_id", how: LINK },
      TeamID: { to: "race_results.team_id", how: LINK },
      FinishingPos: { to: ["race_results.finish_position", "race_results.status"], check: RANGE },
      ChampionshipPoints: { to: "race_results.points", metrics: ["Standings", "Sprint points per start"], check: POINTS_CHECK },
      DNF: { to: "race_results.status", how: "flag to status" },
      LapCount: "race_results.laps_completed",
      RaceTime: { to: "race_results.total_time_ms", how: MS },
      FastestLap: { to: "race_results.best_lap_ms", how: MS },
      Performance: "race_results.performance",
    },
  },
  {
    table: "Races_QualifyingResults",
    pages: ["qualifying", "races", "drivers", "analysis", "compare"],
    fields: {
      RaceID: { to: ["qualifying_results.race_id", "qualifying_stages.race_id"], how: LINK },
      RaceFormula: { how: "keeps Formula 1 only" },
      DriverID: { to: ["qualifying_results.driver_id", "qualifying_stages.driver_id"], how: LINK },
      TeamID: { to: ["qualifying_results.team_id", "qualifying_stages.team_id"], how: LINK },
      FinishingPos: { to: ["qualifying_results.position", "qualifying_stages.position"], how: "the last stage reached gives the qualifying position", metrics: ["Average qualifying", "Poles"], check: RANGE },
      QualifyingStage: { to: "qualifying_stages.stage", metrics: ["Reached Q3, out in Q1"], check: RANGE },
      FastestLap: { to: ["qualifying_results.best_lap_ms", "qualifying_stages.lap_ms"], how: MS, metrics: ["Gap to pole", "Gap to stage best", "Gap to teammate", "Car pace over the season"] },
      LapCount: "qualifying_stages.laps",
      SprintShootout: { to: "qualifying_stages.shootout", how: "kept apart from the qualifying of the race" },
    },
  },
  {
    table: "Races",
    pages: ["races", "seasons", "overview"],
    fields: {
      RaceID: { to: ["races.source_ref", "past_races.source_ref"] },
      SeasonID: { to: ["seasons.year", "races.season_id"], how: LINK },
      TrackID: { to: ["races.circuit_id", "past_races.circuit_id"], how: LINK },
      Day: { to: ["races.race_date", "races.round", "past_races.race_date"], how: `${DATE}; the order of dates gives the round` },
      State: { how: "checks that completed races have results", check: "Races marked complete against races with results" },
      WeekendType: { to: "races.has_sprint", how: ENUM, metrics: ["Points still available"] },
      WeatherStateRace: { how: "tells whether the weather of a finished race is stored" },
      TemperaturePractice: { to: "races.practice_temp_c", how: "finished races only", pages: ["races"] },
      TemperatureQualifying: { to: "races.qualifying_temp_c", how: "finished races only", pages: ["races"] },
      TemperatureRace: { to: "races.race_temp_c", how: "finished races only", pages: ["races"] },
      RainPractice: { to: "races.practice_rain", how: "finished races only", pages: ["races"] },
      RainQualifying: { to: "races.qualifying_rain", how: "finished races only", pages: ["races"] },
      RainRace: { to: "races.race_rain", how: "finished races only", pages: ["races"] },
    },
  },
  {
    table: "Races_Tracks",
    pages: ["races"],
    fields: {
      TrackID: "circuits.source_ref",
      Name: { to: ["circuits.name", "races.name"], how: "track key or name to circuit and event name" },
      CountryID: { to: ["circuits.country", "races.country"], how: ENUM },
      Laps: "circuits.race_laps",
      TrackLength: "circuits.length_km",
      TypeOfTrack: { to: "circuits.layout", how: ENUM, metrics: ["Circuit type effect"], pages: ["races", "teams", "compare"] },
      FastestLap: { to: "circuits.lap_record_ms", how: MS },
      FastestLapYear: "circuits.lap_record_year",
      FirstRace: "circuits.first_race_year",
    },
  },
  {
    table: "Races_DriverStandings",
    pages: ["history", "before"],
    check: POINTS_CHECK,
    fields: { SeasonID: { to: "past_standings.season", how: LINK }, DriverID: { to: ["past_standings.driver_id", "past_standings.source_ref"], how: LINK }, Points: { to: "past_standings.points", how: STANDINGS }, Position: { to: "past_standings.position", how: "seasons before the career only", check: RANGE }, RaceFormula: { how: "keeps Formula 1 only" } },
  },
  {
    table: "Races_TeamStandings",
    pages: ["history", "before"],
    check: POINTS_CHECK,
    fields: { SeasonID: { to: "past_standings.season", how: LINK }, TeamID: { to: ["past_standings.team_id", "past_standings.source_ref"], how: LINK }, Points: { to: "past_standings.points", how: STANDINGS }, Position: { to: "past_standings.position", how: "seasons before the career only", check: RANGE }, RaceFormula: { how: "keeps Formula 1 only" } },
  },
  { table: "Parts_TeamHistory", pages: ["before"], fields: { SeasonID: { how: LINK }, TeamID: { how: LINK }, EngineManufacturer: { to: "past_standings.engine", how: ENUM } } },
  { table: "Parts_Enum_EngineManufacturers", pages: ["before"], fields: { Value: { how: ENUM }, Name: { to: "past_standings.engine", how: ENUM } } },
  {
    table: "Teams_RaceRecordBeforeGameStart",
    pages: ["before", "teams"],
    fields: {
      TeamID: { to: "past_team_totals.team_id", how: LINK },
      FirstRace: "past_team_totals.first_race_year",
      FirstWin: "past_team_totals.first_win_year",
      LastWin: "past_team_totals.last_win_year",
      TotalDriverStarts: "past_team_totals.starts",
      TotalDriverWins: "past_team_totals.wins",
      TotalDriverPodiums: "past_team_totals.podiums",
      TotalDriverPoles: "past_team_totals.poles",
      TotalDriverPoints: "past_team_totals.points",
      TotalDriverFastestLaps: "past_team_totals.fastest_laps",
      TotalDriverChampionshipWins: "past_team_totals.driver_titles",
      TotalConstructorChampionshipWins: "past_team_totals.constructor_titles",
    },
  },
  {
    table: "Races_PracticeResults",
    pages: ["races"],
    fields: {
      RaceID: { to: "practice_results.race_id", how: LINK },
      RaceFormula: { how: "keeps Formula 1 only" },
      PracticeSession: { to: "practice_results.session", check: RANGE },
      DriverID: { to: "practice_results.driver_id", how: LINK },
      TeamID: { to: "practice_results.team_id", how: LINK },
      BestLapTime: { to: "practice_results.best_lap_ms", how: MS },
      LapCount: "practice_results.laps",
      TimeOnTrack: "practice_results.time_on_track_s",
      BestLapTyre: { to: "practice_results.tyre_code", how: "shown as a code; the names are probable, not confirmed" },
    },
  },
  {
    table: "Races_PitStopTimings",
    pages: ["pitcrews", "races"],
    fields: {
      RaceID: { to: "pit_stops.race_id", how: LINK },
      TeamID: { to: "pit_stops.team_id", how: LINK },
      DriverID: { to: "pit_stops.driver_id", how: LINK },
      PitStopID: "pit_stops.stop",
      Lap: "pit_stops.lap",
      PitStopStage: { to: "pit_stop_stages.stage", how: ENUM, metrics: ["Where the time goes"] },
      Duration: { to: ["pit_stop_stages.duration_ms", "pit_stops.duration_ms"], how: `${MS}; the stop is the sum of its stages`, metrics: ["Median and spread of stops"], check: "Sum of the stages against the game's fastest stop of a race" },
      IncidentDelay: { to: "pit_stops.incident_delay_ms", how: MS, metrics: ["Stops with an incident"] },
    },
  },
  {
    table: "Races_PitStopResults",
    pages: ["pitcrews"],
    fields: {
      RaceID: { to: "pit_stop_awards.race_id", how: LINK },
      TeamID: { to: "pit_stop_awards.team_id", how: LINK },
      DriverID: { to: "pit_stop_awards.driver_id", how: LINK },
      FinishPosition: "pit_stop_awards.position",
      FastestPitStopTime: { to: "pit_stop_awards.time_ms", how: `${MS}; the marker for "no stop" becomes empty` },
      Points: { to: "pit_stop_awards.points", metrics: ["Pit crew standings"], check: RANGE },
    },
  },
  {
    table: "Staff_BasicData",
    pages: ["drivers", "teams", "market"],
    fields: {
      StaffID: ["drivers.source_ref", "staff_members.source_ref"],
      FirstName: { to: ["drivers.first_name", "staff_members.first_name"], how: "text key to name" },
      LastName: { to: ["drivers.last_name", "staff_members.last_name"], how: "text key to name" },
      CountryID: { to: ["drivers.nationality", "staff_members.nationality"], how: ENUM },
      DOB: { to: ["drivers.date_of_birth", "staff_members.date_of_birth"], how: DATE, metrics: ["Age at the save date"] },
      DOB_ISO: { how: "used only when the day number is missing" },
    },
  },
  {
    table: "Staff_DriverData",
    pages: ["drivers"],
    fields: {
      StaffID: { to: "driver_profiles.driver_id", how: LINK },
      LastKnownDriverNumber: "drivers.racing_number",
      DriverCode: { to: "drivers.abbreviation", how: "text key to code" },
      Marketability: { to: ["driver_profiles.marketability", "driver_snapshot_states.marketability"], check: RANGE },
      Aggression: { to: ["driver_profiles.aggression", "driver_snapshot_states.aggression"], check: RANGE },
      Improvability: ["driver_profiles.improvability", "driver_snapshot_states.improvability"],
      HasSuperLicense: ["driver_profiles.super_licence", "driver_snapshot_states.super_licence"],
    },
  },
  {
    table: "Staff_GameData",
    pages: ["drivers"],
    fields: {
      StaffID: { how: LINK },
      StaffType: { to: "staff_members.role", how: ENUM, pages: ["teams"] },
      RetirementAge: ["driver_profiles.retirement_age", "driver_snapshot_states.retirement_age"],
      Retired: ["driver_profiles.retired", "driver_snapshot_states.retired"],
    },
  },
  {
    table: "Staff_State",
    pages: ["drivers", "career"],
    fields: { StaffID: { how: LINK }, Mentality: ["driver_profiles.mentality", "driver_snapshot_states.mentality"] },
  },
  {
    table: "Staff_PerformanceStats",
    pages: ["drivers", "teams", "market", "career"],
    fields: {
      StaffID: { to: ["driver_attributes.driver_id", "staff_attributes.staff_id"], how: LINK },
      StatID: { to: ["driver_attributes.attribute", "staff_attributes.attribute"], how: ENUM },
      Val: { to: ["driver_attributes.value", "staff_attributes.value", "driver_snapshot_states.attributes"], metrics: ["Mean of attributes", "Change between two states"], check: RANGE },
      Max: { to: ["driver_attributes.max", "staff_attributes.max", "driver_snapshot_states.attributes"], how: "stored, not presented as potential: its meaning is not proven" },
    },
  },
  { table: "Staff_Enum_PerformanceStatTypes", pages: ["drivers"], fields: { Value: { how: ENUM }, Name: { to: ["driver_attributes.attribute", "staff_attributes.attribute", "pit_crew_attributes.attribute"], how: ENUM } } },
  {
    table: "Staff_Contracts",
    pages: ["market", "drivers", "teams"],
    fields: {
      StaffID: { to: ["contracts.driver_id", "contracts.staff_id"], how: LINK, check: RANGE },
      ContractType: { how: "keeps current contracts only" },
      TeamID: { to: ["contracts.team_id", "driver_snapshot_states.team_id"], how: LINK, pages: ["career"] },
      PosInTeam: { to: ["contracts.position_in_team", "driver_snapshot_states.position_in_team"], how: "1 and 2 race seats, 3 reserve" },
      StartDay: { to: "contracts.start_date", how: DATE },
      EndSeason: { to: ["contracts.end_season", "driver_snapshot_states.contract_end_season"], metrics: ["Contracts that run out"] },
      Salary: { to: ["contracts.salary", "driver_snapshot_states.salary"], metrics: ["Salary per point"], check: RANGE },
      StartingBonus: "contracts.starting_bonus",
      RaceBonus: "contracts.race_bonus",
      RaceBonusTargetPos: "contracts.race_bonus_target_position",
    },
  },
  {
    table: "Staff_Driver_RaceRecordBeforeGameStart",
    pages: ["drivers"],
    fields: record("before_game", { StaffID: { to: "driver_career_records.driver_id", how: LINK }, Formula: "driver_career_records.series" }),
  },
  {
    table: "Staff_Driver_RaceRecordPerSeason",
    pages: ["drivers"],
    fields: record("season", { StaffID: { to: "driver_career_records.driver_id", how: LINK }, SeasonID: "driver_career_records.season", TeamID: { to: "driver_career_records.team_id", how: LINK } }),
  },
  {
    table: "Teams",
    pages: ["teams", "seasons"],
    fields: { TeamID: "teams.source_ref", TeamName: { to: "teams.name", how: "used when the name key is not readable" }, TeamNameLocKey: { to: "teams.name", how: "text key to name" }, CountryID: { to: "teams.nationality", how: ENUM }, SeasonsEnteredBeforeGameStart: { to: "past_team_totals.seasons_entered", pages: ["before", "teams"] }, Formula: { how: "keeps Formula 1 only" } },
  },
  { table: "Teams_Colours", pages: ["teams"], fields: { TeamID: { how: LINK }, ColourID: { how: "the first colour of a team is used" }, Colour: { to: "teams.color", how: "ARGB number to #RRGGBB", check: RANGE } } },
  { table: "Countries", pages: ["drivers", "races"], fields: { CountryID: { how: LINK }, EnumName: { to: ["drivers.nationality", "teams.nationality", "circuits.country", "races.country"], how: "code to country name" } } },
  {
    table: "Player",
    pages: ["overview", "teams"],
    fields: {
      TeamID: { to: ["source_snapshots.player_team_id", "career_snapshots.player_team_id"], how: LINK },
      FirstGameDay: { to: "data_sources.career_fingerprint", how: `${DATE}; what lies before is kept apart`, check: "Career recognised by its own identity, never by a team name" },
      UniqueSeed: { to: "data_sources.career_fingerprint", how: "part of the career's identity", check: "Career recognised by its own identity, never by a team name" },
    },
  },
  { table: "Player_State", pages: ["career", "overview"], check: HEADER_CHECK, fields: { Day: { to: ["source_snapshots.as_of_date", "career_snapshots.as_of_date"], how: DATE } } },
  {
    table: "Finance_TeamBalance",
    pages: ["finances", "teams", "career"],
    fields: { TeamID: { to: "team_finances.team_id", how: LINK }, Balance: { to: ["team_finances.balance", "team_snapshot_states.balance"], metrics: ["Change of balance and what the ledger explains"] } },
  },
  {
    table: "Finance_Transactions",
    pages: ["finances", "teams"],
    fields: {
      TeamID: { to: "finance_transactions.team_id", how: LINK },
      Day: { to: ["finance_transactions.txn_date", "career_snapshots.ledger_from"], how: DATE },
      Value: { to: ["finance_transactions.amount", "team_snapshot_states.ledger"], metrics: ["Income and spending by category", "Cost per point"] },
      TransactionType: { to: "finance_transactions.category", how: ENUM },
      AffectsCostCap: "finance_transactions.affects_cost_cap",
    },
  },
  { table: "Finance_Enum_TransactionType", pages: ["finances"], fields: { TransactionType: { how: ENUM }, Name: { to: "finance_transactions.category", how: ENUM } } },
  {
    table: "Finance_TeamBudget",
    pages: ["finances", "teams"],
    fields: {
      TeamID: { to: "team_budgets.team_id", how: LINK },
      SeasonID: "team_budgets.season",
      InitialBalance: { to: "team_budgets.opening_balance", metrics: ["Season budget of a constructor"] },
      TotalIncome: { to: "team_budgets.income", metrics: ["Season budget of a constructor"] },
      TotalSpending: { to: "team_budgets.spending", metrics: ["Season budget of a constructor"] },
    },
  },
  {
    table: "Finance_TeamBudget_SpendingBuckets",
    pages: ["finances", "teams"],
    fields: { TeamID: { how: LINK }, SeasonID: { how: LINK }, Category: { to: "team_budgets.categories", how: ENUM }, AllocatedAmount: { to: "team_budgets.categories", metrics: ["Used against planned"] }, UsedAmount: { to: "team_budgets.categories", metrics: ["Used against planned"] } },
  },
  { table: "Finance_Enum_BudgetCategory", pages: ["finances"], fields: { Value: { how: ENUM }, Name: { to: "team_budgets.categories", how: ENUM } } },
  {
    table: "Board_SeasonObjectives",
    pages: ["teams"],
    fields: { TeamID: { to: "team_objectives.team_id", how: LINK }, SeasonID: "team_objectives.season", TargetPos: { to: "team_objectives.target_position", metrics: ["Target against result"] }, State: { to: "team_objectives.outcome", how: ENUM } },
  },
  { table: "Board_Confidence", pages: ["teams"], fields: { Season: { to: "seasons.year", how: LINK }, Confidence: { to: "seasons.board_confidence", check: RANGE } } },
  {
    table: "Staff_PitCrew_PerformanceStats",
    pages: ["pitcrews"],
    fields: { TeamID: { to: "pit_crew_attributes.team_id", how: LINK }, StatID: { to: "pit_crew_attributes.attribute", how: ENUM }, Val: { to: "pit_crew_attributes.value", check: RANGE }, MonthStartVal: "pit_crew_attributes.month_start" },
  },
  {
    table: "Buildings_HQ",
    pages: ["facilities", "teams"],
    fields: { BuildingID: { how: LINK }, TeamID: { to: "team_facilities.team_id", how: LINK }, DegradationValue: { to: ["team_facilities.condition", "team_snapshot_states.facilities"], check: RANGE } },
  },
  {
    table: "Buildings",
    pages: ["facilities", "teams"],
    fields: { BuildingID: { how: LINK }, Type: { to: "team_facilities.facility", how: ENUM }, UpgradeLevel: { to: ["team_facilities.level", "facility_history.level", "team_snapshot_states.facilities"], metrics: ["Mean facility level", "Upgrades between two states"], check: RANGE } },
  },
  { table: "Building_Enum_Types", pages: ["facilities"], fields: { Type: { how: ENUM }, Name: { to: ["team_facilities.facility", "facility_history.facility"], how: ENUM } } },
  {
    table: "Buildings_HQ_History",
    pages: ["facilities", "teams"],
    fields: { BuildingID: { how: LINK }, Type: { to: "facility_history.facility", how: ENUM }, TeamID: { to: "facility_history.team_id", how: LINK }, DayConstructed: { to: "facility_history.completed_date", how: DATE } },
  },
  {
    table: "Parts_Designs",
    pages: ["development", "teams"],
    fields: {
      DesignID: "part_designs.source_ref",
      PartType: { to: "part_designs.part_type", how: ENUM },
      TeamID: { to: "part_designs.team_id", how: LINK },
      DesignNumber: "part_designs.design_number",
      DayCreated: { to: "part_designs.created_date", how: DATE },
      DayCompleted: { to: "part_designs.completed_date", how: DATE, metrics: ["Designs finished per part"] },
      DesignCost: { to: "part_designs.design_cost", metrics: ["Design spending"] },
      BuildCost: "part_designs.build_cost",
      DesignWork: { to: "part_designs.progress", how: "share of the work done" },
      DesignWorkMax: { to: "part_designs.progress", how: "share of the work done" },
    },
  },
  {
    table: "Parts_Designs_StatValues",
    pages: ["development", "teams"],
    fields: {
      DesignID: { to: "part_design_stats.design_id", how: LINK },
      PartStat: { to: "part_design_stats.stat", how: ENUM },
      Value: { to: "part_design_stats.value", metrics: ["Rank of a constructor per part value"] },
      UnitValue: "part_design_stats.unit_value",
    },
  },
  { table: "Parts_Enum_Type", pages: ["development"], fields: { Value: { how: ENUM }, Name: { to: ["part_designs.part_type", "car_parts.part_type", "team_expertise.part_type"], how: ENUM } } },
  { table: "Parts_Enum_Stats", pages: ["development"], fields: { Value: { how: ENUM }, Name: { to: ["part_design_stats.stat", "team_expertise.stat"], how: ENUM } } },
  {
    table: "Parts_CarLoadout",
    pages: ["reliability", "teams", "development"],
    fields: { TeamID: { to: "car_parts.team_id", how: LINK }, LoadoutID: "car_parts.car", PartType: { to: "car_parts.part_type", how: ENUM }, DesignID: { to: ["car_parts.design_id", "part_designs.fitted"], how: LINK }, ItemID: { how: LINK } },
  },
  { table: "Parts_Items", pages: ["reliability", "teams"], fields: { ItemID: { how: LINK }, Condition: { to: "car_parts.condition", metrics: ["Worst part of a car"] } } },
  { table: "Parts_Items_Faults", pages: ["reliability"], fields: { ItemID: { how: LINK }, FaultSeverity: { to: "car_parts.fault", how: `${ENUM}; the worst fault of an item` } } },
  {
    table: "Parts_PowertrainRaceHistoryData",
    pages: ["reliability"],
    fields: {
      TrackID: { to: "powertrain_usage.race_id", how: "track of the current season to its race" },
      TeamID: { to: "powertrain_usage.team_id", how: LINK },
      AssociatedCar: "powertrain_usage.car",
      EnginePartsUsed: { to: "powertrain_usage.engines", metrics: ["Units used against the limit"] },
      ERSPartsUsed: { to: "powertrain_usage.ers", metrics: ["Units used against the limit"] },
      GearboxPartsUsed: { to: "powertrain_usage.gearboxes", metrics: ["Units used against the limit"] },
    },
  },
  {
    table: "Parts_TeamExpertise",
    pages: ["development"],
    fields: { TeamID: { to: "team_expertise.team_id", how: LINK }, PartType: { to: "team_expertise.part_type", how: ENUM }, PartStat: { to: "team_expertise.stat", how: ENUM }, Expertise: { to: "team_expertise.value", metrics: ["Expertise gained this season"] }, SeasonStartExpertise: { to: "team_expertise.season_start", metrics: ["Expertise gained this season"] } },
  },
  {
    table: "Regulations_Enum_Changes",
    pages: ["overview", "reliability", "finances"],
    fields: { Name: { to: "seasons.rules", how: "rule name to a field" }, CurrentValue: { to: "seasons.rules", metrics: ["Points still available", "Units used against the limit"] } },
  },
  {
    table: "Regulations_NonTechnical_PointSchemes",
    pages: ["overview"],
    fields: { PointScheme: { how: "the scheme in force" }, RacePos: { how: LINK }, Points: { to: "seasons.rules", metrics: ["Points still available", "Title chances"], check: "Scale read from the save against the points of its results" } },
  },
];

/** The two career-record tables share their columns. */
function record(scope: string, own: Record<string, Field>): Record<string, Field> {
  const c = (name: string) => `driver_career_records.${name}`;
  return {
    ...own,
    TotalStarts: { to: c("starts"), check: RANGE },
    TotalWins: { to: c("wins"), check: RANGE },
    TotalPodiums: { to: c("podiums"), check: RANGE },
    TotalFinishes: c("finishes"),
    TotalPoles: { to: c("poles"), how: scope === "season" ? "shown only when the game's starts equal the imported races" : undefined },
    TotalPointsScored: c("points"),
    TotalPointsScoringFinishes: c("points_finishes"),
    TotalFastestLaps: c("fastest_laps"),
    TotalSprintWins: c("sprint_wins"),
    TotalChampionshipWins: c("championships"),
    BestChampionPlace: c("best_championship_position"),
    BestFinish: c("best_finish"),
    FirstRace: c("first_race_year"),
    FirstWin: c("first_win_year"),
  };
}

export const LINEAGE: Lineage[] = GROUPS.flatMap((g) =>
  Object.entries(g.fields).map(([column, f]): Lineage => {
    const d: Exclude<Field, string | string[]> = typeof f === "string" || Array.isArray(f) ? { to: f } : f;
    const stored = d.to == null ? [] : Array.isArray(d.to) ? d.to : [d.to];
    return {
      raw: `${g.table}.${column}`,
      stored,
      transform: d.how ?? (stored.length ? "stored as it is" : "read, not stored"),
      metrics: d.metrics ?? [],
      pages: [...new Set([...(d.pages ?? []), ...(stored.length || g.check ? g.pages : [])])],
      check: d.check ?? g.check,
    };
  }),
);

const byRaw = new Map(LINEAGE.map((l) => [l.raw, l]));
export function lineageOf(table: string, column: string): Lineage | undefined {
  return byRaw.get(`${table}.${column}`);
}
export function tablesRead(): Set<string> {
  return new Set(GROUPS.map((g) => g.table));
}

/** Why a table with usable content is not imported: looked at and left out on purpose. */
export const NOT_IMPORTED: Record<string, string> = {
  Races_Strategies: "Example strategies of the 2021 season that ship with the game, not what happened in the career.",
  Races_TeamPerformance: "Ships with the game and is the same in every save.",
  Races_FeatureRaceResults: "Formula 2 and Formula 3 only.",
  Player: "Holds the name and logos the player typed. Only the team, the first day and the career number are read.",
  Mail_Inbox: "In-game mail; its text can contain the player's name.",
  Mail_Inbox_Sections: "In-game mail; its text can contain the player's name.",
  Custom_News_State: "Text written by an external save tool.",
  Custom_Save_Config: "Settings of an external save tool.",
  Races_PitCrewStandings: "Fusion adds up the pit crew points of the races instead.",
  Staff_Contracts_View: "Repeats Staff_Contracts and Staff_BasicData.",
  Staff_DriverData_View: "Repeats Staff_DriverData and Staff_BasicData.",
  Parts_DesignHistoryData: "Its race wins and podiums did not agree with the results.",
};
