/**
 * BELACIK.COM Fusion relational schema (PostgreSQL, Drizzle ORM).
 *
 * Design rules (see docs/DATABASE_DESIGN.md):
 * - Every data source belongs to one workspace: the private space of one visitor, opened by a secret
 *   link. Workspaces never see each other's data; every read is filtered by the current workspace.
 * - Every entity belongs to exactly one data source (a game career, a dataset, or the dev fixture).
 *   Two careers of the same game are separate universes and never share rows.
 * - Source-specific identifiers live in `source_ref` columns, unique per source. Internal ids are
 *   surrogate keys, so nothing is hard-wired to one game's ids.
 * - Results store the team the driver represented in that session, so a mid-season transfer never
 *   rewrites history.
 * - Standings are derived from results, not stored, so they cannot drift from the underlying data.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const sourceKind = pgEnum("source_kind", ["game_save", "dataset", "dev_fixture"]);
export const importStatus = pgEnum("import_status", ["running", "succeeded", "failed", "duplicate"]);
export const sessionType = pgEnum("session_type", ["race", "sprint"]);
export const resultStatus = pgEnum("result_status", ["finished", "dnf", "dsq", "dns"]);
export const seasonStatus = pgEnum("season_status", ["in_progress", "completed", "unknown"]);

/**
 * A private space for one visitor's imports. `publicId` is the secret in the visitor's link and
 * cookie (128 random bits); there are no accounts. Workspaces unused for a retention period are
 * deleted (see src/lib/workspace.ts).
 */
export const workspaces = pgTable(
  "workspaces",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("workspaces_last_seen_idx").on(t.lastSeenAt)],
);

export const dataSources = pgTable(
  "data_sources",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    /** Game or dataset identifier, e.g. "f1m24". */
    game: text("game").notNull(),
    kind: sourceKind("kind").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("data_sources_workspace_slug_uq").on(t.workspaceId, t.slug)],
);

export const imports = pgTable(
  "imports",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").references(() => dataSources.id, { onDelete: "set null" }),
    adapter: text("adapter").notNull(),
    filename: text("filename").notNull(),
    fileSha256: text("file_sha256").notNull(),
    fileBytes: integer("file_bytes").notNull(),
    status: importStatus("status").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    recordsExtracted: integer("records_extracted").notNull().default(0),
    recordsInserted: integer("records_inserted").notNull().default(0),
    recordsUpdated: integer("records_updated").notNull().default(0),
    recordsSkipped: integer("records_skipped").notNull().default(0),
    /** Per-entity counts and warnings, shown in the import summary. */
    summary: jsonb("summary").$type<ImportSummaryJson>(),
    error: text("error"),
  },
  (t) => [
    index("imports_workspace_sha_idx").on(t.workspaceId, t.fileSha256),
    index("imports_workspace_started_idx").on(t.workspaceId, t.startedAt),
  ],
);

export type ImportSummaryJson = {
  entities: Record<string, { extracted: number; inserted: number; updated: number; skipped: number }>;
  warnings: string[];
};

export const drivers = pgTable(
  "drivers",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    abbreviation: text("abbreviation"),
    nationality: text("nationality"),
    dateOfBirth: date("date_of_birth"),
    racingNumber: integer("racing_number"),
  },
  (t) => [
    uniqueIndex("drivers_source_ref_uq").on(t.sourceId, t.sourceRef),
    index("drivers_name_idx").on(t.lastName, t.firstName),
  ],
);

export const teams = pgTable(
  "teams",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    name: text("name").notNull(),
    nationality: text("nationality"),
    /** Display colour as #RRGGBB; null falls back to the neutral series palette. */
    color: text("color"),
  },
  (t) => [
    uniqueIndex("teams_source_ref_uq").on(t.sourceId, t.sourceRef),
    check("teams_color_hex", sql`${t.color} IS NULL OR ${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
  ],
);

export const circuits = pgTable(
  "circuits",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    name: text("name").notNull(),
    country: text("country"),
  },
  (t) => [uniqueIndex("circuits_source_ref_uq").on(t.sourceId, t.sourceRef)],
);

export const seasons = pgTable(
  "seasons",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    status: seasonStatus("status").notNull().default("unknown"),
    lastImportId: integer("last_import_id").references(() => imports.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("seasons_source_year_uq").on(t.sourceId, t.year),
    check("seasons_year_range", sql`${t.year} BETWEEN 1950 AND 2100`),
  ],
);

export const races = pgTable(
  "races",
  {
    id: serial("id").primaryKey(),
    seasonId: integer("season_id").notNull().references(() => seasons.id, { onDelete: "cascade" }),
    circuitId: integer("circuit_id").references(() => circuits.id, { onDelete: "set null" }),
    sourceRef: text("source_ref").notNull(),
    round: integer("round").notNull(),
    name: text("name").notNull(),
    country: text("country"),
    raceDate: date("race_date"),
    hasSprint: boolean("has_sprint").notNull().default(false),
    completed: boolean("completed").notNull().default(false),
  },
  (t) => [
    uniqueIndex("races_season_round_uq").on(t.seasonId, t.round),
    uniqueIndex("races_season_ref_uq").on(t.seasonId, t.sourceRef),
    check("races_round_positive", sql`${t.round} > 0`),
  ],
);

// Results reference drivers/teams with RESTRICT: a driver or team that still has results cannot be
// deleted. Removing a whole data source goes through deleteSource() (src/ingestion/sources.ts),
// which deletes seasons (cascading to races and results) before the source itself.
export const raceResults = pgTable(
  "race_results",
  {
    id: serial("id").primaryKey(),
    raceId: integer("race_id").notNull().references(() => races.id, { onDelete: "cascade" }),
    session: sessionType("session").notNull(),
    driverId: integer("driver_id").notNull().references(() => drivers.id, { onDelete: "restrict" }),
    /** Team the driver represented in THIS session (historical affiliation). */
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "restrict" }),
    gridPosition: integer("grid_position"),
    /** Classified finishing position; null when not classified. */
    finishPosition: integer("finish_position"),
    status: resultStatus("status").notNull(),
    points: numeric("points", { precision: 5, scale: 1, mode: "number" }).notNull().default(0),
    lapsCompleted: integer("laps_completed"),
    fastestLap: boolean("fastest_lap").notNull().default(false),
  },
  (t) => [
    uniqueIndex("race_results_race_session_driver_uq").on(t.raceId, t.session, t.driverId),
    index("race_results_driver_idx").on(t.driverId),
    index("race_results_team_idx").on(t.teamId),
    check("race_results_points_nonneg", sql`${t.points} >= 0`),
    check("race_results_grid_positive", sql`${t.gridPosition} IS NULL OR ${t.gridPosition} > 0`),
    check(
      "race_results_finish_consistent",
      sql`(${t.status} = 'finished' AND ${t.finishPosition} > 0) OR (${t.status} <> 'finished' AND ${t.finishPosition} IS NULL)`,
    ),
  ],
);

export const qualifyingResults = pgTable(
  "qualifying_results",
  {
    id: serial("id").primaryKey(),
    raceId: integer("race_id").notNull().references(() => races.id, { onDelete: "cascade" }),
    driverId: integer("driver_id").notNull().references(() => drivers.id, { onDelete: "restrict" }),
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    bestLapMs: integer("best_lap_ms"),
  },
  (t) => [
    uniqueIndex("qualifying_race_driver_uq").on(t.raceId, t.driverId),
    check("qualifying_position_positive", sql`${t.position} > 0`),
    check("qualifying_lap_positive", sql`${t.bestLapMs} IS NULL OR ${t.bestLapMs} > 0`),
  ],
);

// ------------------------------------------------------------------------------------------------
// Extended save data (F1 Manager 24). Two kinds:
// - Snapshot data that describes the save at its current in-game date (ratings, contracts, staff,
//   finances, facilities, car parts). It is REPLACED on every import of the source, because the
//   game itself overwrites it (a contract that ended is gone, a facility upgrade replaces the level).
// - Session detail of completed races (practice, pit stops), keyed like results.
// Every table carries source_id so it is scoped like the core tables and cascades with its source.
// ------------------------------------------------------------------------------------------------

export const staffRole = pgEnum("staff_role", ["technical_chief", "race_engineer", "head_of_aerodynamics", "sporting_director"]);
export const careerRecordScope = pgEnum("career_record_scope", ["before_game", "season"]);

/** Snapshot facts of a source as a whole. */
export const sourceSnapshots = pgTable("source_snapshots", {
  sourceId: integer("source_id")
    .primaryKey()
    .references(() => dataSources.id, { onDelete: "cascade" }),
  asOfDate: date("as_of_date"),
  playerTeamId: integer("player_team_id").references(() => teams.id, { onDelete: "set null" }),
});

export const driverProfiles = pgTable(
  "driver_profiles",
  {
    driverId: integer("driver_id")
      .primaryKey()
      .references(() => drivers.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    marketability: integer("marketability"),
    aggression: integer("aggression"),
    improvability: integer("improvability"),
    retirementAge: integer("retirement_age"),
    retired: boolean("retired"),
    superLicence: boolean("super_licence"),
  },
  (t) => [
    check("driver_profiles_marketability", sql`${t.marketability} IS NULL OR ${t.marketability} BETWEEN 0 AND 100`),
    check("driver_profiles_aggression", sql`${t.aggression} IS NULL OR ${t.aggression} BETWEEN 0 AND 100`),
  ],
);

/** One row per driver and attribute (long format: the attribute set differs by game and role). */
export const driverAttributes = pgTable(
  "driver_attributes",
  {
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    attribute: text("attribute").notNull(),
    value: integer("value").notNull(),
    max: integer("max"),
  },
  (t) => [
    primaryKey({ columns: [t.driverId, t.attribute] }),
    check("driver_attributes_value_range", sql`${t.value} BETWEEN 0 AND 1000`),
  ],
);

export const staffMembers = pgTable(
  "staff_members",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    role: staffRole("role").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    nationality: text("nationality"),
    dateOfBirth: date("date_of_birth"),
  },
  (t) => [uniqueIndex("staff_members_source_ref_uq").on(t.sourceId, t.sourceRef)],
);

export const staffAttributes = pgTable(
  "staff_attributes",
  {
    staffId: integer("staff_id")
      .notNull()
      .references(() => staffMembers.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    attribute: text("attribute").notNull(),
    value: integer("value").notNull(),
    max: integer("max"),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.attribute] }), check("staff_attributes_value_range", sql`${t.value} BETWEEN 0 AND 1000`)],
);

/** Current contracts. Exclusive arc: a contract belongs to exactly one driver OR one staff member. */
export const contracts = pgTable(
  "contracts",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    driverId: integer("driver_id").references(() => drivers.id, { onDelete: "cascade" }),
    staffId: integer("staff_id").references(() => staffMembers.id, { onDelete: "cascade" }),
    positionInTeam: integer("position_in_team").notNull(),
    startDate: date("start_date"),
    endSeason: integer("end_season"),
    salary: bigint("salary", { mode: "number" }),
    startingBonus: bigint("starting_bonus", { mode: "number" }),
    raceBonus: bigint("race_bonus", { mode: "number" }),
    raceBonusTargetPosition: integer("race_bonus_target_position"),
  },
  (t) => [
    check("contracts_one_holder", sql`num_nonnulls(${t.driverId}, ${t.staffId}) = 1`),
    uniqueIndex("contracts_driver_uq").on(t.driverId).where(sql`${t.driverId} IS NOT NULL`),
    uniqueIndex("contracts_staff_uq").on(t.staffId).where(sql`${t.staffId} IS NOT NULL`),
    index("contracts_team_idx").on(t.teamId),
    check("contracts_salary_nonneg", sql`${t.salary} IS NULL OR ${t.salary} >= 0`),
  ],
);

/**
 * Career statistics as the game records them. 'before_game' = the driver's real-world history up
 * to the game's start (one row per series); 'season' = the game's own per-season record.
 */
export const driverCareerRecords = pgTable(
  "driver_career_records",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    scope: careerRecordScope("scope").notNull(),
    series: integer("series").notNull(),
    season: integer("season"),
    teamId: integer("team_id").references(() => teams.id, { onDelete: "set null" }),
    starts: integer("starts").notNull(),
    finishes: integer("finishes"),
    wins: integer("wins").notNull(),
    podiums: integer("podiums").notNull(),
    poles: integer("poles"),
    points: numeric("points", { precision: 8, scale: 1, mode: "number" }).notNull(),
    pointsFinishes: integer("points_finishes"),
    fastestLaps: integer("fastest_laps"),
    sprintWins: integer("sprint_wins"),
    championships: integer("championships"),
    bestChampionshipPosition: integer("best_championship_position"),
    bestFinish: integer("best_finish"),
    firstRaceYear: integer("first_race_year"),
    firstWinYear: integer("first_win_year"),
  },
  (t) => [
    uniqueIndex("career_records_before_uq").on(t.driverId, t.series).where(sql`${t.scope} = 'before_game'`),
    uniqueIndex("career_records_season_uq").on(t.driverId, t.series, t.season, t.teamId).where(sql`${t.scope} = 'season'`),
    check("career_records_season_scope", sql`(${t.scope} = 'season') = (${t.season} IS NOT NULL)`),
    check("career_records_series", sql`${t.series} BETWEEN 1 AND 3`),
    check("career_records_counts", sql`${t.wins} <= ${t.starts} AND ${t.podiums} <= ${t.starts}`),
  ],
);

export const practiceResults = pgTable(
  "practice_results",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    raceId: integer("race_id")
      .notNull()
      .references(() => races.id, { onDelete: "cascade" }),
    session: integer("session").notNull(),
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    bestLapMs: integer("best_lap_ms"),
    laps: integer("laps"),
    timeOnTrackS: numeric("time_on_track_s", { precision: 9, scale: 1, mode: "number" }),
  },
  (t) => [
    uniqueIndex("practice_race_session_driver_uq").on(t.raceId, t.session, t.driverId),
    check("practice_session_range", sql`${t.session} BETWEEN 1 AND 3`),
    check("practice_lap_positive", sql`${t.bestLapMs} IS NULL OR ${t.bestLapMs} > 0`),
  ],
);

export const pitStops = pgTable(
  "pit_stops",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    raceId: integer("race_id")
      .notNull()
      .references(() => races.id, { onDelete: "cascade" }),
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    stop: integer("stop").notNull(),
    lap: integer("lap"),
    /** Stationary time: the sum of the stage durations. */
    durationMs: integer("duration_ms").notNull(),
    incidentDelayMs: integer("incident_delay_ms").notNull().default(0),
  },
  (t) => [
    uniqueIndex("pit_stops_race_driver_stop_uq").on(t.raceId, t.driverId, t.stop),
    index("pit_stops_team_idx").on(t.teamId),
    check("pit_stops_duration_nonneg", sql`${t.durationMs} >= 0 AND ${t.incidentDelayMs} >= 0`),
  ],
);

export const pitStopStages = pgTable(
  "pit_stop_stages",
  {
    pitStopId: integer("pit_stop_id")
      .notNull()
      .references(() => pitStops.id, { onDelete: "cascade" }),
    stage: text("stage").notNull(),
    durationMs: integer("duration_ms").notNull(),
  },
  (t) => [primaryKey({ columns: [t.pitStopId, t.stage] }), check("pit_stop_stages_nonneg", sql`${t.durationMs} >= 0`)],
);

/** The game's per-race fastest pit stop award (points count towards its pit crew championship). */
export const pitStopAwards = pgTable(
  "pit_stop_awards",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    raceId: integer("race_id")
      .notNull()
      .references(() => races.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    driverId: integer("driver_id").references(() => drivers.id, { onDelete: "set null" }),
    position: integer("position").notNull(),
    timeMs: integer("time_ms"),
    points: numeric("points", { precision: 5, scale: 1, mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("pit_stop_awards_race_position_uq").on(t.raceId, t.position), check("pit_stop_awards_points", sql`${t.points} >= 0`)],
);

export const teamFinances = pgTable("team_finances", {
  teamId: integer("team_id")
    .primaryKey()
    .references(() => teams.id, { onDelete: "cascade" }),
  sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
  balance: bigint("balance", { mode: "number" }).notNull(),
});

export const financeTransactions = pgTable(
  "finance_transactions",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    txnDate: date("txn_date").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    category: text("category").notNull(),
    affectsCostCap: boolean("affects_cost_cap"),
  },
  (t) => [index("finance_transactions_team_date_idx").on(t.teamId, t.txnDate)],
);

export const teamFacilities = pgTable(
  "team_facilities",
  {
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    facility: text("facility").notNull(),
    level: integer("level").notNull(),
    condition: numeric("condition", { precision: 4, scale: 3, mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.teamId, t.facility] }),
    check("team_facilities_level", sql`${t.level} BETWEEN 0 AND 20`),
    check("team_facilities_condition", sql`${t.condition} IS NULL OR ${t.condition} BETWEEN 0 AND 1`),
  ],
);

export const partDesigns = pgTable(
  "part_designs",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    partType: text("part_type").notNull(),
    designNumber: integer("design_number").notNull(),
    createdDate: date("created_date"),
    completedDate: date("completed_date"),
    designCost: bigint("design_cost", { mode: "number" }),
    buildCost: bigint("build_cost", { mode: "number" }),
    /** Number of the team's cars this design is fitted to in the save (0–2). */
    fitted: integer("fitted").notNull().default(0),
  },
  (t) => [uniqueIndex("part_designs_source_ref_uq").on(t.sourceId, t.sourceRef), index("part_designs_team_idx").on(t.teamId, t.partType)],
);

export const partDesignStats = pgTable(
  "part_design_stats",
  {
    designId: integer("design_id")
      .notNull()
      .references(() => partDesigns.id, { onDelete: "cascade" }),
    stat: text("stat").notNull(),
    value: doublePrecision("value").notNull(),
    unitValue: doublePrecision("unit_value"),
  },
  (t) => [primaryKey({ columns: [t.designId, t.stat] })],
);
