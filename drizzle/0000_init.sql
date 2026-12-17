CREATE TYPE "public"."import_status" AS ENUM('running', 'succeeded', 'failed', 'duplicate');--> statement-breakpoint
CREATE TYPE "public"."result_status" AS ENUM('finished', 'dnf', 'dsq', 'dns');--> statement-breakpoint
CREATE TYPE "public"."season_status" AS ENUM('in_progress', 'completed', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."session_type" AS ENUM('race', 'sprint');--> statement-breakpoint
CREATE TYPE "public"."source_kind" AS ENUM('game_save', 'dataset', 'dev_fixture');--> statement-breakpoint
CREATE TABLE "circuits" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"source_ref" text NOT NULL,
	"name" text NOT NULL,
	"country" text
);
--> statement-breakpoint
CREATE TABLE "data_sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"game" text NOT NULL,
	"kind" "source_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_sources_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "drivers" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"source_ref" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"abbreviation" text,
	"nationality" text,
	"date_of_birth" date,
	"racing_number" integer
);
--> statement-breakpoint
CREATE TABLE "imports" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer,
	"adapter" text NOT NULL,
	"filename" text NOT NULL,
	"file_sha256" text NOT NULL,
	"file_bytes" integer NOT NULL,
	"status" "import_status" NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"records_extracted" integer DEFAULT 0 NOT NULL,
	"records_inserted" integer DEFAULT 0 NOT NULL,
	"records_updated" integer DEFAULT 0 NOT NULL,
	"records_skipped" integer DEFAULT 0 NOT NULL,
	"summary" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "qualifying_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"race_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"position" integer NOT NULL,
	"best_lap_ms" integer,
	CONSTRAINT "qualifying_position_positive" CHECK ("qualifying_results"."position" > 0),
	CONSTRAINT "qualifying_lap_positive" CHECK ("qualifying_results"."best_lap_ms" IS NULL OR "qualifying_results"."best_lap_ms" > 0)
);
--> statement-breakpoint
CREATE TABLE "race_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"race_id" integer NOT NULL,
	"session" "session_type" NOT NULL,
	"driver_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"grid_position" integer,
	"finish_position" integer,
	"status" "result_status" NOT NULL,
	"points" numeric(5, 1) DEFAULT 0 NOT NULL,
	"laps_completed" integer,
	"fastest_lap" boolean DEFAULT false NOT NULL,
	CONSTRAINT "race_results_points_nonneg" CHECK ("race_results"."points" >= 0),
	CONSTRAINT "race_results_grid_positive" CHECK ("race_results"."grid_position" IS NULL OR "race_results"."grid_position" > 0),
	CONSTRAINT "race_results_finish_consistent" CHECK (("race_results"."status" = 'finished' AND "race_results"."finish_position" > 0) OR ("race_results"."status" <> 'finished' AND "race_results"."finish_position" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "races" (
	"id" serial PRIMARY KEY NOT NULL,
	"season_id" integer NOT NULL,
	"circuit_id" integer,
	"source_ref" text NOT NULL,
	"round" integer NOT NULL,
	"name" text NOT NULL,
	"country" text,
	"race_date" date,
	"has_sprint" boolean DEFAULT false NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "races_round_positive" CHECK ("races"."round" > 0)
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"year" integer NOT NULL,
	"status" "season_status" DEFAULT 'unknown' NOT NULL,
	"last_import_id" integer,
	CONSTRAINT "seasons_year_range" CHECK ("seasons"."year" BETWEEN 1950 AND 2100)
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"source_ref" text NOT NULL,
	"name" text NOT NULL,
	"nationality" text,
	"color" text,
	CONSTRAINT "teams_color_hex" CHECK ("teams"."color" IS NULL OR "teams"."color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
ALTER TABLE "circuits" ADD CONSTRAINT "circuits_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifying_results" ADD CONSTRAINT "qualifying_results_race_id_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifying_results" ADD CONSTRAINT "qualifying_results_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifying_results" ADD CONSTRAINT "qualifying_results_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race_results" ADD CONSTRAINT "race_results_race_id_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race_results" ADD CONSTRAINT "race_results_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race_results" ADD CONSTRAINT "race_results_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "races" ADD CONSTRAINT "races_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "races" ADD CONSTRAINT "races_circuit_id_circuits_id_fk" FOREIGN KEY ("circuit_id") REFERENCES "public"."circuits"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_last_import_id_imports_id_fk" FOREIGN KEY ("last_import_id") REFERENCES "public"."imports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "circuits_source_ref_uq" ON "circuits" USING btree ("source_id","source_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "drivers_source_ref_uq" ON "drivers" USING btree ("source_id","source_ref");--> statement-breakpoint
CREATE INDEX "drivers_name_idx" ON "drivers" USING btree ("last_name","first_name");--> statement-breakpoint
CREATE INDEX "imports_sha_idx" ON "imports" USING btree ("file_sha256");--> statement-breakpoint
CREATE INDEX "imports_started_idx" ON "imports" USING btree ("started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "qualifying_race_driver_uq" ON "qualifying_results" USING btree ("race_id","driver_id");--> statement-breakpoint
CREATE UNIQUE INDEX "race_results_race_session_driver_uq" ON "race_results" USING btree ("race_id","session","driver_id");--> statement-breakpoint
CREATE INDEX "race_results_driver_idx" ON "race_results" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "race_results_team_idx" ON "race_results" USING btree ("team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "races_season_round_uq" ON "races" USING btree ("season_id","round");--> statement-breakpoint
CREATE UNIQUE INDEX "races_season_ref_uq" ON "races" USING btree ("season_id","source_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "seasons_source_year_uq" ON "seasons" USING btree ("source_id","year");--> statement-breakpoint
CREATE UNIQUE INDEX "teams_source_ref_uq" ON "teams" USING btree ("source_id","source_ref");