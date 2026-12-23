import "server-only";
import type { CarData } from "@/lib/analytics/car";
import { listCarParts, listDesigns, listPowertrain } from "./extended";

export type PowerUnitUse = { teamId: number; car: number; engines: number | null; ers: number | null; gearboxes: number | null };

/** Everything the car page shows, for every constructor, so that changing the car or the comparison needs no request. */
export async function carData(sourceId: number, seasonId: number): Promise<CarData & { use: PowerUnitUse[] }> {
  const [designs, parts, use] = await Promise.all([listDesigns({ sourceId }), listCarParts(sourceId), listPowertrain(seasonId)]);
  // Rounds come in order, so the last entry of a car is its newest count.
  const newest = new Map(use.map((u) => [`${u.teamId}-${u.car}`, { teamId: u.teamId, car: u.car, engines: u.engines, ers: u.ers, gearboxes: u.gearboxes }]));
  return {
    // Unfinished designs already carry target values in the save; they are not on any car, so they stay out.
    designs: designs
      .filter((d) => d.completedDate || parts.some((p) => p.designId === d.id))
      .map((d) => ({
        id: d.id,
        teamId: d.teamId,
        part: d.partType,
        number: d.designNumber,
        created: d.createdDate,
        completed: d.completedDate,
        values: Object.fromEntries(d.stats.map((s) => [s.stat, Math.round(s.value * 100) / 100])),
        shown: Object.fromEntries(d.stats.flatMap((s) => (s.unitValue == null ? [] : [[s.stat, Math.round(s.unitValue * 1000) / 1000]]))),
      })),
    fits: parts.map((p) => ({ teamId: p.teamId, car: p.car, part: p.partType, designId: p.designId, condition: p.condition == null ? null : Number(p.condition), fault: p.fault })),
    use: [...newest.values()],
  };
}
