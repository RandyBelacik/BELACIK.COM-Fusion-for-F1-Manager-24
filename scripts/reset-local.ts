import { rm } from "node:fs/promises";

if (process.env.DATABASE_URL) {
  console.error("Refusing to reset: DATABASE_URL is set. This script only deletes the local embedded database.");
  process.exit(1);
}
const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
await rm(dir, { recursive: true, force: true });
console.log(`Deleted local embedded database at ${dir}. Run npm run db:migrate next.`);
