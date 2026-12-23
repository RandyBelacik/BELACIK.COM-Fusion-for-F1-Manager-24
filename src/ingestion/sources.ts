import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dataSources, imports } from "@/db/schema";
import { dropSource } from "./career";

/**
 * Deletes one data source of a workspace and everything that belongs to it, in a single transaction.
 * The records of its imports go too, with their file profiles, and so do those of repeated uploads of the same files.
 */
export async function deleteSource(db: Db, workspaceId: number, slug: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [src] = await tx
      .select({ id: dataSources.id })
      .from(dataSources)
      .where(and(eq(dataSources.workspaceId, workspaceId), eq(dataSources.slug, slug)));
    if (!src) return false;
    const files = await tx.select({ sha: imports.fileSha256 }).from(imports).where(eq(imports.sourceId, src.id));
    if (files.length) await tx.delete(imports).where(and(eq(imports.workspaceId, workspaceId), inArray(imports.fileSha256, files.map((f) => f.sha))));
    await dropSource(tx as unknown as Db, src.id);
    return true;
  });
}

