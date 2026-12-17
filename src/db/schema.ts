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
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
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
