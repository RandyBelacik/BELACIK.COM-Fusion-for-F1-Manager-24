import type { ReactNode } from "react";
import { EntityLink, PositionCell } from "@/components/ui/misc";
import { placesChanged, wilson } from "@/lib/analytics";
import { driverName, fmtPoints } from "@/lib/format";
import type { getRaceResults, listRaces } from "@/services/data";

/** Podium, key facts and conditions of one race; shared by the overview and the race page. */

type Weekend = Awaited<ReturnType<typeof getRaceResults>>;
export type RaceRow = Weekend["results"][number];

/** The top three as a short classification. */
export function Podium({ rows }: { rows: RaceRow[] }) {
  const top = rows.filter((r) => r.result.finishPosition != null && r.result.finishPosition <= 3).sort((a, b) => a.result.finishPosition! - b.result.finishPosition!);
  return (
    <ol aria-label="Podium">
      {top.map(({ result, driver, team }) => (
        <li key={result.id} className="flex h-9 items-center gap-3 border-b border-line px-[var(--inset,0.75rem)] text-[13px]">
          <PositionCell position={result.finishPosition} />
          <EntityLink href={`/drivers/${driver.id}`} color={team.color} className="flex-1 font-medium">
            {driver.lastName}
          </EntityLink>
          <span className="truncate text-fg-3">{team.name}</span>
          <span className="num w-10 text-right font-semibold">{fmtPoints(result.points)}</span>
        </li>
      ))}
    </ol>
  );
}

type Fact = { label: string; value: ReactNode };
/** Pole, fastest lap, biggest climb and how much the order moved. */
export function weekendFacts({ results, qualifying }: Weekend): Fact[] {
  const main = results.filter((r) => r.result.session === "race");
  const who = (r: { driver: RaceRow["driver"]; team: RaceRow["team"] } | undefined, note?: string) =>
    r ? (
      <EntityLink href={`/drivers/${r.driver.id}`} color={r.team.color} sub={note}>
        {r.driver.lastName}
      </EntityLink>
    ) : (
      "—"
    );
  const gainer = main
    .filter((r) => r.result.finishPosition != null && r.result.gridPosition != null)
    .map((r) => ({ r, gain: r.result.gridPosition! - r.result.finishPosition! }))
    .sort((a, b) => b.gain - a.gain)[0];
  const winner = main.find((r) => r.result.finishPosition === 1);
  const retired = main.filter((r) => r.result.status === "dnf").length;
  const moved = placesChanged(main.map((r) => r.result));
  const pole = qualifying.find((q) => q.q.position === 1);
  return [
    ...(pole ? [{ label: "Pole", value: who(pole) }] : []),
    { label: "Fastest lap", value: who(main.find((r) => r.result.fastestLap)) },
    { label: "Winner started", value: winner?.result.gridPosition != null ? `P${winner.result.gridPosition}` : "—" },
    { label: "Biggest climb", value: gainer && gainer.gain > 0 ? who(gainer.r, `P${gainer.r.result.gridPosition} to P${gainer.r.result.finishPosition}`) : "—" },
    { label: "Retirements", value: wilson(retired, main.length) ? `${retired} of ${main.length}` : "—" },
    { label: "Places changed", value: moved != null ? <span title="Sum of the places between grid and finish over classified finishers">{moved}</span> : "—" },
  ];
}

export function FactLines({ items }: { items: Fact[] }) {
  return (
    <dl className="text-[13px]">
      {items.map((f) => (
        <div key={f.label} className="flex h-7 items-center justify-between gap-3 border-b border-line px-[var(--inset,0.75rem)] last:border-0">
          <dt className="text-fg-3">{f.label}</dt>
          <dd className="num min-w-0">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

type RaceInfo = Awaited<ReturnType<typeof listRaces>>[number]["race"];
/** Air temperature and rain per session, safety cars. Empty when the save did not keep them. */
export function conditions(race: RaceInfo): Fact[] {
  const session = (t: number | null, rain: boolean | null) => (t == null && rain == null ? null : [t != null ? `${t.toFixed(1)} °C` : null, rain == null ? null : rain ? "rain" : "dry"].filter(Boolean).join(", "));
  const items = [
    { label: "Practice", value: session(race.practiceTempC, race.practiceRain) },
    { label: "Qualifying", value: session(race.qualifyingTempC, race.qualifyingRain) },
    { label: "Race", value: session(race.raceTempC, race.raceRain) },
    { label: "Safety cars", value: race.safetyCars },
    { label: "Virtual safety cars", value: race.virtualSafetyCars },
  ];
  return items.filter((i) => i.value != null);
}

export const personName = (r: { driver: RaceRow["driver"] }) => driverName(r.driver);
