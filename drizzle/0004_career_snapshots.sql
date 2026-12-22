-- Additive only: the previous release keeps working on this schema. A blocked lock fails the deploy instead of the site.
SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "car_parts" (
	"team_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"car" integer NOT NULL,
	"part_type" text NOT NULL,
	"design_id" integer,
	"condition" numeric(4, 3),
	"fault" text,
	CONSTRAINT "car_parts_team_id_car_part_type_pk" PRIMARY KEY("team_id","car","part_type"),
	CONSTRAINT "car_parts_car" CHECK ("car_parts"."car" BETWEEN 1 AND 2),
	CONSTRAINT "car_parts_condition" CHECK ("car_parts"."condition" IS NULL OR "car_parts"."condition" BETWEEN 0 AND 1)
);
--> statement-breakpoint
CREATE TABLE "career_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"import_id" integer,
	"as_of_date" date NOT NULL,
	"season" integer NOT NULL,
	"completed_rounds" integer NOT NULL,
	"player_team_id" integer,
	"ledger_from" date,
	"primary_state" boolean NOT NULL,
	"database_md5" text,
	"table_hashes" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "career_snapshots_rounds" CHECK ("career_snapshots"."completed_rounds" BETWEEN 0 AND 60)
);
--> statement-breakpoint
CREATE TABLE "driver_snapshot_states" (
	"snapshot_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"team_id" integer,
	"position_in_team" integer,
	"contract_end_season" integer,
	"salary" bigint,
	"mentality" integer,
	"marketability" integer,
	"aggression" integer,
	"improvability" integer,
	"retirement_age" integer,
	"retired" boolean,
	"super_licence" boolean,
	"attributes" jsonb NOT NULL,
	CONSTRAINT "driver_snapshot_states_snapshot_id_driver_id_pk" PRIMARY KEY("snapshot_id","driver_id"),
	CONSTRAINT "driver_snapshot_states_attributes" CHECK (jsonb_typeof("driver_snapshot_states"."attributes") = 'object')
);
--> statement-breakpoint
CREATE TABLE "facility_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"facility" text NOT NULL,
	"level" integer NOT NULL,
	"completed_date" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_profiles" (
	"import_id" integer PRIMARY KEY NOT NULL,
	"schema_hash" text NOT NULL,
	"table_count" integer NOT NULL,
	"column_count" integer NOT NULL,
	"profile" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pit_crew_attributes" (
	"team_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"attribute" text NOT NULL,
	"value" double precision NOT NULL,
	"month_start" double precision,
	CONSTRAINT "pit_crew_attributes_team_id_attribute_pk" PRIMARY KEY("team_id","attribute")
);
--> statement-breakpoint
CREATE TABLE "powertrain_usage" (
	"race_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"car" integer NOT NULL,
	"engines" integer NOT NULL,
	"ers" integer NOT NULL,
	"gearboxes" integer NOT NULL,
	CONSTRAINT "powertrain_usage_race_id_team_id_car_pk" PRIMARY KEY("race_id","team_id","car")
);
--> statement-breakpoint
CREATE TABLE "qualifying_stages" (
	"race_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"shootout" boolean NOT NULL,
	"stage" integer NOT NULL,
	"position" integer NOT NULL,
	"lap_ms" integer,
	"laps" integer,
	CONSTRAINT "qualifying_stages_race_id_shootout_stage_driver_id_pk" PRIMARY KEY("race_id","shootout","stage","driver_id"),
	CONSTRAINT "qualifying_stages_stage" CHECK ("qualifying_stages"."stage" BETWEEN 1 AND 3),
	CONSTRAINT "qualifying_stages_lap_positive" CHECK ("qualifying_stages"."lap_ms" IS NULL OR "qualifying_stages"."lap_ms" > 0)
);
--> statement-breakpoint
CREATE TABLE "team_budgets" (
	"team_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"season" integer NOT NULL,
	"opening_balance" bigint NOT NULL,
	"income" bigint NOT NULL,
	"spending" bigint NOT NULL,
	"categories" jsonb NOT NULL,
	CONSTRAINT "team_budgets_team_id_season_pk" PRIMARY KEY("team_id","season")
);
--> statement-breakpoint
CREATE TABLE "team_expertise" (
	"team_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"part_type" text NOT NULL,
	"stat" text NOT NULL,
	"value" double precision NOT NULL,
	"season_start" double precision NOT NULL,
	CONSTRAINT "team_expertise_team_id_part_type_stat_pk" PRIMARY KEY("team_id","part_type","stat")
);
--> statement-breakpoint
CREATE TABLE "team_objectives" (
	"team_id" integer NOT NULL,
	"source_id" integer NOT NULL,
	"season" integer NOT NULL,
	"target_position" integer NOT NULL,
	"outcome" text,
	CONSTRAINT "team_objectives_team_id_season_pk" PRIMARY KEY("team_id","season"),
	CONSTRAINT "team_objectives_target" CHECK ("team_objectives"."target_position" BETWEEN 1 AND 30)
);
--> statement-breakpoint
CREATE TABLE "team_snapshot_states" (
	"snapshot_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"balance" bigint,
	"ledger" bigint,
	"facilities" jsonb NOT NULL,
	CONSTRAINT "team_snapshot_states_snapshot_id_team_id_pk" PRIMARY KEY("snapshot_id","team_id"),
	CONSTRAINT "team_snapshot_states_facilities" CHECK (jsonb_typeof("team_snapshot_states"."facilities") = 'object')
);
--> statement-breakpoint
ALTER TABLE "circuits" ADD COLUMN "race_laps" integer;--> statement-breakpoint
ALTER TABLE "circuits" ADD COLUMN "length_km" numeric(6, 3);--> statement-breakpoint
ALTER TABLE "circuits" ADD COLUMN "layout" text;--> statement-breakpoint
ALTER TABLE "circuits" ADD COLUMN "lap_record_ms" integer;--> statement-breakpoint
ALTER TABLE "circuits" ADD COLUMN "lap_record_year" integer;--> statement-breakpoint
ALTER TABLE "data_sources" ADD COLUMN "career_guid" text;--> statement-breakpoint
ALTER TABLE "data_sources" ADD COLUMN "career_fingerprint" text;--> statement-breakpoint
ALTER TABLE "data_sources" ADD COLUMN "branch" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "data_sources" ADD COLUMN "parent_source_id" integer;--> statement-breakpoint
ALTER TABLE "data_sources" ADD COLUMN "branched_at" date;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD COLUMN "mentality" integer;--> statement-breakpoint
ALTER TABLE "imports" ADD COLUMN "adapter_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "part_designs" ADD COLUMN "progress" numeric(4, 3);--> statement-breakpoint
ALTER TABLE "part_designs" ADD COLUMN "season" integer;--> statement-breakpoint
ALTER TABLE "practice_results" ADD COLUMN "tyre_code" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "total_time_ms" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "best_lap_ms" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "overtakes_won" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "overtakes_lost" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "defences_won" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "defences_lost" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "performance" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "target_position" integer;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "target_level" text;--> statement-breakpoint
ALTER TABLE "race_results" ADD COLUMN "target_met" boolean;--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "practice_temp_c" numeric(4, 1);--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "qualifying_temp_c" numeric(4, 1);--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "race_temp_c" numeric(4, 1);--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "practice_rain" boolean;--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "qualifying_rain" boolean;--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "race_rain" boolean;--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "safety_cars" integer;--> statement-breakpoint
ALTER TABLE "races" ADD COLUMN "virtual_safety_cars" integer;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "rules" jsonb;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "board_confidence" integer;--> statement-breakpoint
ALTER TABLE "source_snapshots" ADD COLUMN "snapshot_id" integer;--> statement-breakpoint
ALTER TABLE "car_parts" ADD CONSTRAINT "car_parts_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "car_parts" ADD CONSTRAINT "car_parts_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "car_parts" ADD CONSTRAINT "car_parts_design_id_part_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."part_designs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career_snapshots" ADD CONSTRAINT "career_snapshots_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career_snapshots" ADD CONSTRAINT "career_snapshots_import_id_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."imports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career_snapshots" ADD CONSTRAINT "career_snapshots_player_team_id_teams_id_fk" FOREIGN KEY ("player_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_snapshot_states" ADD CONSTRAINT "driver_snapshot_states_snapshot_id_career_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."career_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_snapshot_states" ADD CONSTRAINT "driver_snapshot_states_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_snapshot_states" ADD CONSTRAINT "driver_snapshot_states_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facility_history" ADD CONSTRAINT "facility_history_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facility_history" ADD CONSTRAINT "facility_history_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_profiles" ADD CONSTRAINT "import_profiles_import_id_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_crew_attributes" ADD CONSTRAINT "pit_crew_attributes_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_crew_attributes" ADD CONSTRAINT "pit_crew_attributes_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "powertrain_usage" ADD CONSTRAINT "powertrain_usage_race_id_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "powertrain_usage" ADD CONSTRAINT "powertrain_usage_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "powertrain_usage" ADD CONSTRAINT "powertrain_usage_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifying_stages" ADD CONSTRAINT "qualifying_stages_race_id_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifying_stages" ADD CONSTRAINT "qualifying_stages_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifying_stages" ADD CONSTRAINT "qualifying_stages_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_budgets" ADD CONSTRAINT "team_budgets_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_budgets" ADD CONSTRAINT "team_budgets_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_expertise" ADD CONSTRAINT "team_expertise_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_expertise" ADD CONSTRAINT "team_expertise_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_objectives" ADD CONSTRAINT "team_objectives_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_objectives" ADD CONSTRAINT "team_objectives_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_snapshot_states" ADD CONSTRAINT "team_snapshot_states_snapshot_id_career_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."career_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_snapshot_states" ADD CONSTRAINT "team_snapshot_states_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "car_parts_source_idx" ON "car_parts" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "car_parts_design_idx" ON "car_parts" USING btree ("design_id");--> statement-breakpoint
CREATE UNIQUE INDEX "career_snapshots_state_uq" ON "career_snapshots" USING btree ("source_id","as_of_date","completed_rounds");--> statement-breakpoint
CREATE INDEX "career_snapshots_import_idx" ON "career_snapshots" USING btree ("import_id");--> statement-breakpoint
CREATE INDEX "career_snapshots_player_team_idx" ON "career_snapshots" USING btree ("player_team_id");--> statement-breakpoint
CREATE INDEX "driver_snapshot_states_driver_idx" ON "driver_snapshot_states" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "driver_snapshot_states_team_idx" ON "driver_snapshot_states" USING btree ("team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "facility_history_uq" ON "facility_history" USING btree ("team_id","facility","level","completed_date");--> statement-breakpoint
CREATE INDEX "facility_history_source_idx" ON "facility_history" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "pit_crew_attributes_source_idx" ON "pit_crew_attributes" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "powertrain_usage_team_idx" ON "powertrain_usage" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "powertrain_usage_source_idx" ON "powertrain_usage" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "qualifying_stages_driver_idx" ON "qualifying_stages" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "qualifying_stages_team_idx" ON "qualifying_stages" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "team_budgets_source_idx" ON "team_budgets" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "team_expertise_source_idx" ON "team_expertise" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "team_objectives_source_idx" ON "team_objectives" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "team_snapshot_states_team_idx" ON "team_snapshot_states" USING btree ("team_id");--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_parent_source_id_data_sources_id_fk" FOREIGN KEY ("parent_source_id") REFERENCES "public"."data_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_snapshot_id_career_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."career_snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contracts_source_idx" ON "contracts" USING btree ("source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "data_sources_career_uq" ON "data_sources" USING btree ("workspace_id","career_guid","branch") WHERE "data_sources"."career_guid" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "data_sources_fingerprint_idx" ON "data_sources" USING btree ("workspace_id","career_fingerprint");--> statement-breakpoint
CREATE INDEX "data_sources_parent_idx" ON "data_sources" USING btree ("parent_source_id");--> statement-breakpoint
CREATE INDEX "driver_attributes_source_idx" ON "driver_attributes" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "career_records_driver_idx" ON "driver_career_records" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "career_records_source_idx" ON "driver_career_records" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "career_records_team_idx" ON "driver_career_records" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "driver_profiles_source_idx" ON "driver_profiles" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "finance_transactions_source_date_idx" ON "finance_transactions" USING btree ("source_id","txn_date");--> statement-breakpoint
CREATE INDEX "imports_source_idx" ON "imports" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "pit_stop_awards_driver_idx" ON "pit_stop_awards" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "pit_stop_awards_team_idx" ON "pit_stop_awards" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "pit_stop_awards_source_idx" ON "pit_stop_awards" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "pit_stops_driver_idx" ON "pit_stops" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "pit_stops_source_idx" ON "pit_stops" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "practice_driver_idx" ON "practice_results" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "practice_team_idx" ON "practice_results" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "practice_source_idx" ON "practice_results" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "qualifying_driver_idx" ON "qualifying_results" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "qualifying_team_idx" ON "qualifying_results" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "races_circuit_idx" ON "races" USING btree ("circuit_id");--> statement-breakpoint
CREATE INDEX "seasons_last_import_idx" ON "seasons" USING btree ("last_import_id");--> statement-breakpoint
CREATE INDEX "source_snapshots_player_team_idx" ON "source_snapshots" USING btree ("player_team_id");--> statement-breakpoint
CREATE INDEX "source_snapshots_snapshot_idx" ON "source_snapshots" USING btree ("snapshot_id");--> statement-breakpoint
CREATE INDEX "staff_attributes_source_idx" ON "staff_attributes" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "team_facilities_source_idx" ON "team_facilities" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "team_finances_source_idx" ON "team_finances" USING btree ("source_id");--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_guid_format" CHECK ("data_sources"."career_guid" IS NULL OR "data_sources"."career_guid" ~ '^[0-9A-F]{32}$');--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_branch" CHECK ("data_sources"."branch" >= 0);--> statement-breakpoint
ALTER TABLE "race_results" ADD CONSTRAINT "race_results_target" CHECK ("race_results"."target_position" IS NULL OR "race_results"."target_position" BETWEEN 1 AND 100);--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_board_confidence" CHECK ("seasons"."board_confidence" IS NULL OR "seasons"."board_confidence" BETWEEN 0 AND 100);