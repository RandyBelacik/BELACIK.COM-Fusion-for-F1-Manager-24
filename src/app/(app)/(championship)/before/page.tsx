import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type CSSProperties } from "react";
import { BeforeSwitch, ShowChosen } from "@/components/before/before-switch";
import { RealSwitch } from "@/components/before/real-switch";
import { FinalTable, PastRacesTable, PastMatrix, PastTotalsTable } from "@/components/before/tables";
import { Welcome } from "@/components/layout/welcome";
import { BeforeLight } from "@/components/stage/before-light";
import { rootsOf } from "@/components/stage/people";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-people.css";
import { StatTable } from "@/components/tables/stat-table";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Rivals } from "@/components/stage/versus";
import { teamColor } from "@/lib/color";
import { driverName, fmtPoints } from "@/lib/format";
import { countCell, EARLIER_NOTE } from "@/components/ui/span-links";
import { priorOf, reachBack, ZERO } from "@/lib/analytics/earlier";
import { listEarlier, listFinals, listPastResults, listPastTotals } from "@/services/before";
import { listDriversOfSource, listSeasons, listTeamsOfSource, resolveSeason } from "@/services/data";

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
  const { season: context, view } = await resolveSeason(sp.season, "/before");
  if (!context) return <Welcome />;
  const career = context.sourceId;
  const [finals, results, totals, earlier, people, crews, all] = await Promise.all([listFinals(career), listPastResults(career), listPastTotals(career), listEarlier(career), listDriversOfSource(career), listTeamsOfSource(career), listSeasons()]);
  const own = all.filter((s) => s.sourceId === career).sort((a, b) => a.year - b.year);
  const years = [...new Set([...finals.map((f) => f.season), ...results.map((r) => r.season)])].sort((a, b) => a - b);
  const wanted = Number(sp.year);
  const year = years.includes(wanted) ? wanted : years.at(-1);
  const champion = (y: number, of: string) => finals.find((f) => f.season === y && f.championship === of && f.position === 1);
  const inYear = results.filter((r) => r.season === year);
  const table = (of: "driver" | "constructor") => finals.filter((f) => f.season === year && f.championship === of);

  const [first, second] = [1, 2].map((p) => table("driver").find((f) => f.position === p));
  const rival = (f: (typeof finals)[number]) => { const cut = f.name.lastIndexOf(" "); const car = inYear.findLast((r) => r.name === f.name); return { first: cut > 0 ? f.name.slice(0, cut) : undefined, name: f.name.slice(cut + 1), color: car?.teamColor ?? f.teamColor, note: car?.teamName ?? f.teamName ?? undefined }; };

  // Everyone still in the save, up to the first race of the career: the real results, or the totals of the save.
  const life = (of: "drivers" | "teams", names: Map<number, { v: string; color?: string | null }>, href: (id: number) => string) =>
    [...earlier[of]].flatMap(([id, e]) => {
      const name = names.get(id);
      const t = reachBack(ZERO, e, "all");
      if (!name || !((t.v.starts ?? 0) > 0 || (t.v.points ?? 0) > 0)) return [];
      const when = (k: "starts" | "wins") => { const f = priorOf(e, k, earlier.kept).first; return f ? { v: f.year, t: f.race ? `${f.year} ${f.race}` : String(f.year), title: f.date ?? undefined } : null; };
      const lost = (k: "wins") => { const l = priorOf(e, k, earlier.kept).last; return l ? { v: l.year, t: l.race ? `${l.year} ${l.race}` : String(l.year), title: l.date ?? undefined } : null; };
      return [{ id, t, cells: { name: { ...name, href: href(id) }, starts: countCell(t, "starts"), wins: countCell(t, "wins"), podiums: countCell(t, "podiums"), poles: countCell(t, "poles"), laps: countCell(t, "fastestLaps"), titles: countCell(t, "titles"), points: countCell(t, "points"), first: when("starts"), won: when("wins"), last: lost("wins") } }];
    }).sort((a, b) => (b.t.v.wins ?? 0) - (a.t.v.wins ?? 0) || (b.t.v.podiums ?? 0) - (a.t.v.podiums ?? 0) || (b.t.v.points ?? 0) - (a.t.v.points ?? 0));
  const lives = (of: "drivers" | "teams", rows: ReturnType<typeof life>) => rows.length > 0 && (
    <StatTable
      id={`before-${of}`}
      title={of === "drivers" ? "Drivers up to the career" : "Constructors up to the career"}
      noun={of === "drivers" ? ["driver", "drivers"] : ["constructor", "constructors"]}
      columns={[
        { key: "name", label: of === "drivers" ? "Driver" : "Constructor", strong: true },
        { key: "titles", label: "Titles", format: "int" },
        { key: "starts", label: of === "drivers" ? "Starts" : "Races", format: "int" },
        { key: "wins", label: "Wins", format: "int" },
        { key: "podiums", label: "Podiums", format: "int" },
        { key: "poles", label: "Poles", format: "int" },
        { key: "laps", label: "Fastest laps", format: "int", priority: 3 },
        { key: "points", label: "Points", format: "points" },
        { key: "first", label: "First race", mute: true, priority: 3 },
        { key: "won", label: "First win", mute: true, priority: 2 },
        { key: "last", label: "Latest win", mute: true, priority: 3 },
      ]}
      rows={rows.map(({ id, cells }) => ({ id, cells }))}
      source={earlier.real ? `Real results from F1DB (CC BY 4.0), matched by birthday and name.${of === "teams" ? " A constructor is matched by its place and points in the final tables, and counts under its real names of these years." : ""} They count for firsts, ages and lifetime totals, never for a figure of the career.` : `The save's own totals; they can end before the last season of the tables above. ${EARLIER_NOTE}`}
    />
  );
  const drivers = lives("drivers", life("drivers", new Map(people.map((d) => [d.id, { v: driverName(d) }])), (id) => `/drivers/${id}?tab=career`));
  const constructors = lives("teams", life("teams", new Map(crews.map((t) => [t.id, { v: t.name, color: t.color }])), (id) => `/teams/${id}?tab=history`));

  const roots = own[0] ? rootsOf(earlier.teams, crews, own[0].year) : null;
  const seen = [years[0], roots?.first].filter((y): y is number => y != null);

  return (
    <>
      <Stage
        tall
        title="Before the career"
        badge={<FixtureBadge kind={context.sourceKind} />}
        kicker={seen.length ? `${Math.min(...seen)} to ${own[0] ? own[0].year - 1 : years.at(-1)}` : undefined}
        description={years.length ? `The save holds ${years[0]} to ${years.at(-1)}. None of it counts into a figure of the career${earlier.real ? "; firsts, ages and lifetime totals know the real races too" : ""}.` : "What the save holds from the time before the first race."}
        meta={[
          { label: "Seasons in the save", value: years.length || null },
          { label: "Races", value: new Set(results.map((r) => r.raceId)).size || null },
          { label: "Results", value: results.length ? results.length.toLocaleString("en-GB") : null },
        ]}
        actions={<><RealSwitch /><BeforeSwitch /></>}
        art={roots && <BeforeLight data={roots} label={`${roots.of === "wins" ? "Wins" : "Points"} of the constructors in every season from ${roots.first} to the start of the career in ${roots.began}. The tables below hold the same.`} />}
        reads={roots && (roots.of === "wins" ? `Each layer is a real season (F1DB), ${roots.first} far away, the last one before the career in front. The higher the peak, the more wins; a dot marks the champion.` : "Each layer is a season the save holds, the last one before the career in front. The higher the peak, the more points; a dot marks the champion.")}
      />
      {years.length > 0 && (
        <nav aria-label="Season" className="years"><ShowChosen />
          <ol>
            {years.map((y) => {
              const [d, t] = [champion(y, "driver"), champion(y, "constructor")];
              return (
                <li key={y}>
                  <Link href={`/before?year=${y}&season=${view}`} aria-current={y === year ? "true" : undefined} scroll={false} style={{ "--c": teamColor(t?.teamColor ?? null) } as CSSProperties}>
                    <b>{y}</b>
                    <span>{d?.name ?? "—"}</span>
                    <span>{t?.teamName ?? "—"}</span>
                  </Link>
                </li>
              );
            })}
            {own.map((s, i) => (
              <li key={s.id} className="is-career">
                <Link href={`/seasons/${s.id}`}><b>{s.year}</b><span>{i ? "Career season" : "The career begins"}</span></Link>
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
        <div className="space-y-14">
          {first && second && first.points != null && second.points != null && (
            <Rivals title={`The championship of ${year}`} a={rival(first)} b={rival(second)} score={{ label: "points", a: first.points, b: second.points, text: fmtPoints, note: first.points > second.points ? `${fmtPoints(first.points - second.points)} apart` : undefined }} />
          )}
          {year != null && (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-14 xl:grid-cols-2">
              <FinalTable year={year} of="driver" rows={table("driver")} />
              <FinalTable year={year} of="constructor" rows={table("constructor")} />
            </div>
          )}
          {year != null && inYear.length > 0 && <PastRacesTable year={year} results={inYear} />}
          {year != null && inYear.length > 0 && <PastMatrix year={year} results={inYear} finals={table("driver")} />}
          {drivers}
          {constructors || (totals.length > 0 && <PastTotalsTable totals={totals} />)}
        </div>
      )}
    </>
  );
}
