import { and, count, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dataSources, seasons } from "@/db/schema";

/**
 * Deletes one data source of a workspace and everything that belongs to it, in a single transaction.
 * Seasons go first (cascading to races, results and qualifying) so the RESTRICT foreign keys from
 * results to drivers/teams are satisfied when the source's drivers and teams are cascaded.
 * Import records are kept for the audit trail (their source_id becomes NULL).
 */
export async function deleteSource(db: Db, workspaceId: number, slug: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [src] = await tx
      .select({ id: dataSources.id })
      .from(dataSources)
      .where(and(eq(dataSources.workspaceId, workspaceId), eq(dataSources.slug, slug)));
    if (!src) return false;
    await tx.delete(seasons).where(eq(seasons.sourceId, src.id));
    await tx.delete(dataSources).where(eq(dataSources.id, src.id));
    return true;
  });
}

export async function countSources(db: Db, workspaceId: number): Promise<number> {
  const [row] = await db.select({ n: count() }).from(dataSources).where(eq(dataSources.workspaceId, workspaceId));
  return row.n;
}
