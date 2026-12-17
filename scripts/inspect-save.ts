/**
 * Prints the structure of an F1 Manager save without importing it:
 * npm run inspect:save -- <file.sav> [--sample 3]
 * Use the output to verify or correct src/ingestion/adapters/f1m24/mapping.ts.
 */
import { readFile } from "node:fs/promises";
import { findSqliteDatabases } from "../src/ingestion/adapters/f1m24/unpack";
import { inflateNode } from "../src/ingestion/platform/inflate-node";
import { openSqliteNode as openSqlite } from "../src/ingestion/platform/sqlite-node";
import { listTables, queryAll } from "../src/ingestion/sqlite";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const sampleIdx = args.indexOf("--sample");
const sample = sampleIdx >= 0 ? Number(args[sampleIdx + 1]) : 0;
if (!file) {
  console.error("Usage: npm run inspect:save -- <file.sav> [--sample N] [--filter Races]");
  process.exit(2);
}
const filterIdx = args.indexOf("--filter");
const filter = filterIdx >= 0 ? args[filterIdx + 1] : undefined;
const bytes = await readFile(file);
const dbs = await findSqliteDatabases(new Uint8Array(bytes), inflateNode);
console.log(`${file}: ${bytes.length} bytes, ${dbs.length} embedded SQLite database(s)`);
for (const [i, found] of dbs.entries()) {
  console.log(`\n== database #${i + 1}: ${found.bytes.length} bytes (${found.container}${found.streamOffset != null ? ` @ ${found.streamOffset}` : ""})`);
  const db = await openSqlite(found.bytes);
  for (const t of listTables(db)) {
    if (filter && !t.name.toLowerCase().includes(filter.toLowerCase())) continue;
    console.log(`${t.name} (${t.rowCount} rows): ${t.columns.join(", ")}`);
    if (sample > 0) for (const row of queryAll(db, `SELECT * FROM "${t.name.replaceAll('"', '""')}" LIMIT ${Math.floor(sample)}`)) console.log("   ", JSON.stringify(row));
  }
  db.close();
}
