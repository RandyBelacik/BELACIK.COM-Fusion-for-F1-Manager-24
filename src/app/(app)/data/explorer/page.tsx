import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { Explorer } from "@/components/explorer/explorer";
import { Skeleton } from "@/components/ui/misc";
import { loadRegistry } from "@/ingestion/registry";
import { coverage } from "@/ingestion/registry/coverage";
import { DOMAINS } from "@/ingestion/registry/types";
import { importedFiles } from "@/services/data";

export const metadata: Metadata = { title: "Data explorer" };

/** The save is opened in the visitor's browser. The database only tells which files were imported, for links to their pages. */
export default function ExplorerPage() {
  return (
    <>
      <Stage title="Data explorer" description="Every table, field and record of a save, as the game stored it, with what is known about each." />
      <Suspense fallback={<Skeleton className="h-[calc(100dvh-9.5rem)] min-h-[560px] w-full" />}>
        <OpenExplorer />
      </Suspense>
    </>
  );
}

async function OpenExplorer() {
  await connection();
  // The explorer needs no database, so it also works while that is unavailable.
  const [imported, registry] = await Promise.all([importedFiles().catch(() => ({})), loadRegistry()]);
  const outline = coverage(registry, null)
    .domains.map((d) => ({ id: d.domain, label: d.domain === "other" ? "Other" : DOMAINS[d.domain], tables: d.tables, fields: d.fields, read: d.stages.extracted / d.fields }))
    .sort((a, b) => b.fields - a.fields);
  return <Explorer imported={imported} outline={outline} />;
}
