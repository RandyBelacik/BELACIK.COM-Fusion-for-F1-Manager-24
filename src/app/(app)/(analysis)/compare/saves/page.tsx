import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { SavesView } from "./saves-view";

export const metadata: Metadata = { title: "Compare saves" };

export default function CompareSavesPage(props: PageProps<"/compare/saves">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Saves searchParams={props.searchParams} />
    </Suspense>
  );
}

const careerOf = (v: string | string[] | undefined) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? v : undefined);

/** Works without a stored career too: both sides can be files that are only opened in the browser. */
async function Saves({ searchParams }: { searchParams: PageProps<"/compare/saves">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season } = await resolveSeason(sp.season);
  return (
    <>
      <PageHeader title="Compare saves" description="Two careers side by side, matched by name. A save opened here stays in this browser." />
      <SavesView a={careerOf(sp.a) ?? (season ? String(season.sourceId) : undefined)} b={careerOf(sp.b)} inView={season ? String(season.sourceId) : null} />
    </>
  );
}
