import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import clsx from "clsx";
import { BeforeSwitch, ShowChosen } from "@/components/before/before-switch";
import { FinalTable, PastRacesTable, PastMatrix, PastTotalsTable } from "@/components/before/tables";
import { PageHeader } from "@/components/layout/page-header";
import { SeasonInView } from "@/components/layout/season-in-view";
import { StatTable } from "@/components/tables/stat-table";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { teamColor } from "@/lib/color";
import { driverName } from "@/lib/format";
import { listDriverTotalsBefore, listPastResults, listPastStandings, listPastTotals } from "@/services/before";
import { listSeasons, resolveSeason } from "@/services/data";

export const metadata: Metadata = { title: "Before the career" };

export default function BeforePage(props: PageProps<"/before">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Before searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Before({ searchParams }: Pick<PageProps<"/before">, "searchParams">) {
  await connection();
  const sp = await searchParams;
  const { season: context } = await resolveSeason(sp.season);
  if (!context) {
    return (
      <>
        <PageHeader title="Before the career" />
        <EmptyState title="No career yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  const career = context.sourceId;
  const [finals, results, totals, people, all] = await Promise.all([listPastStandings(career), listPastResults(career), listPastTotals(career), listDriverTotalsBefore(career), listSeasons()]);
  const own = all.filter((s) => s.sourceId === career).sort((a, b) => a.year - b.year);
  const years = [...new Set([...finals.map((f) => f.season), ...results.map((r) => r.season)])].sort((a, b) => a - b);
  const wanted = Number(sp.year);
  const year = years.includes(wanted) ? wanted : years.at(-1);
  const champion = (y: number, of: string) => finals.find((f) => f.season === y && f.championship === of && f.position === 1);
  const inYear = results.filter((r) => r.season === year);
  const table = (of: "driver" | "constructor") => finals.filter((f) => f.season === year && f.championship === of);

  const drivers = people.length > 0 && (
              <StatTable
                id="before-people"
                title="Drivers before the career"
                noun={["driver", "drivers"]}
                columns={[
                  { key: "driver", label: "Driver", strong: true },
                  { key: "starts", label: "Starts", format: "int" },
                  { key: "wins", label: "Wins", format: "int" },
                  { key: "podiums", label: "Podiums", format: "int", priority: 2 },
                  { key: "poles", label: "Poles", format: "int", priority: 2 },
                  { key: "titles", label: "Titles", format: "int" },
                  { key: "first", label: "First race", align: "right", mute: true, priority: 3 },
                ]}
                rows={[...people].sort((a, b) => b.r.wins - a.r.wins || b.r.podiums - a.r.podiums || b.r.starts - a.r.starts).map((x) => ({ id: x.r.id, cells: { driver: { v: driverName(x), href: `/drivers/${x.r.driverId}?tab=career` }, starts: x.r.starts, wins: x.r.wins, podiums: x.r.podiums, poles: x.r.poles, titles: x.r.championships, first: x.r.firstRaceYear || null } }))}
                source="Formula 1 only, for the drivers the game still has. The game's own totals; they can end before the last season of the tables above."
              />
            );

  return (
    <>
      <SeasonInView seasonId={context.id} />
      <PageHeader
        title={<>Before the career <FixtureBadge kind={context.sourceKind} /></>}
        description={years.length ? `What the save holds from ${years[0]} to ${years.at(-1)}. It never counts into a figure of the career.` : "What the save holds from the time before the first race."}
        meta={[
          { label: "Seasons", value: years.length || null },
          { label: "Races", value: new Set(results.map((r) => r.raceId)).size || null },
          { label: "Results", value: results.length ? results.length.toLocaleString("en-GB") : null },
        ]}
        actions={<BeforeSwitch />}
      />
      {years.length > 0 && (
        <nav aria-label="Season" className="past-line"><ShowChosen />
          <ol>
            {years.map((y) => {
              const [d, t] = [champion(y, "driver"), champion(y, "constructor")];
              return (
                <li key={y}>
                  <Link href={`/before?year=${y}&season=${context.id}`} aria-current={y === year ? "true" : undefined} scroll={false} className={clsx("past-cell", y === year && "is-on")} style={{ borderTopColor: teamColor(t?.teamColor ?? null) }}>
                    <b className="display">{y}</b>
                    <span>{d?.name ?? "—"}</span>
                    <span>{t?.teamName ?? "—"}</span>
                  </Link>
                </li>
              );
            })}
            <li className="past-start"><span>Career begins</span></li>
            {own.map((s) => (
              <li key={s.id}>
                <Link href={`/seasons/${s.id}`} className="past-cell is-career"><b className="display">{s.year}</b><span>Career season</span></Link>
              </li>
            ))}
          </ol>
        </nav>
      )}
      {year == null && !totals.length ? (
        <EmptyState title="Nothing stored from before this career" action={<ButtonLink href="/data/import">Import the save again</ButtonLink>}>
          Saves imported before Build 0.1.190 were read without it. Importing the same file once more adds it and changes nothing else.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {year != null && (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
              <FinalTable year={year} of="driver" rows={table("driver")} />
              <div className="space-y-6">
                <FinalTable year={year} of="constructor" rows={table("constructor")} />
                {drivers}
              </div>
            </div>
          )}
          {year != null && inYear.length > 0 && <PastRacesTable year={year} results={inYear} />}
          {year != null && inYear.length > 0 && <PastMatrix year={year} results={inYear} finals={table("driver")} />}
          {totals.length > 0 && <PastTotalsTable totals={totals} />}
          {year == null && drivers}
        </div>
      )}
    </>
  );
}
