import { connection, NextResponse } from "next/server";
import { searchIndex } from "@/services/data";

/** Index for the global search (Ctrl+K). Scoped to the visitor's workspace cookie; never cached. */
export async function GET() {
  await connection();
  const items = await searchIndex();
  return NextResponse.json({ items }, { headers: { "Cache-Control": "private, no-store" } });
}
