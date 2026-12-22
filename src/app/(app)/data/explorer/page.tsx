import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Explorer } from "@/components/explorer/explorer";
import { Skeleton } from "@/components/ui/misc";
import { importedFiles } from "@/services/data";

export const metadata: Metadata = { title: "Data explorer" };

/** The save is opened in the visitor's browser. The database only tells which files were imported, for links to their pages. */
export default function ExplorerPage() {
  return (
    <>
      <PageHeader title="Data explorer" description="Every table, field and record of a save, as the game stored it, with what is known about each." />
      <Suspense fallback={<Skeleton className="h-[calc(100dvh-9.5rem)] min-h-[560px] w-full" />}>
        <OpenExplorer />
      </Suspense>
    </>
  );
}

async function OpenExplorer() {
  await connection();
  // The explorer needs no database, so it also works while that is unavailable.
  return <Explorer imported={await importedFiles().catch(() => ({}))} />;
}
