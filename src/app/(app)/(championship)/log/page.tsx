import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Welcome } from "@/components/layout/welcome";
import { PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { LogView } from "./log-view";

export const metadata: Metadata = { title: "Season log" };

export default function LogPage(props: PageProps<"/log">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Log searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Log({ searchParams }: { searchParams: PageProps<"/log">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole } = await resolveSeason(sp.season, "/log");
  if (!season) return <Welcome />;
  return <LogView key={`${season.sourceId} ${whole ? "all" : season.year}`} career={season.sourceId} year={whole ? undefined : String(season.year)} />;
}
