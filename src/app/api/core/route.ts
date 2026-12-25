import { connection, NextResponse, type NextRequest } from "next/server";
import { parseSeasonId } from "@/lib/context";
import { HISTORY_COOKIE, usesReal } from "@/lib/reference/load";
import { careerArchive, careerText } from "@/services/core";
import { listComparable, resolveSeason } from "@/services/data";

/** One career as a graph, for the Core. `part=archive` answers with the tables of its save instead, `part=careers` with the careers of the workspace. Workspace-scoped, never cached. */
export async function GET(req: NextRequest) {
  await connection();
  const headers = { "Cache-Control": "private, no-store" };
  if (req.nextUrl.searchParams.get("part") === "careers") return NextResponse.json(await listComparable(), { headers });
  const { season } = await resolveSeason(req.nextUrl.searchParams.get("season") ?? undefined);
  const source = parseSeasonId(req.nextUrl.searchParams.get("source")) ?? season?.sourceId;
  if (source == null) return NextResponse.json({ error: "No career in this workspace" }, { status: 404, headers });
  const archive = req.nextUrl.searchParams.get("part") === "archive" ? await careerArchive(source) : null;
  const body = req.nextUrl.searchParams.get("part") === "archive" ? archive && JSON.stringify(archive) : await careerText(source, usesReal(req.cookies.get(HISTORY_COOKIE)?.value));
  // Sent as a stream: a long career can pass the size a host allows for a response in one piece.
  return body ? new Response(new Blob([body]).stream(), { headers: { ...headers, "Content-Type": "application/json" } }) : NextResponse.json({ error: "No such career in this workspace" }, { status: 404, headers });
}
