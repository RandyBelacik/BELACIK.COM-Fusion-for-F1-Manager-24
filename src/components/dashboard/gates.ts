import type { CorridorData } from "@/components/stage/corridor-light";
import type { SeasonSummary } from "@/services/data";
import type { SeasonOverview } from "@/services/views";

/** Every race that has been run as a gate of the corridor, with the best place of the player's team, or of the leading one without it. */
export function gatesOf(ov: SeasonOverview, seasons: SeasonSummary[]): CorridorData | null {
  const main = Map.groupBy(ov.results.filter((r) => r.session === "race"), (r) => r.raceId);
  const own = (ov.teamTable.find((t) => t.key === ov.playerTeamId) ?? ov.teamTable[0])?.team;
  const years = new Map(seasons.map((s) => [s.id, s.year]));
  let year = 0;
  const gates = ov.completed.flatMap(({ race }) => {
    const field = main.get(race.id);
    const won = field?.find((r) => r.finishPosition === 1);
    if (!field || !won) return [];
    const places = field.flatMap((r) => (r.teamId === own?.id && r.finishPosition != null ? [r.finishPosition] : []));
    const now = years.get(race.seasonId) ?? year;
    const opens = now !== year;
    year = now;
    return [{ id: race.id, name: race.name, winner: ov.short.get(won.driverId) ?? "—", color: ov.teamsById.get(won.teamId)?.color ?? null, year: opens ? now : null, best: places.length ? Math.min(...places) : null, cars: field.length }];
  });
  return gates.length ? { gates, own: own ? { name: own.name, color: own.color } : null } : null;
}
