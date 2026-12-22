import { NextResponse, type NextRequest } from "next/server";
import { openWorkspace } from "@/lib/workspace";

/** Private link: switches this browser to the workspace and opens its dashboard, after a question if it already has another one. */
export async function GET(request: NextRequest, ctx: RouteContext<"/open/[id]">) {
  const { id } = await ctx.params;
  const ws = await openWorkspace(id);
  const target = new URL(ws === "confirm" ? `/open/${id}/switch` : ws ? "/dashboard" : "/data/sources?link=unknown", request.url);
  const res = NextResponse.redirect(target, 303);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex");
  return res;
}
