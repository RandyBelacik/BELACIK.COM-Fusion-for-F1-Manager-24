import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FixtureBadge } from "@/components/ui/badge";
import { EmptyState, PageSkeleton } from "@/components/ui/misc";
import { fmtDate } from "@/lib/format";
import { listTeamsOfSource } from "@/services/data";
import { carData } from "@/services/car";
import { loadPaddock, StateStage } from "../paddock/shared";
import { CarWorkspace } from "./workspace";

export const metadata: Metadata = { title: "Car engineering" };

export default function CarPage(props: PageProps<"/car">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Car searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Car({ searchParams }: { searchParams: PageProps<"/car">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Car engineering", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, snapshot } = r.ctx;
  const [{ use, ...data }, all] = await Promise.all([carData(season.sourceId, season.id), listTeamsOfSource(season.sourceId)]);
  const teams = all.filter((t) => data.fits.some((f) => f.teamId === t.id)).map((t) => ({ id: t.id, name: t.name, color: t.color }));
  if (!teams.length)
    return (
      <>
        <StateStage title="Car engineering" ctx={r.ctx} />
        <EmptyState title="This save holds no parts on any car">Between two seasons the game can store a car without parts. A save made during a season shows them.</EmptyState>
      </>
    );
  return (
    <CarWorkspace
      key={season.sourceId}
      head={{ title: "Car engineering", kicker: snapshot.asOfDate ? `State of ${fmtDate(snapshot.asOfDate)}` : undefined, badge: <FixtureBadge kind={season.sourceKind} /> }}
      data={data}
      use={use}
      teams={teams}
      ownTeam={snapshot.playerTeamId}
      asOf={snapshot.asOfDate}
      season={{ id: season.id, year: season.year }}
      limits={{ engines: season.rules?.engineLimit ?? null, ers: season.rules?.ersLimit ?? null, gearboxes: season.rules?.gearboxLimit ?? null }}
    />
  );
}
