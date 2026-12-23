import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Welcome } from "@/components/layout/welcome";
import { PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { PatternsView } from "./patterns-view";

export const metadata: Metadata = { title: "Patterns" };

export default function PatternsPage(props: PageProps<"/patterns">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Patterns searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Patterns({ searchParams }: { searchParams: PageProps<"/patterns">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season } = await resolveSeason(sp.season);
  if (!season) return <Welcome />;
  return (
    <>
      <PageHeader title="Patterns" description="What the results show when they are read together: ratings, duels, streaks, weather and the worth of a grid place." />
      <PatternsView key={season.id} career={season.sourceId} season={season.id} year={String(season.year)} show={typeof sp.show === "string" ? sp.show.slice(0, 300) : undefined} />
    </>
  );
}
