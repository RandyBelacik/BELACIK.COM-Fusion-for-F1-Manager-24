import { formText } from "@/components/layout/profile-hero";
import { Swings } from "@/components/stage/swings";
import { StatTable } from "@/components/tables/stat-table";
import { orderFromStages, raceGaps, type QualifyingFact, type ResultFact, type StageFact } from "@/lib/analytics";
import type { SeasonSummary, TeamRow } from "@/services/data";
import type { getDriverExtended } from "@/services/extended";

/** Every race weekend of a driver in the career, one row each. */
export function DriverWeekends({ driverId, seasons, results, qualifying, stages, races, teams, practice }: { driverId: number; seasons: SeasonSummary[]; results: ResultFact[]; qualifying: QualifyingFact[]; stages: StageFact[]; races: Map<number, { name: string }>; teams: Map<number, TeamRow>; practice: Awaited<ReturnType<typeof getDriverExtended>>["practice"] }) {
  const years = new Map(seasons.map((s) => [s.id, s.year]));
  const main = results.filter((r) => r.driverId === driverId && r.session === "race").reverse();
  const sprints = new Map(results.filter((r) => r.driverId === driverId && r.session === "sprint").map((r) => [r.raceId, r]));
  const quali = new Map(qualifying.filter((q) => q.driverId === driverId).map((q) => [q.raceId, q]));
  const sq = new Map(orderFromStages(stages, "sprint").filter((q) => q.driverId === driverId).map((q) => [q.raceId, q.position]));
  const gaps = new Map(raceGaps(driverId, results).map((g) => [g.raceId, g]));
  const laps = new Map<number, number>();
  for (const p of practice) laps.set(p.raceId, (laps.get(p.raceId) ?? 0) + (p.laps ?? 0));
  const moved = new Set(main.map((r) => r.teamId)).size > 1;
  const name = (r: number) => races.get(r)?.name.replace(" Grand Prix", "") ?? "";
  const swings = main.toReversed().flatMap((r) => (r.finishPosition != null && r.gridPosition ? [{ id: r.raceId, season: String(years.get(r.seasonId) ?? ""), race: name(r.raceId), from: r.gridPosition, to: r.finishPosition, color: teams.get(r.teamId)?.color ?? null }] : []));
  return (
    <div className="space-y-16">
    <Swings list={swings} />
    <StatTable
      id="driver-weekends"
      level="primary"
      title="Race weekends"
      noun={["weekend", "weekends"]}
      search="Find a race"
      source="Stored results. Gap to the winner compares the average lap over each car's own race distance, so lapped cars are included."
      columns={[
        { key: "race", label: "Grand Prix" },
        { key: "year", label: "Season", filter: "All seasons", mute: true, align: "right" },
        { key: "round", label: "Rd", format: "int", mute: true, priority: 3 },
        ...(moved ? [{ key: "team", label: "Constructor", mute: true, priority: 2 as const }] : []),
        ...(laps.size ? [{ key: "practice", label: "Practice laps", format: "int" as const, mute: true, priority: 3 as const }] : []),
        { key: "quali", label: "Qualified", format: "int", firstDir: "asc", mute: true, priority: 2 },
        { key: "grid", label: "Grid", format: "int", firstDir: "asc" },
        { key: "finish", label: "Finish", format: "pos" },
        { key: "gain", label: "+/−", format: "signed", title: "Places between grid and finish" },
        ...(main.some((r) => r.targetPosition != null) ? [{ key: "target", label: "Target", align: "right" as const, firstDir: "asc" as const, priority: 3 as const, title: "Finishing position the race sponsor asked for. ✓ means met, by the game's own count." }] : []),
        { key: "gap", label: "To winner per lap, s", format: "sec2", firstDir: "asc", priority: 2 },
        ...(sq.size ? [{ key: "sq", label: "Sprint qualified", format: "int" as const, firstDir: "asc" as const, mute: true, priority: 3 as const, title: "Place in sprint qualifying" }] : []),
        { key: "sprint", label: "Sprint", format: "int", firstDir: "asc", mute: true, priority: 3 },
        { key: "points", label: "Pts", format: "points", strong: true, title: "Race and sprint" },
      ]}
      rows={main.map((r) => {
        const s = sprints.get(r.raceId);
        const gain = r.finishPosition != null && r.gridPosition != null ? r.gridPosition - r.finishPosition : null;
        const team = teams.get(r.teamId);
        return {
          id: r.raceId,
          href: `/races/${r.raceId}`,
          cells: {
            race: { v: races.get(r.raceId)?.name ?? `Round ${r.round}`, color: team?.color, badge: r.fastestLap ? "Fastest lap" : undefined, badgeShort: "FL" },
            year: years.get(r.seasonId) ?? null,
            round: r.round,
            team: team ? { v: team.name, color: team.color } : null,
            practice: laps.get(r.raceId) || null,
            quali: quali.get(r.raceId)?.position ?? null,
            grid: r.gridPosition,
            finish: r.finishPosition ?? { v: null, t: formText(r), tone: "neg" },
            gain: gain == null ? null : { v: gain, tone: gain > 0 ? "pos" : gain < 0 ? "neg" : "mute" },
            target: r.targetPosition == null ? null : { v: r.targetPosition, t: `${r.targetMet ? "✓ " : ""}P${r.targetPosition}`, tone: r.targetMet ? "pos" : "mute", title: r.targetMet ? "Met" : "Missed" },
            gap: gaps.get(r.raceId)?.gapPerLapMs ?? null,
            sq: sq.get(r.raceId) ?? null,
            sprint: s ? (s.finishPosition ?? { v: null, t: formText(s), tone: "neg" }) : null,
            points: r.points + (s?.points ?? 0),
          },
        };
      })}
    />
    </div>
  );
}
