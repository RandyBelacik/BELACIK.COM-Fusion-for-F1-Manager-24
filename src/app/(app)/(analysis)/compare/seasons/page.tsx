import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Welcome } from "@/components/layout/welcome";
import { PageSkeleton } from "@/components/ui/misc";
import { resolveSeason } from "@/services/data";
import { SeasonsView } from "./seasons-view";

export const metadata: Metadata = { title: "Compare seasons" };

export default function CompareSeasonsPage(props: PageProps<"/compare/seasons">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Seasons searchParams={props.searchParams} />
    </Suspense>
  );
}

const year = (v: string | string[] | undefined) => (typeof v === "string" && /^\d{4}$/.test(v) ? v : undefined);

async function Seasons({ searchParams }: { searchParams: PageProps<"/compare/seasons">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season } = await resolveSeason(sp.season);
  if (!season) return <Welcome />;
  return (
    <>
      <PageHeader title="Compare seasons" description="Two seasons of the career side by side: title, form, line-up and circuits." />
      <SeasonsView key={season.sourceId} career={season.sourceId} season={season.id} a={year(sp.a)} b={year(sp.b)} view={typeof sp.view === "string" ? sp.view : undefined} />
    </>
  );
}
