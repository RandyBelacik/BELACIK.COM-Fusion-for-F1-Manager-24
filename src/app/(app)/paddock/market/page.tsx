import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { seatLabel } from "@/components/extended/labels";
import { MarketLight, type Lamp } from "@/components/stage/market-light";
import { StatTable } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { attributeAverage } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { ageAt, driverName, fmtMoney, fmtNumber, humanize } from "@/lib/format";
import { listDriverMarket } from "@/services/extended";
import { loadPaddock, StageFigures, StateStage } from "../shared";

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
  const signed = market.filter((m) => m.contract);
  // A light stands in the band of the year its contract ends, as high as the mean of the attributes: without either it has no place.
  const lamps: Lamp[] = signed.flatMap((m) => m.mean == null || m.contract?.endSeason == null ? [] : [{
    id: m.driver.id, name: driverName(m.driver), short: m.driver.lastName, team: m.team?.name ?? "no constructor stored", color: m.team?.color ?? null,
    mean: m.mean, salary: m.contract.salary, until: m.contract.endSeason,
  }]);
  const paid = [...lamps].filter((l) => l.salary != null).sort((a, b) => b.salary! - a.salary!)[0];
  // Who can be had when the season is over.
  const ending = year == null ? [] : seats.filter((m) => m.contract!.endSeason === year && m.mean != null);
  const floor = Math.max(0, Math.floor(Math.min(...ending.map((m) => m.mean!)) / 10) * 10 - 10);
  return (
    <>
      <StateStage
        title="Contracts and market"
        ctx={r.ctx}
        art={lamps.length > 0 && <MarketLight data={{ lamps }} label={`${lamps.length} drivers under contract as lights in bands by the year their contract ends, from ${Math.min(...lamps.map((l) => l.until))} to ${Math.max(...lamps.map((l) => l.until))}.${paid ? ` The highest salary is that of ${paid.name}.` : ""} The table below holds every value.`} />}
        reads={lamps.length > 0 && "One light per driver, in the band of the year the contract ends. The higher, the better the mean of the attributes; the stronger, the higher the salary."}
      >
        <StageFigures items={[
          { label: "Drivers with a contract", value: String(signed.length) },
          { label: `Race seats${year ? ` free after ${year}` : ""}`, value: String(year ? seats.filter((m) => m.contract!.endSeason === year).length : seats.length) },
        ]} />
      </StateStage>
      {ending.length > 0 && (
        <section className="to-be-had" aria-label={`Race seats that end in ${year}`}>
          <h2>Out of contract after {year}</h2>
          <ol>
            {ending.map((m) => (
              <li key={m.driver.id} style={{ "--c": teamColor(m.team?.color ?? null), "--v": (m.mean! - floor) / (ending[0].mean! - floor || 1) } as CSSProperties}>
                <Link href={`/drivers/${m.driver.id}?tab=contract`}>
                  <b>{driverName(m.driver)}</b>
                  <span>{m.team?.name ?? "—"}, {fmtMoney(m.contract!.salary)}</span>
                  <strong>{fmtNumber(m.mean, 1)}</strong>
                </Link>
              </li>
            ))}
          </ol>
          <p>Drivers in a race seat, the best mean of the attributes first. The light begins at {floor}.</p>
        </section>
      )}
      <StatTable
        id="market"
        level="primary"
        noun={["driver", "drivers"]}
        search="Find a driver or constructor"
        pinFirst
        sort={{ key: "salary", dir: "desc" }}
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
