CREATE TABLE "workspaces" (
	"id" serial PRIMARY KEY NOT NULL,
	"public_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_public_id_unique" UNIQUE("public_id")
);
--> statement-breakpoint
ALTER TABLE "data_sources" DROP CONSTRAINT "data_sources_slug_unique";--> statement-breakpoint
DROP INDEX "imports_sha_idx";--> statement-breakpoint
DROP INDEX "imports_started_idx";--> statement-breakpoint
ALTER TABLE "data_sources" ADD COLUMN "workspace_id" integer;--> statement-breakpoint
ALTER TABLE "imports" ADD COLUMN "workspace_id" integer;--> statement-breakpoint
-- Hand-written backfill: data imported before workspaces existed moves into one "legacy" workspace,
-- whose link is printed by `npm run workspace:list`. On an empty database this inserts nothing.
INSERT INTO "workspaces" ("public_id")
SELECT 'legacy-' || md5(random()::text || clock_timestamp()::text)
WHERE EXISTS (SELECT 1 FROM "data_sources") OR EXISTS (SELECT 1 FROM "imports");--> statement-breakpoint
UPDATE "data_sources" SET "workspace_id" = (SELECT min("id") FROM "workspaces") WHERE "workspace_id" IS NULL;--> statement-breakpoint
UPDATE "imports" SET "workspace_id" = (SELECT min("id") FROM "workspaces") WHERE "workspace_id" IS NULL;--> statement-breakpoint
ALTER TABLE "data_sources" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "imports" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "workspaces_last_seen_idx" ON "workspaces" USING btree ("last_seen_at");--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "data_sources_workspace_slug_uq" ON "data_sources" USING btree ("workspace_id","slug");--> statement-breakpoint
CREATE INDEX "imports_workspace_sha_idx" ON "imports" USING btree ("workspace_id","file_sha256");--> statement-breakpoint
CREATE INDEX "imports_workspace_started_idx" ON "imports" USING btree ("workspace_id","started_at");