import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { FactGrid } from "@/components/charts/rows";
import { StatTable } from "@/components/tables/stat-table";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { driverStandings, mean } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { CIRCUITS } from "@/lib/core/geo";
import { driverName, fmtDate, fmtLapTime, fmtNumber, humanize } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listCircuitRaces, loadFacts } from "@/services/data";
import type { getRace } from "@/services/data";
import { latestTeamOf } from "@/services/views";

type Found = NonNullable<Awaited<ReturnType<typeof getRace>>>;

/** A round that has not been run: the circuit, earlier races there and how each driver did in them. No forecast. */
export async function RaceBrief({ race, circuit, season, sourceId }: { race: Found["race"]; circuit: Found["circuit"]; season: Found["season"]; sourceId: number }) {
  const [facts, visits] = await Promise.all([loadFacts({ sourceId }), circuit ? listCircuitRaces(circuit.id) : []]);
  const past = visits.filter((v) => v.race.completed && v.race.id !== race.id);
  const pastIds = new Set(past.map((v) => v.race.id));
  const here = facts.results.filter((r) => pastIds.has(r.raceId) && r.session === "race");
  const current = facts.results.filter((r) => r.seasonId === season.id);
  const field = driverStandings(current);
  const [drivers, teams] = await Promise.all([
    getDriversByIds([...new Set([...here.map((r) => r.driverId), ...field.map((f) => f.key)])]),
    getTeamsByIds([...new Set(facts.results.map((r) => r.teamId))]),
  ]);
  const driver = new Map(drivers.map((d) => [d.id, d]));
  const team = new Map(teams.map((t) => [t.id, t]));
  const rows = (field.length ? field.map((f) => f.key) : [...new Set(here.map((r) => r.driverId))]).map((id) => {
    const own = here.filter((r) => r.driverId === id);
    const finishes = own.flatMap((r) => (r.finishPosition != null ? [r.finishPosition] : []));
    return { id, own, standing: field.find((f) => f.key === id), avg: mean(finishes), best: finishes.length ? Math.min(...finishes) : null };
  });
  const figures: [string, string, string][] = circuit
    ? [
        ...(circuit.raceLaps ? [["Race", String(circuit.raceLaps), "laps"] as [string, string, string]] : []),
        ...(circuit.lengthKm ? [["Lap", fmtNumber(circuit.lengthKm, 3), "km"] as [string, string, string]] : []),
        ...(circuit.raceLaps && circuit.lengthKm ? [["Distance", fmtNumber(circuit.raceLaps * circuit.lengthKm, 0), "km"] as [string, string, string]] : []),
      ]
    : [];
  const way = circuit && CIRCUITS[circuit.name]?.path;
  return (
    <>
    <section aria-label={`${race.name}, what is known`} className="brief">
      {way && <svg aria-hidden viewBox="-10 -10 220 220" className="brief-way"><path d={way} /><path d={way} /><path d={way} /></svg>}
      {figures.length > 0 && (
        <dl className="facts">
          {figures.map(([k, v, unit]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v} <small>{unit}</small></dd>
            </div>
          ))}
        </dl>
      )}
      {past.length ? (
        <ol aria-label="Earlier races here" className="visits-row">
          {past.slice(0, 4).map((v) => {
            const podium = here.filter((r) => r.raceId === v.race.id && r.finishPosition != null && r.finishPosition <= 3).sort((a, b) => a.finishPosition! - b.finishPosition!);
            const won = podium[0] && team.get(podium[0].teamId);
            const out = here.filter((r) => r.raceId === v.race.id && r.status === "dnf").length;
            return (
              <li key={v.race.id} style={{ "--slab": teamColor(won?.color) } as CSSProperties}>
                <Link href={`/races/${v.race.id}`}>
                  <span className="visit-year">{v.year}</span>
                  <span className="visit-won">{podium[0] ? driver.get(podium[0].driverId)?.lastName : "—"}</span>
                  <span className="block text-[13px] leading-5 text-fg-2">
                    {podium[0]?.gridPosition != null && `won from P${podium[0].gridPosition}`}
                    {podium.length > 1 && `, ahead of ${podium.slice(1).map((p) => driver.get(p.driverId)?.lastName).join(" and ")}`}
                  </span>
                  <span className="num block text-xs leading-5 text-fg-3">
                    {out} retired
                    {v.race.safetyCars != null && `, ${v.race.safetyCars} ${v.race.safetyCars === 1 ? "safety car" : "safety cars"}`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : <p className="text-[13px] text-fg-2">No race has been run here in this career yet, so there is nothing to compare.</p>}
    </section>
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <StatTable
        id="brief-field"
        level="primary"
        title={`The field at ${circuit?.name ?? race.name}`}
        subtitle={past.length ? `${past.length} earlier ${past.length === 1 ? "race" : "races"} in this career` : "No earlier race in this career"}
        noun={["driver", "drivers"]}
        source="Stored results of earlier seasons. A small sample: it describes what happened, not what to expect."
        columns={[
          { key: "driver", label: "Driver" },
          { key: "pos", label: "Champ.", format: "pos", title: `Position in the ${season.year} championship` },
          { key: "points", label: "Pts", format: "points", priority: 3 },
          ...past.map((v) => ({ key: `y${v.race.id}`, label: String(v.year), align: "right" as const, firstDir: "asc" as const, priority: 2 as const })),
          { key: "best", label: "Best here", format: "int", firstDir: "asc", priority: 1 },
          { key: "avg", label: "Avg here", format: "dec1", firstDir: "asc", priority: 2 },
          { key: "scored", label: "Pts here", format: "points", strong: true },
        ]}
        rows={rows.map((r) => ({
          id: r.id,
          href: `/drivers/${r.id}`,
          cells: {
            driver: { v: driverName(driver.get(r.id)!), color: team.get(latestTeamOf(r.id, facts.results) ?? -1)?.color ?? null },
            pos: r.standing?.position ?? null,
            points: r.standing?.points ?? null,
            ...Object.fromEntries(
              past.map((v) => {
                const x = r.own.find((o) => o.raceId === v.race.id);
                return [`y${v.race.id}`, !x ? null : { v: x.finishPosition ?? 99, t: x.finishPosition != null ? `P${x.finishPosition}` : "Ret", sub: x.gridPosition != null ? `from ${x.gridPosition}` : undefined, tone: x.finishPosition == null ? "neg" : undefined, href: `/races/${v.race.id}` }];
              }),
            ),
            best: r.best,
            avg: r.avg,
            scored: r.own.length ? r.own.reduce((a, o) => a + o.points, 0) : null,
          },
        }))}
      />
      <div className="space-y-6">
        <Panel title="Circuit" source="Stored circuit data. The lap record is the one the game keeps for the race.">
          {circuit ? (
            <FactGrid
              cols={1}
              items={[
                { label: "Country", value: race.country },
                { label: "Race date", value: fmtDate(race.raceDate) },
                { label: "Circuit type", value: circuit.layout ? humanize(circuit.layout) : null },
                { label: "Race lap record", value: circuit.lapRecordMs ? fmtLapTime(circuit.lapRecordMs) : null, note: circuit.lapRecordYear ?? undefined },
                { label: "First grand prix", value: circuit.firstRaceYear },
              ]}
            />
          ) : (
            <EmptyState title="Circuit not stored" />
          )}
        </Panel>
      </div>
    </div>
    </>
  );
}
