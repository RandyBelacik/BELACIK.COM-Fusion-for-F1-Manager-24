import path from "node:path";
import type { Db } from "./client";

/** Applies the SQL migrations in ./drizzle with the migrator matching the active driver. */
export async function runMigrations(db: Db): Promise<void> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (process.env.DATABASE_URL) {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db as never, { migrationsFolder });
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db as never, { migrationsFolder });
  }
}
