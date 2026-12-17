import type { Db } from "../src/db/client";
import { createWorkspace, findWorkspace, type Workspace } from "../src/ingestion/workspaces";

/** `--workspace <id>` selects an existing workspace; without it a new one is created. */
export async function workspaceFromArgs(db: Db, args: string[]): Promise<Workspace> {
  const i = args.indexOf("--workspace");
  if (i >= 0) {
    const ws = await findWorkspace(db, args[i + 1] ?? "");
    if (!ws) {
      console.error("Workspace not found. Copy the id from your private link (…/open/<id>).");
      process.exit(2);
    }
    return ws;
  }
  return createWorkspace(db);
}

export function workspaceLink(ws: Workspace): string {
  return `${process.env.APP_URL ?? "http://localhost:3000"}/open/${ws.publicId}`;
}
