import { connection, NextResponse, type NextRequest } from "next/server";
import { importedEntities } from "@/services/data";

/**
 * Which pages belong to the ids of an imported save: the Data explorer asks for a career by the number of its
 * import, never by what was opened in it. Scoped to the visitor's workspace; never cached.
 */
export async function GET(request: NextRequest) {
  await connection();
  const source = Number(request.nextUrl.searchParams.get("source"));
  const entities = Number.isSafeInteger(source) && source > 0 ? await importedEntities(source) : null;
  return NextResponse.json(entities ?? {}, { status: entities ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
}
