/**
 * Database connection.
 *
 * - DATABASE_URL set  -> PostgreSQL over TCP via postgres.js (Neon, Supabase, local Postgres).
 * - DATABASE_URL unset -> embedded PostgreSQL (PGlite) persisted in ./.data/pglite, for local
 *   development and tests only. Production refuses to start without DATABASE_URL, because a
 *   serverless filesystem is not persistent.
 */
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

type Holder = { db?: Promise<Db>; close?: () => Promise<void> };
const g = globalThis as typeof globalThis & { __motorsportLensDb?: Holder };

export function getDb(): Promise<Db> {
  g.__motorsportLensDb ??= {};
  const holder = g.__motorsportLensDb;
  holder.db ??= createDb(holder);
  return holder.db;
}

export async function closeDb(): Promise<void> {
  const holder = g.__motorsportLensDb;
  if (holder?.close) await holder.close();
  delete g.__motorsportLensDb;
}

async function createDb(holder: Holder): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // prepare:false keeps the client compatible with transaction-mode poolers (Neon/Supabase pooled URLs).
    const client = postgres(url, { max: Number(process.env.DATABASE_POOL_MAX ?? 5), prepare: false });
    holder.close = () => client.end();
    return drizzle(client, { schema }) as unknown as Db;
  }
  if (process.env.NODE_ENV === "production" && process.env.MOTORSPORT_LENS_ALLOW_EMBEDDED_DB !== "1") {
    throw new Error("DATABASE_URL is not set. Configure a PostgreSQL connection string for production.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const dataDir = process.env.PGLITE_DIR ?? "./.data/pglite";
  if (dataDir !== "memory://") {
    const { mkdir } = await import("node:fs/promises");
    await mkdir(dataDir, { recursive: true });
  }
  const client = dataDir === "memory://" ? new PGlite() : new PGlite(dataDir);
  holder.close = () => client.close();
  return drizzle(client, { schema }) as unknown as Db;
}
