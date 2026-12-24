import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { FactLines, weekendFacts } from "@/components/race/race-summary";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import type { getRaceResults } from "@/services/data";

/** The last race: the first three as large as they finished, and what the weekend was like. */
export function LastRace({ title, race, weekend, className }: { title: string; race: { id: number } | undefined; weekend: Awaited<ReturnType<typeof getRaceResults>> | null; className?: string }) {
  const top = (weekend?.results ?? []).filter((r) => r.result.session === "race" && r.result.finishPosition != null && r.result.finishPosition <= 3).sort((a, b) => a.result.finishPosition! - b.result.finishPosition!);
  return (
    <Panel className={className} title={title} flush actions={race && <Link href={`/races/${race.id}`} className="link text-xs">Race weekend</Link>}>
      {weekend ? (
        <div className="last-race-box"><div className="last-race">
          <ol aria-label="Podium">
            {top.map(({ result, driver, team }) => (
              <li key={result.id} value={result.finishPosition!} style={{ "--slab": teamColor(team.color) } as CSSProperties}>
                <span className="num text-fg-3">{result.finishPosition}</span>
                <Link href={`/drivers/${driver.id}`}>{driver.lastName}</Link>
                <span className="text-fg-2">{team.name}<span className="num ml-3 text-fg">{fmtPoints(result.points)}</span></span>
              </li>
            ))}
          </ol>
          <FactLines items={weekendFacts(weekend)} />
        </div></div>
      ) : (
        <EmptyState title="No race completed yet" />
      )}
    </Panel>
  );
}
