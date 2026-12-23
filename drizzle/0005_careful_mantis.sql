-- Additive only: the previous release keeps working on this schema. A blocked lock fails the deploy instead of the site.
SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "past_races" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"source_ref" text NOT NULL,
	"season" integer NOT NULL,
	"name" text NOT NULL,
	"race_date" date,
	"circuit_id" integer
);
--> statement-breakpoint
CREATE TABLE "past_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"race_id" integer NOT NULL,
	"source_ref" text NOT NULL,
	"name" text NOT NULL,
	"driver_id" integer,
	"team_id" integer,
	"position" integer NOT NULL,
	"grid" integer,
	"points" numeric(6, 1),
	"retired" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "past_standings" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"season" integer NOT NULL,
	"championship" text NOT NULL,
	"source_ref" text NOT NULL,
	"name" text NOT NULL,
	"driver_id" integer,
	"team_id" integer,
	"position" integer NOT NULL,
	"points" numeric(8, 1) NOT NULL,
	"engine" text,
	CONSTRAINT "past_standings_championship" CHECK ("past_standings"."championship" IN ('driver', 'constructor')),
	CONSTRAINT "past_standings_position" CHECK ("past_standings"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "past_team_totals" (
	"team_id" integer PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"seasons_entered" integer,
	"starts" integer,
	"wins" integer,
	"podiums" integer,
	"poles" integer,
	"fastest_laps" integer,
	"points" integer,
	"driver_titles" integer,
	"constructor_titles" integer,
	"first_race_year" integer,
	"first_win_year" integer,
	"last_win_year" integer
);
--> statement-breakpoint
ALTER TABLE "circuits" ADD COLUMN "first_race_year" integer;--> statement-breakpoint
ALTER TABLE "past_races" ADD CONSTRAINT "past_races_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_races" ADD CONSTRAINT "past_races_circuit_id_circuits_id_fk" FOREIGN KEY ("circuit_id") REFERENCES "public"."circuits"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_results" ADD CONSTRAINT "past_results_race_id_past_races_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."past_races"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_results" ADD CONSTRAINT "past_results_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_results" ADD CONSTRAINT "past_results_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_standings" ADD CONSTRAINT "past_standings_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_standings" ADD CONSTRAINT "past_standings_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_standings" ADD CONSTRAINT "past_standings_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_team_totals" ADD CONSTRAINT "past_team_totals_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_team_totals" ADD CONSTRAINT "past_team_totals_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "past_races_uq" ON "past_races" USING btree ("source_id","season","source_ref");--> statement-breakpoint
CREATE INDEX "past_races_circuit_idx" ON "past_races" USING btree ("circuit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "past_results_uq" ON "past_results" USING btree ("race_id","source_ref");--> statement-breakpoint
CREATE INDEX "past_results_driver_idx" ON "past_results" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "past_results_team_idx" ON "past_results" USING btree ("team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "past_standings_uq" ON "past_standings" USING btree ("source_id","season","championship","source_ref");--> statement-breakpoint
CREATE INDEX "past_standings_driver_idx" ON "past_standings" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "past_standings_team_idx" ON "past_standings" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "past_team_totals_source_idx" ON "past_team_totals" USING btree ("source_id");