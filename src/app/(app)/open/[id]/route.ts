import { NextResponse, type NextRequest } from "next/server";
import { openWorkspace } from "@/lib/workspace";

/** Private link: switches this browser to the workspace and opens its dashboard. */
export async function GET(request: NextRequest, ctx: RouteContext<"/open/[id]">) {
  const { id } = await ctx.params;
  const ws = await openWorkspace(id);
  const target = new URL(ws ? "/dashboard" : "/data/sources?link=unknown", request.url);
  const res = NextResponse.redirect(target, 303);
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
