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
  type AnyPgColumn,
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
    /** CareerID (GUID, 32 hex digits) from the save's metadata block. Null: legacy source, or a bare SQLite file. */
    careerGuid: text("career_guid"),
    /** "<Player.UniqueSeed>:<Player.FirstGameDay>": weaker identity, the only one a bare SQLite file has. */
    careerFingerprint: text("career_fingerprint"),
    /** 0 = main timeline; 1, 2, … = timelines of the same career whose results contradict it (reloaded save). */
    branch: integer("branch").notNull().default(0),
    parentSourceId: integer("parent_source_id").references((): AnyPgColumn => dataSources.id, { onDelete: "set null" }),
    /** Date of the first race whose result differs from the parent timeline. */
    branchedAt: date("branched_at"),
  },
  (t) => [
    uniqueIndex("data_sources_workspace_slug_uq").on(t.workspaceId, t.slug),
    uniqueIndex("data_sources_career_uq").on(t.workspaceId, t.careerGuid, t.branch).where(sql`${t.careerGuid} IS NOT NULL`),
    index("data_sources_fingerprint_idx").on(t.workspaceId, t.careerFingerprint),
    index("data_sources_parent_idx").on(t.parentSourceId),
    check("data_sources_guid_format", sql`${t.careerGuid} IS NULL OR ${t.careerGuid} ~ '^[0-9A-F]{32}$'`),
    check("data_sources_branch", sql`${t.branch} >= 0`),
  ],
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
    /** Version of the adapter's extraction. A file counts as a duplicate only for the same or a newer version. */
    adapterVersion: integer("adapter_version").notNull().default(1),
  },
  (t) => [
    index("imports_source_idx").on(t.sourceId),
    index("imports_workspace_sha_idx").on(t.workspaceId, t.fileSha256),
    index("imports_workspace_started_idx").on(t.workspaceId, t.startedAt),
  ],
);

export type ImportSummaryJson = {
  entities: Record<string, { extracted: number; inserted: number; updated: number; skipped: number }>;
  warnings: string[];
  /** Reading report of the file; absent on imports made before version 2 of the adapter. */
  report?: ImportReport;
};

export type SeasonRulesJson = {
  racePoints: number[];
  sprintPoints: number[];
  /** True when the sprint scale was not seen in results and the usual 8-7-6-5-4-3-2-1 was taken. */
  sprintAssumed: boolean;
  fastestLapPoint: boolean;
  polePoint: boolean;
  doubleLastRace: boolean;
  spendingCap: number | null;
  engineLimit: number | null;
  ersLimit: number | null;
  gearboxLimit: number | null;
};

export type ImportReport = {
  gameVersion: string | null;
  /** The save's own marker that a tool changed it; null when the file does not say. */
  editedByTool: boolean | null;
  durationMs: number | null;
  states: { asOfDate: string; season: number; completedRounds: number; primary: boolean; note?: string }[];
  tables: { total: number; empty: number; read: number; unknown: string[] };
  columns: { total: number; unknown: string[] };
  /** Tables and columns the adapter looks for that this file does not have. */
  missing: string[];
  checks: { label: string; passed: boolean; detail: string }[];
  /** How the file was matched to a career. */
  match?: "new" | "same" | "adopted" | "timeline" | "apart" | "separate" | "replaced";
  /** Name of the career that this file took the place of. */
  replaced?: string;
  /** True when the file is older than the career's newest state and only filled gaps. */
  older?: boolean;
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
    raceLaps: integer("race_laps"),
    lengthKm: numeric("length_km", { precision: 6, scale: 3, mode: "number" }),
    /** The game's circuit type: balanced, downforce or power. */
    layout: text("layout"),
    /** Race lap record as the game keeps it; updated during a career. */
    lapRecordMs: integer("lap_record_ms"),
    lapRecordYear: integer("lap_record_year"),
    /** Year of the first grand prix held there, as the game states it. */
    firstRaceYear: integer("first_race_year"),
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
    /** Sporting rules read from a save dated in this season. Null when no such save was imported. */
    rules: jsonb("rules").$type<SeasonRulesJson>(),
    /** The board's confidence in the player, 0-100; the last value of the season for past seasons. */
    boardConfidence: integer("board_confidence"),
  },
  (t) => [
    check("seasons_board_confidence", sql`${t.boardConfidence} IS NULL OR ${t.boardConfidence} BETWEEN 0 AND 100`),
    uniqueIndex("seasons_source_year_uq").on(t.sourceId, t.year),
    check("seasons_year_range", sql`${t.year} BETWEEN 1950 AND 2100`),
    index("seasons_last_import_idx").on(t.lastImportId),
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
    /** Air temperature in °C and a rain flag per session, completed races only. */
    practiceTempC: numeric("practice_temp_c", { precision: 4, scale: 1, mode: "number" }),
    qualifyingTempC: numeric("qualifying_temp_c", { precision: 4, scale: 1, mode: "number" }),
    raceTempC: numeric("race_temp_c", { precision: 4, scale: 1, mode: "number" }),
    practiceRain: boolean("practice_rain"),
    qualifyingRain: boolean("qualifying_rain"),
    raceRain: boolean("race_rain"),
    safetyCars: integer("safety_cars"),
    virtualSafetyCars: integer("virtual_safety_cars"),
  },
  (t) => [
    uniqueIndex("races_season_round_uq").on(t.seasonId, t.round),
    uniqueIndex("races_season_ref_uq").on(t.seasonId, t.sourceRef),
    check("races_round_positive", sql`${t.round} > 0`),
    index("races_circuit_idx").on(t.circuitId),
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
    /** The driver's own elapsed time at the flag or at retirement, over the laps completed. */
    totalTimeMs: integer("total_time_ms"),
    bestLapMs: integer("best_lap_ms"),
    overtakesWon: integer("overtakes_won"),
    overtakesLost: integer("overtakes_lost"),
    defencesWon: integer("defences_won"),
    defencesLost: integer("defences_lost"),
    /** The game's verdict: 0 disappointing, 1 good, 2 impressive, 3 exceptional. */
    performance: integer("performance"),
    /** Finishing position the driver's race sponsor asked for, at the difficulty that was chosen. Main race only. */
    targetPosition: integer("target_position"),
    /** Chosen difficulty: hard, medium or easy. */
    targetLevel: text("target_level"),
    /** The game's own outcome of that target. */
    targetMet: boolean("target_met"),
  },
  (t) => [
    uniqueIndex("race_results_race_session_driver_uq").on(t.raceId, t.session, t.driverId),
    index("race_results_driver_idx").on(t.driverId),
    index("race_results_team_idx").on(t.teamId),
    check("race_results_points_nonneg", sql`${t.points} >= 0`),
    check("race_results_grid_positive", sql`${t.gridPosition} IS NULL OR ${t.gridPosition} > 0`),
    check("race_results_target", sql`${t.targetPosition} IS NULL OR ${t.targetPosition} BETWEEN 1 AND 100`),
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
    index("qualifying_driver_idx").on(t.driverId),
    index("qualifying_team_idx").on(t.teamId),
  ],
);

/** Every timed lap by qualifying stage (Q1, Q2, Q3) and by sprint shootout stage. */
export const qualifyingStages = pgTable(
  "qualifying_stages",
  {
    raceId: integer("race_id").notNull().references(() => races.id, { onDelete: "cascade" }),
    driverId: integer("driver_id").notNull().references(() => drivers.id, { onDelete: "restrict" }),
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "restrict" }),
    shootout: boolean("shootout").notNull(),
    stage: integer("stage").notNull(),
    position: integer("position").notNull(),
    lapMs: integer("lap_ms"),
    laps: integer("laps"),
  },
  (t) => [
    primaryKey({ columns: [t.raceId, t.shootout, t.stage, t.driverId] }),
    index("qualifying_stages_driver_idx").on(t.driverId),
    index("qualifying_stages_team_idx").on(t.teamId),
    check("qualifying_stages_stage", sql`${t.stage} BETWEEN 1 AND 3`),
    check("qualifying_stages_lap_positive", sql`${t.lapMs} IS NULL OR ${t.lapMs} > 0`),
  ],
);

// ------------------------------------------------------------------------------------------------
// Extended save data (F1 Manager 24). Three kinds (rules in ingestion/persist-extras.ts, docs/SNAPSHOTS.md):
// - the present state (ratings, contracts, staff, balances, facilities, fitted parts): replaced by the newest
//   state only; every state is also kept as a career snapshot;
// - session detail of races (practice, pit stops, power units): kept after the game has deleted it;
// - dated records (transactions, part designs, budgets, objectives): a file decides for the period it covers.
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
  /** The dated state the current-state tables hold (the head). Null until the source is imported again. */
  snapshotId: integer("snapshot_id").references((): AnyPgColumn => careerSnapshots.id, { onDelete: "set null" }),
}, (t) => [index("source_snapshots_player_team_idx").on(t.playerTeamId), index("source_snapshots_snapshot_idx").on(t.snapshotId)]);

/** One dated state of a career. A save holds several: the current one and the game's own backups. */
export const careerSnapshots = pgTable(
  "career_snapshots",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    /** Import that last wrote this state. */
    importId: integer("import_id").references(() => imports.id, { onDelete: "set null" }),
    asOfDate: date("as_of_date").notNull(),
    season: integer("season").notNull(),
    /** F1 races of `season` with results in this state: orders two states of the same day. */
    completedRounds: integer("completed_rounds").notNull(),
    playerTeamId: integer("player_team_id").references(() => teams.id, { onDelete: "set null" }),
    /** First day of the ledger in this state; the game restarts it every year. */
    ledgerFrom: date("ledger_from"),
    /** False: the state came from a backup embedded in a save, not from its current state. */
    primaryState: boolean("primary_state").notNull(),
    /** MD5 of the embedded SQLite database, as the save's own metadata records it. Informational. */
    databaseMd5: text("database_md5"),
    /** { "<table>": [rowCount, hash] } for change detection between two states. */
    tableHashes: jsonb("table_hashes").$type<Record<string, [number, string]>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("career_snapshots_state_uq").on(t.sourceId, t.asOfDate, t.completedRounds),
    index("career_snapshots_import_idx").on(t.importId),
    index("career_snapshots_player_team_idx").on(t.playerTeamId),
    check("career_snapshots_rounds", sql`${t.completedRounds} BETWEEN 0 AND 60`),
  ],
);

export const driverSnapshotStates = pgTable(
  "driver_snapshot_states",
  {
    snapshotId: integer("snapshot_id").notNull().references(() => careerSnapshots.id, { onDelete: "cascade" }),
    driverId: integer("driver_id").notNull().references(() => drivers.id, { onDelete: "cascade" }),
    /** Contract at that date; all null = no F1 contract. */
    teamId: integer("team_id").references(() => teams.id, { onDelete: "set null" }),
    positionInTeam: integer("position_in_team"),
    contractEndSeason: integer("contract_end_season"),
    salary: bigint("salary", { mode: "number" }),
    mentality: integer("mentality"),
    marketability: integer("marketability"),
    aggression: integer("aggression"),
    improvability: integer("improvability"),
    retirementAge: integer("retirement_age"),
    retired: boolean("retired"),
    superLicence: boolean("super_licence"),
    /** { "<attribute>": [value, max] }; the attribute set differs by game. */
    attributes: jsonb("attributes").$type<Record<string, [number, number | null]>>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.snapshotId, t.driverId] }),
    index("driver_snapshot_states_driver_idx").on(t.driverId),
    index("driver_snapshot_states_team_idx").on(t.teamId),
    check("driver_snapshot_states_attributes", sql`jsonb_typeof(${t.attributes}) = 'object'`),
  ],
);

export const teamSnapshotStates = pgTable(
  "team_snapshot_states",
  {
    snapshotId: integer("snapshot_id").notNull().references(() => careerSnapshots.id, { onDelete: "cascade" }),
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    balance: bigint("balance", { mode: "number" }),
    /** Cash booked in this state's own ledger since career_snapshots.ledger_from. */
    ledger: bigint("ledger", { mode: "number" }),
    /** { "<facility>": [level, condition] } */
    facilities: jsonb("facilities").$type<Record<string, [number, number | null]>>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.snapshotId, t.teamId] }),
    index("team_snapshot_states_team_idx").on(t.teamId),
    check("team_snapshot_states_facilities", sql`jsonb_typeof(${t.facilities}) = 'object'`),
  ],
);

/** Description of the primary database of an import: tables, columns, counts, numeric ranges. No text values. */
export const importProfiles = pgTable("import_profiles", {
  importId: integer("import_id").primaryKey().references(() => imports.id, { onDelete: "cascade" }),
  /** FNV-1a of table names, column names and types: equal = same save schema. */
  schemaHash: text("schema_hash").notNull(),
  tableCount: integer("table_count").notNull(),
  columnCount: integer("column_count").notNull(),
  /** [[table, rows, hash, [[column, type, pk, nonNull, distinct, min, max], …]], …] */
  profile: jsonb("profile").notNull(),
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
    /** 0-100; the game groups it into five moods. */
    mentality: integer("mentality"),
  },
  (t) => [
    check("driver_profiles_marketability", sql`${t.marketability} IS NULL OR ${t.marketability} BETWEEN 0 AND 100`),
    check("driver_profiles_aggression", sql`${t.aggression} IS NULL OR ${t.aggression} BETWEEN 0 AND 100`),
    index("driver_profiles_source_idx").on(t.sourceId),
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
    index("driver_attributes_source_idx").on(t.sourceId),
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
  (t) => [
    primaryKey({ columns: [t.staffId, t.attribute] }),
    check("staff_attributes_value_range", sql`${t.value} BETWEEN 0 AND 1000`),
    index("staff_attributes_source_idx").on(t.sourceId),
  ],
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
    index("contracts_source_idx").on(t.sourceId),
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
    index("career_records_driver_idx").on(t.driverId),
    index("career_records_source_idx").on(t.sourceId),
    index("career_records_team_idx").on(t.teamId),
  ],
);

/* ---------------------------------------------------------------- before the career
 * What the save holds from the seasons before the career began. Kept apart from seasons, races and results on purpose, so
 * that no total, average or comparison of the career can take it in by accident. People of that time need not be part of
 * the career: every row has its own name and points to a driver of the career only when there is one. */

/** Final championship tables of the seasons before the career. */
export const pastStandings = pgTable(
  "past_standings",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    /** "driver" or "constructor" */
    championship: text("championship").notNull(),
    sourceRef: text("source_ref").notNull(),
    name: text("name").notNull(),
    driverId: integer("driver_id").references(() => drivers.id, { onDelete: "set null" }),
    teamId: integer("team_id").references(() => teams.id, { onDelete: "set null" }),
    position: integer("position").notNull(),
    points: numeric("points", { precision: 8, scale: 1, mode: "number" }).notNull(),
    /** Engine supplier of a constructor in that season. */
    engine: text("engine"),
  },
  (t) => [
    uniqueIndex("past_standings_uq").on(t.sourceId, t.season, t.championship, t.sourceRef),
    check("past_standings_championship", sql`${t.championship} IN ('driver', 'constructor')`),
    check("past_standings_position", sql`${t.position} > 0`),
    index("past_standings_driver_idx").on(t.driverId),
    index("past_standings_team_idx").on(t.teamId),
  ],
);

export const pastRaces = pgTable(
  "past_races",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    season: integer("season").notNull(),
    name: text("name").notNull(),
    raceDate: date("race_date", { mode: "string" }),
    circuitId: integer("circuit_id").references(() => circuits.id, { onDelete: "set null" }),
  },
  (t) => [uniqueIndex("past_races_uq").on(t.sourceId, t.season, t.sourceRef), index("past_races_circuit_idx").on(t.circuitId)],
);

export const pastResults = pgTable(
  "past_results",
  {
    id: serial("id").primaryKey(),
    raceId: integer("race_id").notNull().references(() => pastRaces.id, { onDelete: "cascade" }),
    sourceRef: text("source_ref").notNull(),
    name: text("name").notNull(),
    driverId: integer("driver_id").references(() => drivers.id, { onDelete: "set null" }),
    /** Null when the save contradicts itself about the teams of the race. */
    teamId: integer("team_id").references(() => teams.id, { onDelete: "set null" }),
    position: integer("position").notNull(),
    grid: integer("grid"),
    /** Null when the save holds no usable points for the race. */
    points: numeric("points", { precision: 6, scale: 1, mode: "number" }),
    retired: boolean("retired").notNull(),
  },
  (t) => [uniqueIndex("past_results_uq").on(t.raceId, t.sourceRef), index("past_results_driver_idx").on(t.driverId), index("past_results_team_idx").on(t.teamId)],
);

/** Totals of a constructor up to the game's start, as the game counts them. */
export const pastTeamTotals = pgTable(
  "past_team_totals",
  {
    teamId: integer("team_id").primaryKey().references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    seasonsEntered: integer("seasons_entered"),
    starts: integer("starts"),
    wins: integer("wins"),
    podiums: integer("podiums"),
    poles: integer("poles"),
    fastestLaps: integer("fastest_laps"),
    points: integer("points"),
    driverTitles: integer("driver_titles"),
    constructorTitles: integer("constructor_titles"),
    firstRaceYear: integer("first_race_year"),
    firstWinYear: integer("first_win_year"),
    lastWinYear: integer("last_win_year"),
  },
  (t) => [index("past_team_totals_source_idx").on(t.sourceId)],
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
    /** Tyre code of the best lap as stored (0 hard, 1 medium, 2 soft, 3 wet weather; probable). */
    tyreCode: integer("tyre_code"),
  },
  (t) => [
    uniqueIndex("practice_race_session_driver_uq").on(t.raceId, t.session, t.driverId),
    check("practice_session_range", sql`${t.session} BETWEEN 1 AND 3`),
    check("practice_lap_positive", sql`${t.bestLapMs} IS NULL OR ${t.bestLapMs} > 0`),
    index("practice_driver_idx").on(t.driverId),
    index("practice_team_idx").on(t.teamId),
    index("practice_source_idx").on(t.sourceId),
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
    /** Stationary time: the sum of the stage durations, incident delay included. */
    durationMs: integer("duration_ms").notNull(),
    incidentDelayMs: integer("incident_delay_ms").notNull().default(0),
  },
  (t) => [
    uniqueIndex("pit_stops_race_driver_stop_uq").on(t.raceId, t.driverId, t.stop),
    index("pit_stops_team_idx").on(t.teamId),
    check("pit_stops_duration_nonneg", sql`${t.durationMs} >= 0 AND ${t.incidentDelayMs} >= 0`),
    index("pit_stops_driver_idx").on(t.driverId),
    index("pit_stops_source_idx").on(t.sourceId),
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
  (t) => [
    uniqueIndex("pit_stop_awards_race_position_uq").on(t.raceId, t.position),
    check("pit_stop_awards_points", sql`${t.points} >= 0`),
    index("pit_stop_awards_driver_idx").on(t.driverId),
    index("pit_stop_awards_team_idx").on(t.teamId),
    index("pit_stop_awards_source_idx").on(t.sourceId),
  ],
);

export const teamFinances = pgTable("team_finances", {
  teamId: integer("team_id")
    .primaryKey()
    .references(() => teams.id, { onDelete: "cascade" }),
  sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
  balance: bigint("balance", { mode: "number" }).notNull(),
}, (t) => [index("team_finances_source_idx").on(t.sourceId)]);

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
  (t) => [
    index("finance_transactions_team_date_idx").on(t.teamId, t.txnDate),
    index("finance_transactions_source_date_idx").on(t.sourceId, t.txnDate),
  ],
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
    index("team_facilities_source_idx").on(t.sourceId),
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
    /** Design work done, 0-1; null when unknown. */
    progress: numeric("progress", { precision: 4, scale: 3, mode: "number" }),
    /** Season of the save the design was read from. */
    season: integer("season"),
  },
  (t) => [
    uniqueIndex("part_designs_source_ref_uq").on(t.sourceId, t.sourceRef),
    index("part_designs_team_idx").on(t.teamId, t.partType),
  ],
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

/** Budget of a team in one season as the game keeps it. The player's team has no such record. */
export const teamBudgets = pgTable(
  "team_budgets",
  {
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    openingBalance: bigint("opening_balance", { mode: "number" }).notNull(),
    income: bigint("income", { mode: "number" }).notNull(),
    spending: bigint("spending", { mode: "number" }).notNull(),
    /** { "<category>": [allocated, used] } */
    categories: jsonb("categories").$type<Record<string, [number, number]>>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.season] }), index("team_budgets_source_idx").on(t.sourceId)],
);

/** Constructors' position the board expects per season, with its outcome. */
export const teamObjectives = pgTable(
  "team_objectives",
  {
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    targetPosition: integer("target_position").notNull(),
    /** The game's outcome: ongoing, complete, failed, critically_failed. */
    outcome: text("outcome"),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.season] }), index("team_objectives_source_idx").on(t.sourceId), check("team_objectives_target", sql`${t.targetPosition} BETWEEN 1 AND 30`)],
);

/** Parts fitted to each car at the save date. */
export const carParts = pgTable(
  "car_parts",
  {
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    car: integer("car").notNull(),
    partType: text("part_type").notNull(),
    designId: integer("design_id").references(() => partDesigns.id, { onDelete: "set null" }),
    condition: numeric("condition", { precision: 4, scale: 3, mode: "number" }),
    /** Stored fault of the fitted item: minor, major or total. */
    fault: text("fault"),
  },
  (t) => [
    primaryKey({ columns: [t.teamId, t.car, t.partType] }),
    index("car_parts_source_idx").on(t.sourceId),
    index("car_parts_design_idx").on(t.designId),
    check("car_parts_car", sql`${t.car} BETWEEN 1 AND 2`),
    check("car_parts_condition", sql`${t.condition} IS NULL OR ${t.condition} BETWEEN 0 AND 1`),
  ],
);

/** Power unit components a car has used up to and including a race. */
export const powertrainUsage = pgTable(
  "powertrain_usage",
  {
    raceId: integer("race_id").notNull().references(() => races.id, { onDelete: "cascade" }),
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    car: integer("car").notNull(),
    engines: integer("engines").notNull(),
    ers: integer("ers").notNull(),
    gearboxes: integer("gearboxes").notNull(),
  },
  (t) => [primaryKey({ columns: [t.raceId, t.teamId, t.car] }), index("powertrain_usage_team_idx").on(t.teamId), index("powertrain_usage_source_idx").on(t.sourceId)],
);

/** Design expertise per part and stat, now and at the start of the season. */
export const teamExpertise = pgTable(
  "team_expertise",
  {
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    partType: text("part_type").notNull(),
    stat: text("stat").notNull(),
    value: doublePrecision("value").notNull(),
    seasonStart: doublePrecision("season_start").notNull(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.partType, t.stat] }), index("team_expertise_source_idx").on(t.sourceId)],
);

/** Attributes of a constructor's pit crew, now and at the start of the month. */
export const pitCrewAttributes = pgTable(
  "pit_crew_attributes",
  {
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    attribute: text("attribute").notNull(),
    value: doublePrecision("value").notNull(),
    monthStart: doublePrecision("month_start"),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.attribute] }), index("pit_crew_attributes_source_idx").on(t.sourceId)],
);

/** Day a facility reached a level. */
export const facilityHistory = pgTable(
  "facility_history",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => dataSources.id, { onDelete: "cascade" }),
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    facility: text("facility").notNull(),
    level: integer("level").notNull(),
    completedDate: date("completed_date").notNull(),
  },
  (t) => [uniqueIndex("facility_history_uq").on(t.teamId, t.facility, t.level, t.completedDate), index("facility_history_source_idx").on(t.sourceId)],
);
