/** Lists workspaces with their careers and private links: npm run workspace:list */
import { asc, eq, sql } from "drizzle-orm";
import { closeDb, getDb } from "../src/db/client";
import { dataSources, workspaces } from "../src/db/schema";
import { workspaceLink } from "./workspace-arg";

const db = await getDb();
const rows = await db
  .select({
    id: workspaces.id,
    publicId: workspaces.publicId,
    lastSeenAt: workspaces.lastSeenAt,
    careers: sql<string>`coalesce(string_agg(${dataSources.name}, ', '), '')`,
  })
  .from(workspaces)
  .leftJoin(dataSources, eq(dataSources.workspaceId, workspaces.id))
  .groupBy(workspaces.id)
  .orderBy(asc(workspaces.id));
for (const r of rows) console.log(`#${r.id}  last seen ${r.lastSeenAt.toISOString().slice(0, 10)}  ${workspaceLink(r)}  ${r.careers}`);
if (!rows.length) console.log("No workspaces.");
await closeDb();
