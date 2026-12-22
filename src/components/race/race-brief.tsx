import { FactGrid } from "@/components/charts/rows";
import { StatTable } from "@/components/tables/stat-table";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { driverStandings, mean } from "@/lib/analytics";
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
  return (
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
          { key: "points", label: "Pts", format: "points" },
          ...past.map((v) => ({ key: `y${v.race.id}`, label: String(v.year), align: "right" as const, firstDir: "asc" as const })),
          { key: "best", label: "Best here", format: "int", firstDir: "asc", priority: 2 },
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
                { label: "Distance", value: circuit.raceLaps ? `${circuit.raceLaps} laps${circuit.lengthKm ? `, ${fmtNumber(circuit.raceLaps * circuit.lengthKm, 1)} km` : ""}` : null },
                { label: "Lap length", value: circuit.lengthKm ? `${circuit.lengthKm} km` : null },
                { label: "Circuit type", value: circuit.layout ? humanize(circuit.layout) : null },
                { label: "Race lap record", value: circuit.lapRecordMs ? fmtLapTime(circuit.lapRecordMs) : null, note: circuit.lapRecordYear ?? undefined },
              ]}
            />
          ) : (
            <EmptyState title="Circuit not stored" />
          )}
        </Panel>
        <StatTable
          id="brief-past"
          title="Earlier races here"
          noun={["race", "races"]}
          columns={[
            { key: "year", label: "Season" },
            { key: "winner", label: "Winner" },
            { key: "grid", label: "From grid", format: "int" },
            { key: "ret", label: "Retired", format: "int", title: "Cars that did not finish" },
            { key: "sc", label: "SC", format: "int", title: "Safety cars" },
          ]}
          rows={past.map((v) => {
            const rs = here.filter((r) => r.raceId === v.race.id);
            const w = rs.find((r) => r.finishPosition === 1);
            return {
              id: v.race.id,
              href: `/races/${v.race.id}`,
              cells: {
                year: String(v.year),
                winner: w ? { v: driver.get(w.driverId)?.lastName, color: team.get(w.teamId)?.color ?? null } : null,
                grid: w?.gridPosition ?? null,
                ret: rs.filter((r) => r.status === "dnf").length,
                sc: v.race.safetyCars,
              },
            };
          })}
          empty="This is the first race at this circuit in the career."
        />
      </div>
    </div>
  );
}
