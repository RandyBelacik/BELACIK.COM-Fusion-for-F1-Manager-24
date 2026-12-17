CREATE TYPE "public"."career_record_scope" AS ENUM('before_game', 'season');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('technical_chief', 'race_engineer', 'head_of_aerodynamics', 'sporting_director');--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"driver_id" integer,
	"staff_id" integer,
	"position_in_team" integer NOT NULL,
	"start_date" date,
	"end_season" integer,
	"salary" bigint,
	"starting_bonus" bigint,
	"race_bonus" bigint,
	"race_bonus_target_position" integer,
	CONSTRAINT "contracts_one_holder" CHECK (num_nonnulls("contracts"."driver_id", "contracts"."staff_id") = 1),
	CONSTRAINT "contracts_salary_nonneg" CHECK ("contracts"."salary" IS NULL OR "contracts"."salary" >= 0)
);
--> statement-breakpoint
CREATE TABLE "driver_attributes" (
	"driver_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"attribute" text NOT NULL,
	"value" integer NOT NULL,
	"max" integer,
	CONSTRAINT "driver_attributes_driver_id_attribute_pk" PRIMARY KEY("driver_id","attribute"),
	CONSTRAINT "driver_attributes_value_range" CHECK ("driver_attributes"."value" BETWEEN 0 AND 1000)
);
--> statement-breakpoint
CREATE TABLE "driver_career_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"scope" "career_record_scope" NOT NULL,
	"series" integer NOT NULL,
	"season" integer,
	"team_id" integer,
	"starts" integer NOT NULL,
	"finishes" integer,
	"wins" integer NOT NULL,
	"podiums" integer NOT NULL,
	"poles" integer,
	"points" numeric(8, 1) NOT NULL,
	"points_finishes" integer,
	"fastest_laps" integer,
	"sprint_wins" integer,
	"championships" integer,
	"best_championship_position" integer,
	"best_finish" integer,
	"first_race_year" integer,
	"first_win_year" integer,
	CONSTRAINT "career_records_season_scope" CHECK (("driver_career_records"."scope" = 'season') = ("driver_career_records"."season" IS NOT NULL)),
	CONSTRAINT "career_records_series" CHECK ("driver_career_records"."series" BETWEEN 1 AND 3),
	CONSTRAINT "career_records_counts" CHECK ("driver_career_records"."wins" <= "driver_career_records"."starts" AND "driver_career_records"."podiums" <= "driver_career_records"."starts")
);
--> statement-breakpoint
CREATE TABLE "driver_profiles" (
	"driver_id" integer PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"marketability" integer,
	"aggression" integer,
	"improvability" integer,
	"retirement_age" integer,
	"retired" boolean,
	"super_licence" boolean,
	CONSTRAINT "driver_profiles_marketability" CHECK ("driver_profiles"."marketability" IS NULL OR "driver_profiles"."marketability" BETWEEN 0 AND 100),
	CONSTRAINT "driver_profiles_aggression" CHECK ("driver_profiles"."aggression" IS NULL OR "driver_profiles"."aggression" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "finance_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"txn_date" date NOT NULL,
	"amount" bigint NOT NULL,
	"category" text NOT NULL,
	"affects_cost_cap" boolean
);
--> statement-breakpoint
CREATE TABLE "part_design_stats" (
	"design_id" integer NOT NULL,
	"stat" text NOT NULL,
	"value" double precision NOT NULL,
	"unit_value" double precision,
	CONSTRAINT "part_design_stats_design_id_stat_pk" PRIMARY KEY("design_id","stat")
);
--> statement-breakpoint
CREATE TABLE "part_designs" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"source_ref" text NOT NULL,
	"team_id" integer NOT NULL,
	"part_type" text NOT NULL,
	"design_number" integer NOT NULL,
	"created_date" date,
	"completed_date" date,
	"design_cost" bigint,
	"build_cost" bigint,
	"fitted" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pit_stop_awards" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"race_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"driver_id" integer,
	"position" integer NOT NULL,
	"time_ms" integer,
	"points" numeric(5, 1) NOT NULL,
	CONSTRAINT "pit_stop_awards_points" CHECK ("pit_stop_awards"."points" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pit_stop_stages" (
	"pit_stop_id" integer NOT NULL,
	"stage" text NOT NULL,
	"duration_ms" integer NOT NULL,
	CONSTRAINT "pit_stop_stages_pit_stop_id_stage_pk" PRIMARY KEY("pit_stop_id","stage"),
	CONSTRAINT "pit_stop_stages_nonneg" CHECK ("pit_stop_stages"."duration_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pit_stops" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"race_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"stop" integer NOT NULL,
	"lap" integer,
	"duration_ms" integer NOT NULL,
	"incident_delay_ms" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pit_stops_duration_nonneg" CHECK ("pit_stops"."duration_ms" >= 0 AND "pit_stops"."incident_delay_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "practice_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"race_id" integer NOT NULL,
	"session" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"best_lap_ms" integer,
	"laps" integer,
	"time_on_track_s" numeric(9, 1),
	CONSTRAINT "practice_session_range" CHECK ("practice_results"."session" BETWEEN 1 AND 3),
	CONSTRAINT "practice_lap_positive" CHECK ("practice_results"."best_lap_ms" IS NULL OR "practice_results"."best_lap_ms" > 0)
);
--> statement-breakpoint
CREATE TABLE "source_snapshots" (
	"source_id" integer PRIMARY KEY NOT NULL,
	"as_of_date" date,
	"player_team_id" integer
);
--> statement-breakpoint
CREATE TABLE "staff_attributes" (
	"staff_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"attribute" text NOT NULL,
	"value" integer NOT NULL,
	"max" integer,
	CONSTRAINT "staff_attributes_staff_id_attribute_pk" PRIMARY KEY("staff_id","attribute"),
	CONSTRAINT "staff_attributes_value_range" CHECK ("staff_attributes"."value" BETWEEN 0 AND 1000)
);
--> statement-breakpoint
CREATE TABLE "staff_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"source_ref" text NOT NULL,
	"role" "staff_role" NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"nationality" text,
	"date_of_birth" date
);
--> statement-breakpoint
CREATE TABLE "team_facilities" (
	"team_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"facility" text NOT NULL,
	"level" integer NOT NULL,
	"condition" numeric(4, 3),
	CONSTRAINT "team_facilities_team_id_facility_pk" PRIMARY KEY("team_id","facility"),
	CONSTRAINT "team_facilities_level" CHECK ("team_facilities"."level" BETWEEN 0 AND 20),
	CONSTRAINT "team_facilities_condition" CHECK ("team_facilities"."condition" IS NULL OR "team_facilities"."condition" BETWEEN 0 AND 1)
);
--> statement-breakpoint
CREATE TABLE "team_finances" (
	"team_id" integer PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"balance" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_staff_id_staff_members_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_attributes" ADD CONSTRAINT "driver_attributes_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_attributes" ADD CONSTRAINT "driver_attributes_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_career_records" ADD CONSTRAINT "driver_career_records_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_career_records" ADD CONSTRAINT "driver_career_records_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_career_records" ADD CONSTRAINT "driver_career_records_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_design_stats" ADD CONSTRAINT "part_design_stats_design_id_part_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."part_designs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_designs" ADD CONSTRAINT "part_designs_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_designs" ADD CONSTRAINT "part_designs_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stop_awards" ADD CONSTRAINT "pit_stop_awards_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stop_awards" ADD CONSTRAINT "pit_stop_awards_race_id_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stop_awards" ADD CONSTRAINT "pit_stop_awards_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stop_awards" ADD CONSTRAINT "pit_stop_awards_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stop_stages" ADD CONSTRAINT "pit_stop_stages_pit_stop_id_pit_stops_id_fk" FOREIGN KEY ("pit_stop_id") REFERENCES "public"."pit_stops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stops" ADD CONSTRAINT "pit_stops_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stops" ADD CONSTRAINT "pit_stops_race_id_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stops" ADD CONSTRAINT "pit_stops_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stops" ADD CONSTRAINT "pit_stops_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_results" ADD CONSTRAINT "practice_results_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_results" ADD CONSTRAINT "practice_results_race_id_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_results" ADD CONSTRAINT "practice_results_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_results" ADD CONSTRAINT "practice_results_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_player_team_id_teams_id_fk" FOREIGN KEY ("player_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attributes" ADD CONSTRAINT "staff_attributes_staff_id_staff_members_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attributes" ADD CONSTRAINT "staff_attributes_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_members" ADD CONSTRAINT "staff_members_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_facilities" ADD CONSTRAINT "team_facilities_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_facilities" ADD CONSTRAINT "team_facilities_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_finances" ADD CONSTRAINT "team_finances_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_finances" ADD CONSTRAINT "team_finances_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_driver_uq" ON "contracts" USING btree ("driver_id") WHERE "contracts"."driver_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_staff_uq" ON "contracts" USING btree ("staff_id") WHERE "contracts"."staff_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "contracts_team_idx" ON "contracts" USING btree ("team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "career_records_before_uq" ON "driver_career_records" USING btree ("driver_id","series") WHERE "driver_career_records"."scope" = 'before_game';--> statement-breakpoint
CREATE UNIQUE INDEX "career_records_season_uq" ON "driver_career_records" USING btree ("driver_id","series","season") WHERE "driver_career_records"."scope" = 'season';--> statement-breakpoint
CREATE INDEX "finance_transactions_team_date_idx" ON "finance_transactions" USING btree ("team_id","txn_date");--> statement-breakpoint
CREATE UNIQUE INDEX "part_designs_source_ref_uq" ON "part_designs" USING btree ("source_id","source_ref");--> statement-breakpoint
CREATE INDEX "part_designs_team_idx" ON "part_designs" USING btree ("team_id","part_type");--> statement-breakpoint
CREATE UNIQUE INDEX "pit_stop_awards_race_position_uq" ON "pit_stop_awards" USING btree ("race_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "pit_stops_race_driver_stop_uq" ON "pit_stops" USING btree ("race_id","driver_id","stop");--> statement-breakpoint
CREATE INDEX "pit_stops_team_idx" ON "pit_stops" USING btree ("team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "practice_race_session_driver_uq" ON "practice_results" USING btree ("race_id","session","driver_id");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_members_source_ref_uq" ON "staff_members" USING btree ("source_id","source_ref");