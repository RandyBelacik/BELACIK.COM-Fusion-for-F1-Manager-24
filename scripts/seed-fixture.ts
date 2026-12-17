/** Loads the fictional development fixture: npm run db:seed-fixture [-- --workspace <id>] */
import { closeDb, getDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { buildDevFixture } from "../src/ingestion/adapters/dev-fixture";
import { importDataset } from "../src/ingestion/import-service";
import { workspaceFromArgs, workspaceLink } from "./workspace-arg";

const db = await getDb();
await runMigrations(db);
const ws = await workspaceFromArgs(db, process.argv.slice(2));
const outcome = await importDataset(db, ws.id, buildDevFixture(), "development-fixture");
console.log(JSON.stringify(outcome, null, 2));
console.log(`\nOpen the fixture: ${workspaceLink(ws)}`);
await closeDb();
if (outcome.status === "failed") process.exit(1);
