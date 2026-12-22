import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { seatLabel } from "@/components/extended/labels";
import { StatTable } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { attributeAverage } from "@/lib/analytics";
import { ageAt, driverName, humanize } from "@/lib/format";
import { listDriverMarket } from "@/services/extended";
import { loadPaddock, StateHeader } from "../shared";

export const metadata: Metadata = { title: "Contracts and market" };

export default function MarketPage(props: PageProps<"/paddock/market">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Market searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Market({ searchParams }: { searchParams: PageProps<"/paddock/market">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Contracts and market", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, snapshot } = r.ctx;
  const year = snapshot.asOfDate ? Number(snapshot.asOfDate.slice(0, 4)) : null;
  const market = (await listDriverMarket(season.sourceId)).map((m) => ({ ...m, mean: attributeAverage(m.attributes) })).sort((a, b) => (b.mean ?? 0) - (a.mean ?? 0));
  const attributes = [...new Set(market.flatMap((m) => m.attributes.map((a) => a.attribute)))].sort();
  const seats = market.filter((m) => m.contract && m.contract.positionInTeam <= 2);
  return (
    <>
      <StateHeader
        title="Contracts and market"
        ctx={r.ctx}
        description={`${seats.length} race seats, ${market.filter((m) => m.contract).length} drivers with a contract${year ? `, ${seats.filter((m) => m.contract!.endSeason === year).length} race seats free after ${year}` : ""}`}
      />
      <StatTable
        id="market"
        level="primary"
        noun={["driver", "drivers"]}
        search="Find a driver or constructor"
        pinFirst
        toggles={[
          { column: "race", label: "Race seats only" },
          { column: "ending", label: `Contract ends in ${year ?? "the season"}` },
        ]}
        actions={[{ label: "Compare", href: "/compare/drivers?ids=", min: 2, max: 4 }]}
        source="Stored contracts and attributes. The mean of the attributes is our own summary, not the overall rating shown in the game, whose weights are not in the save. Seat numbers above 3 are shown as stored; their meaning is not verified."
        columns={[
          { key: "driver", label: "Driver" },
          { key: "team", label: "Constructor", filter: "All constructors", mute: true },
          { key: "seat", label: "Seat", mute: true, priority: 2 },
          { key: "race", label: "Race seat", hidden: true },
          { key: "ending", label: "Ends this season", hidden: true },
          { key: "age", label: "Age", format: "int", firstDir: "asc" },
          { key: "mean", label: "Mean of attributes", format: "dec1", strong: true },
          ...attributes.map((a) => ({ key: `a_${a}`, label: humanize(a), format: "int" as const, hidden: true })),
          { key: "improve", label: "Improvability", format: "int", priority: 3 },
          { key: "appeal", label: "Marketability", format: "int", priority: 3 },
          { key: "salary", label: "Salary", format: "money", title: "Per year" },
          { key: "end", label: "Until", align: "right", firstDir: "asc" },
          { key: "licence", label: "Super licence", priority: 3, mute: true },
        ]}
        rows={market.map((m) => ({
          id: m.driver.id,
          href: `/drivers/${m.driver.id}?tab=contract`,
          cells: {
            driver: { v: driverName(m.driver), color: m.team?.color ?? null },
            team: m.team?.name ?? null,
            seat: m.contract ? seatLabel(m.contract.positionInTeam) : null,
            race: m.contract && m.contract.positionInTeam <= 2 ? "Yes" : null,
            ending: m.contract && year != null && m.contract.endSeason === year ? "Yes" : null,
            age: ageAt(m.driver.dateOfBirth, snapshot.asOfDate),
            mean: m.mean,
            ...Object.fromEntries(m.attributes.map((a) => [`a_${a.attribute}`, a.value])),
            improve: m.profile?.improvability ?? null,
            appeal: m.profile?.marketability ?? null,
            salary: m.contract?.salary ?? null,
            end: m.contract?.endSeason ?? null,
            licence: m.profile?.superLicence == null ? null : m.profile.superLicence ? "Yes" : "No",
          },
        }))}
      />
    </>
  );
}
