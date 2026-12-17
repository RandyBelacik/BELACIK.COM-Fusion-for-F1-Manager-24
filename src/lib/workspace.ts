/**
 * The current visitor's workspace, carried in an httpOnly cookie. Pages read it; only server
 * actions and route handlers create it (cookies can only be set there).
 */
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db/client";
import { createWorkspace, findWorkspace, purgeStaleWorkspaces, touchWorkspace, WORKSPACE_RETENTION_DAYS, type Workspace } from "@/ingestion/workspaces";

export const WORKSPACE_COOKIE = "ml_workspace";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: WORKSPACE_RETENTION_DAYS * 86_400,
};

/** The workspace of this request, or null for a first-time visitor. Cached per request. */
export const getCurrentWorkspace = cache(async (): Promise<Workspace | null> => {
  const publicId = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  if (!publicId) return null;
  const db = await getDb();
  const ws = await findWorkspace(db, publicId);
  if (ws) await touchWorkspace(db, ws.id);
  return ws ?? null;
});

/** For server actions: the current workspace, creating one (and its cookie) on first use. */
export async function ensureWorkspace(): Promise<Workspace> {
  const existing = await getCurrentWorkspace();
  if (existing) return existing;
  const db = await getDb();
  await purgeStaleWorkspaces(db);
  const ws = await createWorkspace(db);
  (await cookies()).set(WORKSPACE_COOKIE, ws.publicId, cookieOptions);
  return ws;
}

/** For the /open/[id] route: switches this browser to an existing workspace. */
export async function openWorkspace(publicId: string): Promise<Workspace | null> {
  const db = await getDb();
  const ws = await findWorkspace(db, publicId);
  if (!ws) return null;
  await touchWorkspace(db, ws.id);
  (await cookies()).set(WORKSPACE_COOKIE, ws.publicId, cookieOptions);
  return ws;
}

export async function forgetWorkspace(): Promise<void> {
  (await cookies()).delete(WORKSPACE_COOKIE);
}
