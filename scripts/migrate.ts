import { closeDb, getDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";

const db = await getDb();
await runMigrations(db);
console.log(`Migrations applied (${process.env.DATABASE_URL ? "DATABASE_URL" : "embedded PGlite"}).`);
await closeDb();
