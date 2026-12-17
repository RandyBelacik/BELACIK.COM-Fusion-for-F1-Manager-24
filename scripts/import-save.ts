/**
 * Local import helper: npm run import:save -- <path-to-save> [--career "My career"]
 * Runs on your machine against DATABASE_URL (or the embedded dev database). Use this for saves
 * larger than the hosted upload limit.
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { closeDb, getDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { importFile } from "../src/ingestion/import-service";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const careerIdx = args.indexOf("--career");
const careerName = careerIdx >= 0 ? args[careerIdx + 1] : undefined;
if (!file) {
  console.error('Usage: npm run import:save -- <file.sav> [--career "Career name"]');
  process.exit(2);
}
const info = await stat(file);
if (!info.isFile()) throw new Error(`${file} is not a file`);
const db = await getDb();
await runMigrations(db);
const outcome = await importFile(db, { name: path.basename(file), bytes: await readFile(file) }, { careerName });
console.log(JSON.stringify(outcome, null, 2));
await closeDb();
if (outcome.status === "failed") process.exit(1);
