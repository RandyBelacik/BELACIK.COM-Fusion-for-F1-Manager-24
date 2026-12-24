import { BarRows } from "@/components/charts/rows";
import { Panel } from "@/components/ui/panel";
import { StatTable } from "@/components/tables/stat-table";
import { circuitTypeEffect, computeTeamStats, constructorStandings, pointsShare, type ResultFact } from "@/lib/analytics";
import { fmtPercent, fmtPoints, humanize } from "@/lib/format";
import type { SeasonSummary } from "@/services/data";
import type { listObjectives } from "@/services/extended";

type Objective = Awaited<ReturnType<typeof listObjectives>>[number];
const OUTCOME: Record<string, { t: string; tone?: "pos" | "neg" }> = {
  complete: { t: "met", tone: "pos" },
  failed: { t: "missed", tone: "neg" },
  critically_failed: { t: "missed by far", tone: "neg" },
  ongoing: { t: "open" },
};

/** Every imported season of a constructor with the board's target, and circuit types over the whole career. */
export function TeamHistory({ teamId, seasons, results, names, objectives, layouts, isPlayer }: { teamId: number; seasons: SeasonSummary[]; results: ResultFact[]; names: Map<number, string>; objectives: Objective[]; layouts: Map<number, string | null>; isPlayer: boolean }) {
  const own = seasons.filter((s) => results.some((r) => r.seasonId === s.id && r.teamId === teamId)).sort((a, b) => b.year - a.year);
  const target = new Map(objectives.filter((o) => o.teamId === teamId).map((o) => [o.season, o]));
  const confidence = isPlayer && own.some((s) => s.boardConfidence != null);
  const effects = circuitTypeEffect(teamId, results, layouts);
  const shares = own.flatMap((s) => {
    const facts = results.filter((r) => r.seasonId === s.id);
    const share = pointsShare(teamId, facts, null);
    return share.awarded == null ? [] : [{ id: s.id, year: s.year, share: share.awarded, points: share.points, all: facts.reduce((a, r) => a + r.points, 0) }];
  });
  return (
    <div className="space-y-14">
      <StatTable
        id="team-seasons"
        level="primary"
        title="Seasons"
        noun={["season", "seasons"]}
        source={["Calculated from stored results.", target.size && "Target: the championship position the team's board asked for, with the game's own verdict.", confidence && "Board confidence: the game's value from 0 to 100, at the save date for the running season."].filter(Boolean).join(" ")}
        columns={[
          { key: "year", label: "Season", strong: true },
          { key: "drivers", label: "Drivers", mute: true, priority: 2 },
          { key: "pos", label: "Championship", format: "pos" },
          ...(target.size ? [{ key: "target", label: "Target", align: "right" as const }] : []),
          ...(confidence ? [{ key: "board", label: "Board confidence", format: "int" as const, priority: 2 as const }] : []),
          { key: "races", label: "Races", format: "int", mute: true, priority: 3 },
          { key: "wins", label: "Wins", format: "int" },
          { key: "podiums", label: "Podiums", format: "int" },
          { key: "oneTwos", label: "One-twos", format: "int", priority: 2 },
          { key: "avg", label: "Average finish", format: "dec1", mute: true, priority: 2 },
          { key: "ppr", label: "Points per race", format: "dec1" },
          { key: "points", label: "Points", format: "points", strong: true },
        ]}
        rows={own.map((s) => {
          const facts = results.filter((r) => r.seasonId === s.id);
          const stats = computeTeamStats(teamId, facts);
          const goal = target.get(s.year);
          const verdict = goal?.outcome ? OUTCOME[goal.outcome] : undefined;
          return {
            id: s.id,
            href: `/teams/${teamId}?season=${s.id}`,
            cells: {
              year: { v: s.year, badge: s.status === "in_progress" ? "In progress" : undefined },
              drivers: stats.driverContribution.map((c) => names.get(c.driverId)).join(", "),
              pos: constructorStandings(facts).find((x) => x.key === teamId)?.position ?? null,
              target: goal ? { v: goal.targetPosition, t: `P${goal.targetPosition}`, sub: verdict?.t, tone: verdict?.tone } : null,
              board: s.boardConfidence,
              races: stats.raceWeekends,
              wins: stats.wins,
              podiums: stats.podiums,
              oneTwos: stats.oneTwos,
              avg: stats.avgFinish,
              ppr: stats.pointsPerRace,
              points: stats.points,
            },
          };
        })}
      />
      <div className={shares.length > 1 && effects.length > 0 ? "grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-2" : "space-y-14"}>
      {shares.length > 1 && (
        <Panel chart="point-share" title="Share of all points" subtitle="By season" source="Points of the team divided by all points awarded in the season. Unlike the points themselves, the share compares seasons with a different number of rounds.">
          <BarRows labelWidth="4rem" valueWidth="10rem" rows={shares.map((s) => ({ key: s.id, label: String(s.year), href: `/teams/${teamId}?season=${s.id}`, value: s.share, text: fmtPercent(s.share, 1), sub: `${fmtPoints(s.points)} of ${fmtPoints(s.all)}` }))} />
        </Panel>
      )}
      {effects.length > 0 && (
        <StatTable
          id="team-circuits"
          title="Circuit types"
          noun={["type", "types"]}
          source="Mean race points of the team on circuits of one type minus its mean of the same season, over all imported seasons, from six races on. A difference counts as clear when it is larger than its sampling error (99 %) and at least one point."
          columns={[
            { key: "type", label: "Circuit type" },
            { key: "races", label: "Races", format: "int", mute: true },
            { key: "effect", label: "Points against the season's mean", format: "signed1", strong: true },
            { key: "spread", label: "Spread", format: "dec1", mute: true, title: "Standard deviation" },
            { key: "clear", label: "Verdict", mute: true },
          ]}
          rows={effects.map((e) => ({ id: e.layout, cells: { type: humanize(e.layout), races: e.races, effect: e.mean, spread: e.sd, clear: e.clear ? { v: "Clear difference", tone: e.mean > 0 ? "pos" : "neg" } : "Within chance" } }))}
        />
      )}
      </div>
    </div>
  );
}
