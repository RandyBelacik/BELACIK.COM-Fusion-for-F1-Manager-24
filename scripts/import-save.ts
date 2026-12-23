/**
 * Local import helper: npm run import:save -- <path-to-save> [--career "My career"] [--workspace <id>] [--replace | --separate]
 * Runs on your machine against DATABASE_URL (or the embedded dev database). Without --workspace a
 * new private workspace is created; open the printed link to see the data. The file is added to the career it
 * belongs to; --replace puts it in the place of the newest career instead, --separate beside the others.
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { closeDb, getDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { listCareers, type ImportChoice } from "../src/ingestion/career";
import { importFile } from "../src/ingestion/import-service";
import { workspaceFromArgs, workspaceLink } from "./workspace-arg";

const args = process.argv.slice(2);
const valueFlags = new Set(["--career", "--workspace"]);
const file = args.find((a, i) => !a.startsWith("--") && !valueFlags.has(args[i - 1]));
const careerIdx = args.indexOf("--career");
const careerName = careerIdx >= 0 ? args[careerIdx + 1] : undefined;
if (!file) {
  console.error('Usage: npm run import:save -- <file.sav> [--career "Career name"] [--workspace <id>] [--replace | --separate]');
  process.exit(2);
}
const info = await stat(file);
if (!info.isFile()) throw new Error(`${file} is not a file`);
const db = await getDb();
await runMigrations(db);
const ws = await workspaceFromArgs(db, args);
const choice: ImportChoice = args.includes("--replace") ? { mode: "replace", target: (await listCareers(db, ws.id))[0]?.id ?? null } : { mode: args.includes("--separate") ? "separate" : "merge" };
const outcome = await importFile(db, ws.id, { name: path.basename(file), bytes: await readFile(file) }, { careerName }, choice);
console.log(JSON.stringify(outcome, null, 2));
console.log(`\nOpen your data: ${workspaceLink(ws)}`);
await closeDb();
if (outcome.status === "failed") process.exit(1);
