import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Welcome } from "@/components/layout/welcome";
import { Stage } from "@/components/stage/stage";
import { PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { PosterView } from "./poster-view";
import "@/components/stage/stage-people.css";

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
      <Stage title="Posters" kicker={whole ? "Entire career" : String(season.year)} description="The career, a season, a race, a driver or a constructor as one picture. Twenty-six designs, all drawn from the results." />
      <div className="people-room"><PosterView key={`${season.sourceId} ${whole ? "all" : season.year}`} career={season.sourceId} year={whole ? undefined : String(season.year)} of={typeof sp.of === "string" ? sp.of.slice(0, 40) : undefined} design={typeof sp.design === "string" ? sp.design.slice(0, 20) : undefined} /></div>
    </>
  );
}
