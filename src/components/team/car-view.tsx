import { FactGrid } from "@/components/charts/rows";
import { PART_ORDER } from "@/components/extended/labels";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pitCrew, type PitStopFact } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtDate, fmtNumber, fmtPercent, fmtSeconds, humanize } from "@/lib/format";
import type { SeasonRulesJson } from "@/db/schema";
import type { listCarParts, listDesigns, listExpertise, listPowertrain } from "@/services/extended";
import { DesignTimeline } from "./design-timeline";

type Designs = Awaited<ReturnType<typeof listDesigns>>;

/** Development, fitted parts, power units and pit crew of one constructor on the date of the save. */
export function TeamCar({
  designs,
  parts,
  usage,
  expertise,
  stops,
  races,
  asOf,
  rules,
  color,
}: {
  designs: Designs;
  parts: Awaited<ReturnType<typeof listCarParts>>;
  usage: Awaited<ReturnType<typeof listPowertrain>>;
  expertise: Awaited<ReturnType<typeof listExpertise>>;
  stops: PitStopFact[];
  races: { round: number; name: string; date: string | null; completed: boolean }[];
  asOf: string | null;
  rules: SeasonRulesJson | null;
  color: string | null;
}) {
  if (!designs.length && !parts.length) return <EmptyState title="No car data stored for this constructor" />;
  const year = asOf?.slice(0, 4);
  const types = [...new Set([...designs.map((d) => d.partType), ...parts.map((p) => p.partType)])].sort((a, b) => PART_ORDER.indexOf(a) - PART_ORDER.indexOf(b));
  const known = new Set(expertise.map((e) => e.partType));
  const crew = pitCrew(stops);
  const last = Math.max(0, ...usage.map((u) => u.round));
  const now = usage.filter((u) => u.round === last);
  const limit = (n: number, max: number | null | undefined) => (max ? `${n} of ${max}` : String(n));
  const undated = designs.filter((d) => !d.createdDate).length;

  return (
    <div className="space-y-14">
      {asOf && year && designs.some((d) => d.createdDate) && (
        <Panel
          level="primary"
          title={`Part designs ${year}`}
          chart={{ id: "designs", marks: false }}
          flush
          source={`Stored start and completion dates up to ${fmtDate(asOf)}. The number is the design number.${undated ? ` ${undated} designs have no start date and are not drawn.` : ""} The effect of a single design on results cannot be isolated and is not shown.`}
        >
          <DesignTimeline designs={designs} races={races} from={`${year}-01-01`} to={asOf} color={teamColor(color)} />
        </Panel>
      )}
      <StatTable
        id="team-parts"
        title="Parts"
        noun={["part", "parts"]}
        source="Condition and fault of the parts on the cars are stored values. Expertise is the design knowledge carried into the next design, on the game's own scale."
        columns={[
          { key: "part", label: "Part" },
          { key: "designs", label: "Designs", format: "int", mute: true, priority: 2 },
          { key: "spend", label: "Design cost", format: "money", mute: true, priority: 2 },
          { key: "c1", label: "Car 1", align: "right", title: "Design fitted and its condition" },
          { key: "c2", label: "Car 2", align: "right", title: "Design fitted and its condition" },
          { key: "open", label: "In progress", mute: true, priority: 3 },
          { key: "expertise", label: "Expertise", format: "int", title: "Mean over the part's values", priority: 2 },
          { key: "growth", label: "Since season start", format: "signed", priority: 2 },
        ]}
        rows={types.map((t) => {
          const own = designs.filter((d) => d.partType === t);
          const open = own.find((d) => !d.completedDate && d.createdDate);
          const know = expertise.filter((e) => e.partType === t && (e.value || e.seasonStart));
          const avg = (key: "value" | "seasonStart") => know.reduce((a, e) => a + e[key], 0) / know.length;
          const cell = (car: number): StatCell => {
            const p = parts.find((x) => x.partType === t && x.car === car);
            if (!p) return null;
            const name = p.designNumber != null ? `Design ${p.designNumber}` : "—";
            return { v: p.condition ?? null, t: name, sub: [fmtPercent(p.condition, 0), p.fault && `${p.fault} fault`].filter(Boolean).join(", "), tone: p.fault ? "warn" : undefined };
          };
          return {
            id: t,
            cells: {
              part: humanize(t),
              designs: own.length,
              spend: own.reduce((a, d) => a + (d.designCost ?? 0), 0) || null,
              c1: cell(1),
              c2: cell(2),
              open: open ? { v: open.designNumber, t: `Design ${open.designNumber}`, sub: open.progress == null ? undefined : fmtPercent(open.progress, 0) } : null,
              expertise: known.has(t) && know.length ? avg("value") : null,
              growth: known.has(t) && know.length ? avg("value") - avg("seasonStart") : null,
            },
          };
        })}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-2">
        {now.length > 0 && (
          <StatTable
            id="team-power"
            title={`Power unit components up to round ${last}`}
            noun={["car", "cars"]}
            columns={[
              { key: "car", label: "Car" },
              { key: "engines", label: "Engines", align: "right" },
              { key: "ers", label: "ERS units", align: "right" },
              { key: "gearboxes", label: "Gearboxes", align: "right" },
            ]}
            rows={now.map((u) => ({
              id: u.car,
              cells: { car: `Car ${u.car}`, engines: { v: u.engines, t: limit(u.engines, rules?.engineLimit) }, ers: { v: u.ers, t: limit(u.ers, rules?.ersLimit) }, gearboxes: { v: u.gearboxes, t: limit(u.gearboxes, rules?.gearboxLimit) } },
            }))}
          />
        )}
        {crew && (
          <Panel title="Pit crew" subtitle="Season of the save" source="The usual stop is the median of stops without an incident and without a wing change.">
            <FactGrid
              items={[
                { label: "Stops", value: crew.stops },
                { label: "Usual stop", value: fmtSeconds(crew.medianCleanMs, 2) },
                { label: "Spread", value: fmtSeconds(crew.iqrCleanMs, 2), note: "middle half" },
                { label: "Fastest", value: fmtSeconds(crew.fastestMs, 2) },
                { label: "With an incident", value: crew.incidents, note: crew.incidentRate ? `${fmtPercent(crew.incidentRate.rate, 0)} of stops` : undefined },
                { label: "Lost per stop", value: `${fmtNumber(crew.lostPerStopMs / 1000, 2)} s`, note: "incident delay" },
              ]}
            />
          </Panel>
        )}
      </div>
    </div>
  );
}
