/**
 * Workspaces: one visitor's private set of imports, identified by a secret link (no accounts).
 * Framework-independent so the CLI and tests can use it; the cookie handling is in src/lib/workspace.ts.
 */
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dataSources, seasons, workspaces } from "@/db/schema";

/** Workspaces not opened for this long are deleted with everything in them. */
export const WORKSPACE_RETENTION_DAYS = Number(process.env.WORKSPACE_RETENTION_DAYS ?? 90);
export const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export type Workspace = { id: number; publicId: string };

/** 128 random bits, base64url: unguessable, safe in URLs and cookies. */
export function newPublicId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Buffer.from(bytes).toString("base64url");
}

export async function createWorkspace(db: Db): Promise<Workspace> {
  const [ws] = await db.insert(workspaces).values({ publicId: newPublicId() }).returning({ id: workspaces.id, publicId: workspaces.publicId });
  return ws;
}

/** The error of a failed query contains its values, and this one is the key: it must not reach a log. */
const hidden = (e: Error): never => {
  throw new Error(`The workspace could not be looked up (${(e.cause as { code?: string } | undefined)?.code ?? "no connection"}).`);
};

export async function findWorkspace(db: Db, publicId: string): Promise<Workspace | undefined> {
  if (!PUBLIC_ID_PATTERN.test(publicId)) return undefined;
  const [ws] = await db
    .select({ id: workspaces.id, publicId: workspaces.publicId })
    .from(workspaces)
    .where(eq(workspaces.publicId, publicId))
    .catch(hidden);
  return ws;
}

export async function hasCareers(db: Db, id: number): Promise<boolean> {
  return (await db.select({ id: dataSources.id }).from(dataSources).where(eq(dataSources.workspaceId, id)).limit(1)).length > 0;
}

/** The workspace of a secret link, and whether its last visit is long enough ago to be noted again: most requests need no write. */
export async function visitWorkspace(db: Db, publicId: string): Promise<(Workspace & { due: boolean }) | undefined> {
  if (!PUBLIC_ID_PATTERN.test(publicId)) return undefined;
  const [ws] = await db
    .select({ id: workspaces.id, publicId: workspaces.publicId, due: sql<boolean>`${workspaces.lastSeenAt} < now() - interval '1 hour'` })
    .from(workspaces)
    .where(eq(workspaces.publicId, publicId))
    .catch(hidden);
  return ws;
}

/** Records a visit; asked for once an hour at most (`due`), to keep reads cheap. */
export async function touchWorkspace(db: Db, id: number): Promise<void> {
  await db
    .update(workspaces)
    .set({ lastSeenAt: new Date() })
    .where(and(eq(workspaces.id, id), lt(workspaces.lastSeenAt, sql`now() - interval '1 hour'`)));
}

/**
 * Deletes workspaces and all their data in one transaction. Seasons go first so the RESTRICT
 * foreign keys from results to drivers/teams hold when sources cascade (see deleteSource).
 */
export async function deleteWorkspaces(db: Db, ids: number[]): Promise<number> {
  if (!ids.length) return 0;
  return db.transaction(async (tx) => {
    const sources = tx.select({ id: dataSources.id }).from(dataSources).where(inArray(dataSources.workspaceId, ids));
    await tx.delete(seasons).where(inArray(seasons.sourceId, sources));
    const deleted = await tx.delete(workspaces).where(inArray(workspaces.id, ids)).returning({ id: workspaces.id });
    return deleted.length;
  });
}

/** Removes workspaces unused for WORKSPACE_RETENTION_DAYS (bounded per call). */
export async function purgeStaleWorkspaces(db: Db, limit = 5): Promise<number> {
  const stale = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(lt(workspaces.lastSeenAt, sql`now() - make_interval(days => ${WORKSPACE_RETENTION_DAYS})`))
    .limit(limit);
  return deleteWorkspaces(
    db,
    stale.map((w) => w.id),
  );
}
