/**
 * The current visitor's workspace, carried in an httpOnly cookie. Pages read it; only server
 * actions and route handlers create it (cookies can only be set there).
 */
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db/client";
import { createWorkspace, findWorkspace, hasCareers, purgeStaleWorkspaces, touchWorkspace, visitWorkspace, WORKSPACE_RETENTION_DAYS, type Workspace } from "@/ingestion/workspaces";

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
  const ws = await visitWorkspace(db, publicId);
  if (!ws) return null;
  if (ws.due) await touchWorkspace(db, ws.id);
  return { id: ws.id, publicId: ws.publicId };
});

/** Extends the cookie, so that a workspace in regular use never drops out of the browser. */
export async function renewWorkspaceCookie(ws: Workspace): Promise<void> {
  (await cookies()).set(WORKSPACE_COOKIE, ws.publicId, cookieOptions);
}

/** For server actions: the current workspace, creating one (and its cookie) on first use. */
export async function ensureWorkspace(): Promise<Workspace> {
  // The current workspace first: looking it up counts as a visit, so the clean-up cannot take it.
  const existing = await getCurrentWorkspace();
  const db = await getDb();
  await purgeStaleWorkspaces(db);
  if (existing) {
    await renewWorkspaceCookie(existing);
    return existing;
  }
  const ws = await createWorkspace(db);
  (await cookies()).set(WORKSPACE_COOKIE, ws.publicId, cookieOptions);
  return ws;
}

/**
 * For private links: switches this browser to an existing workspace. A link can come from anyone, so it does not
 * silently replace a different workspace that holds careers; `confirmed` is set once the visitor agreed.
 */
export async function openWorkspace(publicId: string, confirmed = false): Promise<Workspace | "confirm" | null> {
  const db = await getDb();
  const ws = await findWorkspace(db, publicId);
  if (!ws) return null;
  const current = confirmed ? null : await getCurrentWorkspace();
  if (current && current.id !== ws.id && (await hasCareers(db, current.id))) return "confirm";
  await touchWorkspace(db, ws.id);
  (await cookies()).set(WORKSPACE_COOKIE, ws.publicId, cookieOptions);
  return ws;
}

export async function forgetWorkspace(): Promise<void> {
  (await cookies()).delete(WORKSPACE_COOKIE);
}
