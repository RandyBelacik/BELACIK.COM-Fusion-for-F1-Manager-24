import { connection } from "next/server";
import { FlaskConical } from "lucide-react";
import Link from "next/link";
import { hasFixtureData } from "@/services/data";

/** Persistent notice whenever fictional development data is in the database. */
export async function FixtureBanner() {
  await connection();
  let fixture = false;
  try {
    fixture = await hasFixtureData();
  } catch {
    return null;
  }
  if (!fixture) return null;
  return (
    <div role="note" className="flex items-center gap-2 border-b border-warn/25 bg-warn/[0.07] px-6 py-1.5 text-xs text-warn">
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span>
        <strong className="font-semibold">Development fixture loaded.</strong> Entries marked{" "}
        <span className="rounded-sm border border-warn/40 px-1 font-mono text-[10px]">FIXTURE</span> are fictional test data, not game or real-world results.{" "}
        <Link href="/data/sources" className="underline decoration-warn/40 underline-offset-2 hover:decoration-warn">
          Manage sources
        </Link>
      </span>
    </div>
  );
}
