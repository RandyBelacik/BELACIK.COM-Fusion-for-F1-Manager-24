import { formText } from "@/components/layout/profile-hero";
import { StatTable, type StatColumn } from "@/components/tables/stat-table";
import { driverName, fmtGap, fmtRaceTime } from "@/lib/format";
import type { RaceRow } from "./race-summary";

/** The game's own verdict on a drive, 0 to 3. */
const VERDICT = ["Disappointing", "Good", "Impressive", "Exceptional"];

/**
 * Race or sprint classification. A gap is shown only on the winner's lap: the stored time of a lapped car covers
 * its own laps and would read as a lead.
 */
export function Classification({ id, title, rows, stops, qualified, exportName }: { id: string; title: string; rows: RaceRow[]; stops?: Map<number, number>; /** Places in the qualifying of this session, for a session whose grid the save does not hold. */ qualified?: Map<number, number>; exportName: string }) {
  const winner = rows.find((r) => r.result.finishPosition === 1)?.result;
  const order = [...rows].sort((a, b) => (a.result.finishPosition ?? 99) - (b.result.finishPosition ?? 99) || (b.result.lapsCompleted ?? 0) - (a.result.lapsCompleted ?? 0));
  const timed = rows.some((r) => r.result.totalTimeMs != null);
  const has = (key: "overtakesWon" | "defencesWon" | "bestLapMs" | "performance" | "targetPosition") => rows.some((r) => r.result[key] != null);
  // In a few races the game's own count disagrees with the finish; the value is shown as stored and marked.
  const odd = (r: RaceRow["result"]) => r.targetPosition != null && r.targetMet != null && r.targetMet !== (r.finishPosition != null && r.finishPosition <= r.targetPosition);
  const oddities = rows.filter((x) => odd(x.result)).length;
  const attempts = (won: number | null, lost: number | null) => (won == null ? null : { v: won, t: `${won}/${won + (lost ?? 0)}`, title: `${won} successful of ${won + (lost ?? 0)}` });
  const columns: StatColumn[] = [
    { key: "pos", label: "Pos", format: "pos" },
    { key: "driver", label: "Driver" },
    { key: "team", label: "Constructor", priority: 3, mute: true },
    ...(qualified?.size
      ? [{ key: "sq", label: "Qualified", format: "int", mute: true, firstDir: "asc", priority: 2, title: "Place in sprint qualifying. The save keeps no grid of a sprint, so a penalty between the two would not show." } satisfies StatColumn]
      : [
          { key: "grid", label: "Grid", format: "int", mute: true, firstDir: "asc", priority: 2 } satisfies StatColumn,
          { key: "gain", label: "+/−", format: "signed", title: "Places between grid and finish, classified finishers", priority: 2 } satisfies StatColumn,
        ]),
    { key: "laps", label: "Laps", format: "int", mute: true, priority: 3 },
    ...(timed ? [{ key: "time", label: "Time or gap", align: "right", firstDir: "asc", title: "Total time of the winner, then the gap in seconds. A lapped car shows its laps down." } satisfies StatColumn] : []),
    ...(has("bestLapMs") ? [{ key: "best", label: "Best lap", format: "lap", better: "low", priority: 2 } satisfies StatColumn] : []),
    ...(has("overtakesWon")
      ? [
          { key: "ovt", label: "Overtakes", align: "right", title: "Successful overtakes of all attempts", priority: 3 } satisfies StatColumn,
          { key: "def", label: "Defences", align: "right", title: "Successful defences of all attempts", priority: 3 } satisfies StatColumn,
        ]
      : []),
    ...(stops?.size ? [{ key: "stops", label: "Stops", format: "int", mute: true, priority: 3 } satisfies StatColumn] : []),
    ...(has("targetPosition") ? [{ key: "target", label: "Target", align: "right", firstDir: "asc", priority: 3, title: "Finishing position the driver's race sponsor asked for. ✓ means met, by the game's own count." } satisfies StatColumn] : []),
    ...(has("performance") ? [{ key: "verdict", label: "Game's verdict", hidden: true, title: "The game's own rating of the drive" } satisfies StatColumn] : []),
    { key: "points", label: "Pts", format: "points", strong: true },
  ];
  return (
    <StatTable
      id={id}
      level="primary"
      title={title}
      noun={["driver", "drivers"]}
      label={`${title}, ${exportName}`}
      actions={[
        { label: "Compare", href: "/compare/drivers?ids=", min: 2, max: 4 },
        { label: "Open in analysis", href: "/analysis?d=", max: 4 },
      ]}
      source={`Stored results. Pos is empty for cars that were not classified; the time column then shows why.${oddities ? ` * The game counted ${oddities === 1 ? "this sponsor target" : `these ${oddities} sponsor targets`} against the stored finish; the save does not say why.` : ""}`}
      columns={columns}
      rows={order.map(({ result: r, driver, team }) => {
        const out = r.finishPosition == null;
        const onLead = winner && r.lapsCompleted === winner.lapsCompleted;
        const down = winner?.lapsCompleted != null && r.lapsCompleted != null ? winner.lapsCompleted - r.lapsCompleted : null;
        const time = out
          ? { v: null, t: `${formText({ status: r.status, finishPosition: null })}${r.lapsCompleted != null && r.status === "dnf" ? `, lap ${r.lapsCompleted}` : ""}`, tone: "neg" as const }
          : r.finishPosition === 1
            ? { v: 0, t: fmtRaceTime(r.totalTimeMs) }
            : onLead && r.totalTimeMs != null && winner.totalTimeMs != null
              ? { v: r.totalTimeMs - winner.totalTimeMs, t: fmtGap(r.totalTimeMs - winner.totalTimeMs) }
              : down != null
                ? { v: 1e9 * down + r.finishPosition!, t: `+${down} lap${down === 1 ? "" : "s"}`, tone: "mute" as const }
                : null;
        const gain = !out && r.gridPosition != null ? r.gridPosition - r.finishPosition! : null;
        return {
          id: driver.id,
          href: `/drivers/${driver.id}`,
          cells: {
            driver: { v: driverName(driver), color: team.color, badge: r.fastestLap ? "Fastest lap" : undefined, badgeShort: "FL" },
            pos: out && !timed ? { v: null, t: formText({ status: r.status, finishPosition: null }), tone: "neg" } : r.finishPosition,
            team: { v: team.name, href: `/teams/${team.id}` },
            grid: r.gridPosition,
            sq: qualified?.get(driver.id) ?? null,
            gain: gain == null ? null : { v: gain, tone: gain > 0 ? "pos" : gain < 0 ? "neg" : "mute" },
            laps: r.lapsCompleted,
            time,
            best: r.bestLapMs,
            ovt: attempts(r.overtakesWon, r.overtakesLost),
            def: attempts(r.defencesWon, r.defencesLost),
            stops: stops?.get(driver.id) ?? null,
            target: r.targetPosition == null ? null : { v: r.targetPosition, t: `${r.targetMet ? "✓ " : ""}P${r.targetPosition}${odd(r) ? " *" : ""}`, tone: odd(r) ? "warn" : r.targetMet ? "pos" : "mute", title: `${r.targetLevel} target, ${r.targetMet ? "met" : "missed"}` },
            verdict: r.performance == null ? null : VERDICT[r.performance],
            points: r.points,
          },
        };
      })}
    />
  );
}
