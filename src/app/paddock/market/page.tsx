import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { seatLabel } from "@/components/extended/labels";
import { Explain, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Stat, StatStrip } from "@/components/ui/stat";
import { attributeAverage, median } from "@/lib/analytics";
import { ageAt, fmtMoney } from "@/lib/format";
import { listDriverMarket } from "@/services/extended";
import { loadPaddock, PaddockHeader } from "../shared";
import { MarketTable, type MarketRow } from "./market-table";

export const metadata: Metadata = { title: "Driver market" };

export default function MarketPage(props: PageProps<"/paddock/market">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Market searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Market({ searchParams }: { searchParams: PageProps<"/paddock/market">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Driver market", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, all, snapshot } = r.ctx;
  const market = await listDriverMarket(season.sourceId);
  const year = snapshot.asOfDate ? Number(snapshot.asOfDate.slice(0, 4)) : null;

  const rows: MarketRow[] = market.map((m) => ({
    id: m.driver.id,
    name: `${m.driver.firstName} ${m.driver.lastName}`,
    lastName: m.driver.lastName,
    teamName: m.team?.name ?? null,
    teamColor: m.team?.color ?? null,
    seat: m.contract ? seatLabel(m.contract.positionInTeam) : null,
    age: ageAt(m.driver.dateOfBirth, snapshot.asOfDate),
    rating: attributeAverage(m.attributes),
    salary: m.contract?.salary ?? null,
    endSeason: m.contract?.endSeason ?? null,
    marketability: m.profile?.marketability ?? null,
    superLicence: m.profile?.superLicence ?? null,
  }));
  const signed = rows.filter((x) => x.teamName);
  const salaries = signed.map((x) => x.salary).filter((x): x is number => x != null);
  const top = [...signed].sort((a, b) => (b.salary ?? 0) - (a.salary ?? 0))[0];
  const expiring = signed.filter((x) => year != null && x.endSeason === year).length;

  return (
    <div className="space-y-4">
      <PaddockHeader title="Driver market" season={season} all={all} asOf={snapshot.asOfDate} />
      <StatStrip cols={4}>
        <Stat label="Drivers under F1 contract" value={signed.length} hint={`${rows.length - signed.length} without one`} />
        <Stat label="Median salary" value={fmtMoney(median(salaries))} hint="Per year" />
        <Stat label="Highest paid" value={top ? top.lastName : "—"} hint={top ? fmtMoney(top.salary) : undefined} />
        <Stat label="Contracts ending this season" value={expiring} tone={expiring ? "warn" : undefined} hint={year ? `End of ${year}` : undefined} />
      </StatStrip>
      <Panel title="All drivers" subtitle="Click a column to sort" flush>
        <MarketTable rows={rows} currentYear={year} />
      </Panel>
      <Explain>
        Rating is our own summary: the mean of the nine driver attributes stored in the save, each on a 0–100 scale. It is not the overall rating the game
        shows, whose weighting is not stored in the save. Drivers without an F1 contract are listed because they appear in this career&apos;s results or
        practice sessions.
      </Explain>
    </div>
  );
}
