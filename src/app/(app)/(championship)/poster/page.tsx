import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Welcome } from "@/components/layout/welcome";
import { PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { PosterView } from "./poster-view";

export const metadata: Metadata = { title: "Posters" };

export default function PosterPage(props: PageProps<"/poster">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Posters searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Posters({ searchParams }: { searchParams: PageProps<"/poster">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole } = await resolveSeason(sp.season, "/poster");
  if (!season) return <Welcome />;
  return (
    <>
      <PageHeader title="Posters" description="The career, a season, a driver or a constructor as one picture, drawn from every race." />
      <PosterView key={`${season.sourceId} ${whole ? "all" : season.year}`} career={season.sourceId} year={whole ? undefined : String(season.year)} of={typeof sp.of === "string" ? sp.of.slice(0, 40) : undefined} />
    </>
  );
}
