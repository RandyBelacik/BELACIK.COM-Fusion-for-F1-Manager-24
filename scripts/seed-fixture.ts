import { closeDb, getDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { buildDevFixture } from "../src/ingestion/adapters/dev-fixture";
import { importDataset } from "../src/ingestion/import-service";

const db = await getDb();
await runMigrations(db);
const outcome = await importDataset(db, buildDevFixture(), "development-fixture");
console.log(JSON.stringify(outcome, null, 2));
await closeDb();
if (outcome.status === "failed") process.exit(1);
