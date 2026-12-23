import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { driverCode } from "@/lib/format";
import { teamColor } from "@/lib/color";
import { ShowNext } from "./show-next";
import type { SeasonOverview } from "@/services/views";

/** The whole calendar in one line: who won, in the colour of the winning car, what is next and what is left. */
export function SeasonStrip({ ov }: { ov: SeasonOverview }) {
  const winners = new Map(ov.results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => [r.raceId, r]));
  const next = ov.raceList.find((r) => !r.race.completed)?.race.id;
  return (
    <nav aria-label="Rounds of the season" className="mb-6">
      <ol className="season-strip" data-strip>
        {ov.raceList.map(({ race }) => {
          const win = winners.get(race.id);
          const driver = win && ov.driversById.get(win.driverId);
          const team = win && ov.teamsById.get(win.teamId);
          return (
            <li key={race.id} className="min-w-0">
              <Link
                href={`/races/${race.id}`}
                title={`Round ${race.round}, ${race.name}${driver && team ? `: won by ${driver.lastName}, ${team.name}` : race.id === next ? ": next" : ""}`}
                className={clsx("season-cell", win && "is-run", race.id === next && "is-next")}
                style={team ? ({ "--slab": teamColor(team.color) } as CSSProperties) : undefined}
              >
                <span className="num flex justify-between">
                  {race.round}
                  {race.hasSprint && <span title="Sprint weekend">S</span>}
                </span>
                <span className={clsx("display truncate pb-1 text-[13px] font-bold leading-4 [font-stretch:92%]", win && "text-fg")}>{driver ? driverCode(driver) : race.id === next ? "Next" : race.completed ? "—" : ""}</span>
                <span className="sr-only">
                  {race.name}
                  {driver && `, won by ${driver.lastName}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <ShowNext />
    </nav>
  );
}
