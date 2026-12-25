import { FitBox } from "@/components/ui/fit-box";
import Link from "next/link";
import { StatTable } from "@/components/tables/stat-table";
import { TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import type { EarlierSeason } from "@/lib/analytics/earlier";
import { fmtPoints } from "@/lib/format";
import type { PastResult, PastStanding, PastTotals } from "@/services/before";

const COUNTED = "The game counted these totals once, before the career, and not up to its first day: the last win it knows is stated.";
const person = (x: { name: string; driverId: number | null }) => ({ v: x.name, href: x.driverId ? `/drivers/${x.driverId}` : undefined });
const car = (x: { teamName: string | null; teamId: number | null; teamColor: string | null }) => (x.teamId ? { v: x.teamName, color: x.teamColor, href: `/teams/${x.teamId}` } : null);

/** One final championship table. Places of people the game has dropped are missing, and it says so. */
export function FinalTable({ year, of, rows }: { year: number; of: "driver" | "constructor"; rows: PastStanding[] }) {
  const last = rows.at(-1)?.position ?? 0;
  const gone = Array.from({ length: last }, (_, i) => i + 1).filter((p) => !rows.some((r) => r.position === p));
  const drivers = of === "driver";
  return (
    <StatTable
      id={`before-${of}`}
      level={drivers ? "primary" : undefined}
      title={drivers ? `Drivers, ${year}` : `Constructors, ${year}`}
      noun={drivers ? ["driver", "drivers"] : ["constructor", "constructors"]}
      columns={[
        { key: "pos", label: "Place", format: "pos" },
        { key: "name", label: drivers ? "Driver" : "Constructor", strong: true },
        ...(!drivers && rows.some((r) => r.engine) ? [{ key: "engine", label: "Engine", mute: true }] : []),
        { key: "points", label: "Points", format: "points" as const, strong: true },
      ]}
      rows={rows.map((r) => ({ id: `${of}-${r.position}-${r.name}`, cells: { pos: r.position, name: drivers ? person(r) : (car(r) ?? r.name), engine: r.engine, points: r.points } }))}
      source={[
        "The final table as the save holds it.",
        gone.length ? `Missing from it: ${gone.map((p) => `P${p}`).join(", ")}. The game drops people who have left it.` : "",
        drivers ? "" : "Constructors carry the name they have in the save today.",
      ].filter(Boolean).join(" ")}
    />
  );
}

/** The races of a season, one line each. */
export function PastRacesTable({ year, results }: { year: number; results: PastResult[] }) {
  const races = [...Map.groupBy(results, (r) => r.raceId).values()];
  const full = Math.max(...races.map((r) => r.length));
  return (
    <StatTable
      id="before-races"
      title={`Races, ${year}`}
      noun={["race", "races"]}
      columns={[
        { key: "no", label: "No.", align: "right", mute: true },
        { key: "date", label: "Date", format: "date", mute: true, priority: 2 },
        { key: "race", label: "Race", strong: true },
        { key: "p1", label: "Winner" },
        { key: "p2", label: "Second", priority: 2 },
        { key: "p3", label: "Third", priority: 2 },
        { key: "front", label: "Started first", mute: true, priority: 3 },
        { key: "rows", label: "Places stored", align: "right", mute: true, priority: 3 },
      ]}
      rows={races.map((r, i) => {
        const at = (p: number) => ((x) => (x ? person(x) : null))(r.find((x) => x.position === p));
        const front = r.filter((x) => x.grid === 1);
        return { id: r[0].raceId, cells: { no: i + 1, date: r[0].date, race: r[0].race, p1: { ...at(1), v: at(1)?.v ?? null, color: r.find((x) => x.position === 1)?.teamColor ?? undefined }, p2: at(2), p3: at(3), front: front.length === 1 ? person(front[0]) : null, rows: { v: r.length, t: r.length < full ? `${r.length} of ${full}` : String(r.length) } } };
      })}
      source="As the save holds them. For some races the game keeps the first places only, and sprints are not kept at all, so the points do not add up to the final table."
    />
  );
}

/** Every stored result of a season: a row for each driver in the order of the final table, a column for each race. */
export function PastMatrix({ year, results, finals }: { year: number; results: PastResult[]; finals: PastStanding[] }) {
  const races = [...Map.groupBy(results, (r) => r.raceId).values()];
  const place = new Map(finals.map((f) => [f.name, f]));
  const drivers = [...Map.groupBy(results, (r) => r.name)]
    .map(([name, own]) => ({ name, id: own[0].driverId, final: place.get(name), color: own.findLast((r) => r.teamColor)?.teamColor ?? null, at: new Map(own.map((r) => [r.raceId, r])), best: Math.min(...own.map((r) => r.position)) }))
    .sort((a, b) => (a.final?.position ?? 99) - (b.final?.position ?? 99) || a.best - b.best);
  return (
    <Panel title={`Every stored result, ${year}`} flush>
      <FitBox className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={`Results of ${year} by race`}>
        <table className="matrix text-[0.75rem]">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[2] text-left">Driver</th>
              {races.map((r, i) => <th key={r[0].raceId} scope="col" title={r[0].race}><span aria-hidden>{i + 1}</span><span className="sr-only">{r[0].race}</span></th>)}
              <th scope="col" className="text-right">Final pts</th>
            </tr>
          </thead>
          <tbody>
            {drivers.map((d) => (
              <tr key={d.name}>
                <th scope="row" className="sticky left-0 z-[1] bg-panel text-left font-medium">
                  <span className="flex min-h-6 items-center gap-2">
                    <span className="num w-5 text-right text-fg-3">{d.final?.position ?? "—"}</span>
                    <TeamSwatch color={d.color} />
                    {d.id ? <Link href={`/drivers/${d.id}`} className="truncate hover:text-accent">{d.name}</Link> : <span className="truncate">{d.name}</span>}
                  </span>
                </th>
                {races.map((race) => {
                  const r = d.at.get(race[0].raceId);
                  if (!r) return <td key={race[0].raceId} title={`${race[0].race}: no result stored`} />;
                  const say = [race[0].race, r.retired ? "retired" : `P${r.position}`, r.grid && `started P${r.grid}`, r.teamName].filter(Boolean).join(", ");
                  return (
                    <td key={race[0].raceId} title={say} className={r.retired ? "m-ret" : r.position <= 3 ? `m-p${r.position}` : r.position <= 10 ? "m-pts" : ""}>
                      <span className="sr-only">{say}</span>
                      <span aria-hidden>{r.retired ? "Ret" : r.position}</span>
                    </td>
                  );
                })}
                <td className="num text-right font-semibold">{d.final ? fmtPoints(d.final.points) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </FitBox>
      <p className="border-t border-line px-3 py-2 text-xs text-fg-3">Ordered by the final table. Shaded: the first ten. An empty cell means that the save holds no result there, not that the driver was absent. The numbers are those of the races above.</p>
    </Panel>
  );
}

export function PastTotalsTable({ totals }: { totals: PastTotals[] }) {
  const counted = totals.some((x) => x.t.starts != null);
  return (
    <StatTable
      id="before-totals"
      title="Constructors before the career"
      noun={["constructor", "constructors"]}
      columns={[
        { key: "team", label: "Constructor", strong: true },
        { key: "entered", label: "Seasons entered", format: "int" },
        ...(counted
          ? [
              { key: "starts", label: "Races", format: "int" as const, priority: 3 as const },
              { key: "wins", label: "Wins", format: "int" as const },
              { key: "podiums", label: "Podiums", format: "int" as const, priority: 2 as const },
              { key: "poles", label: "Poles", format: "int" as const, priority: 2 as const },
              { key: "dt", label: "Drivers' titles", format: "int" as const },
              { key: "ct", label: "Constructors' titles", format: "int" as const },
              { key: "first", label: "First race", align: "right" as const, mute: true, priority: 3 as const },
              { key: "last", label: "Last win counted", align: "right" as const, mute: true, priority: 2 as const },
            ]
          : []),
      ]}
      rows={totals.map(({ t, name, color }) => ({ id: t.teamId, cells: { team: { v: name, color, href: `/teams/${t.teamId}?tab=history` }, entered: t.seasonsEntered, starts: t.starts, wins: t.wins, podiums: t.podiums, poles: t.poles, dt: t.driverTitles, ct: t.constructorTitles, first: t.firstRaceYear, last: t.lastWinYear } }))}
      source={counted ? COUNTED : "This save holds no more than the number of seasons; the table with the totals is empty."}
    />
  );
}

/** Every real season of a constructor up to the career, the newest first. Seasons that were not the real ones keep what the save says. */
export function PastSeasons({ id, seasons, name }: { id: string; seasons: EarlierSeason[]; name: string }) {
  return (
    <div className="past-only">
      <StatTable
        id={id}
        title="Before the career"
        subtitle={`${seasons.length} seasons as ${name}`}
        noun={["season", "seasons"]}
        maxHeight="26rem"
        columns={[
          { key: "year", label: "Season", strong: true },
          { key: "pos", label: "Championship", format: "pos" },
          { key: "engine", label: "Engine", mute: true, priority: 2 },
          { key: "races", label: "Races", format: "int" },
          { key: "wins", label: "Wins", format: "int" },
          { key: "podiums", label: "Podiums", format: "int" },
          { key: "poles", label: "Poles", format: "int" },
          { key: "laps", label: "Fastest laps", format: "int", priority: 3 },
          { key: "points", label: "Points", format: "points", strong: true },
        ]}
        rows={seasons.toReversed().map((s) => ({ id: s.season, cells: { year: s.season, pos: s.place, engine: s.engine ?? null, races: s.starts, wins: s.wins, podiums: s.podiums, poles: s.poles, laps: s.fastestLaps, /* The constructors have a championship since 1958. */ points: s.season < 1958 ? null : s.points } }))}
        source="Real results from F1DB (CC BY 4.0), under the real names of these years. They count for firsts and lifetime totals, never for a figure of the career."
      />
    </div>
  );
}

/** Final places of one driver or constructor before the career, for their own page. */
export function PastPlaces({ id, rows, totals }: { id: string; rows: PastStanding[]; totals?: PastTotals["t"] | null }) {
  if (!rows.length && !totals) return null;
  const facts = totals ? [totals.seasonsEntered && `${totals.seasonsEntered} seasons entered`, totals.wins != null && `${totals.wins} wins`, totals.podiums != null && `${totals.podiums} podiums`, totals.poles != null && `${totals.poles} poles`, totals.constructorTitles != null && `${totals.constructorTitles} constructors' titles`, totals.driverTitles != null && `${totals.driverTitles} drivers' titles`, totals.lastWinYear && `last win counted ${totals.lastWinYear}`].filter(Boolean).join(" · ") : "";
  return (
    <div className="past-only">
      <StatTable
        id={id}
        title="Before the career"
        subtitle={facts || undefined}
        noun={["season", "seasons"]}
        columns={[
          { key: "year", label: "Season", strong: true },
          { key: "pos", label: "Championship", format: "pos" },
          ...(rows.some((r) => r.engine) ? [{ key: "engine", label: "Engine", mute: true }] : []),
          { key: "points", label: "Points", format: "points" as const, strong: true },
        ]}
        rows={[...rows].reverse().map((r) => ({ id: r.season, href: `/before?year=${r.season}`, cells: { year: r.season, pos: r.position, engine: r.engine, points: r.points } }))}
        empty="No final table of an earlier season is stored."
        source={`Final places the save holds from before the career. They do not count into any figure of the career.${totals?.wins != null ? ` ${COUNTED}` : ""}`}
      />
    </div>
  );
}

