import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CoreBoot, CoreView } from "@/components/core/core-view";
import { Welcome } from "@/components/layout/welcome";
import { FORMATIONS } from "@/lib/core/layout";
import { resolveSeason } from "@/services/data";

export const metadata: Metadata = { title: "The Core" };

export default function CorePage(props: PageProps<"/core">) {
  return (
    <Suspense fallback={<div className="core-stage grid place-items-center"><CoreBoot /></div>}>
      <Core searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Core({ searchParams }: { searchParams: PageProps<"/core">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season } = await resolveSeason(sp.season);
  if (!season) return <Welcome />;
  const form = FORMATIONS.find((f) => f.id === sp.form)?.id ?? "reactor";
  return <CoreView key={season.sourceId} career={season.sourceId} season={season.id} start={{ form }} />;
}
