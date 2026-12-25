import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { CarTop } from "@/components/car/car-drawing";
import { Panel } from "@/components/ui/panel";
import { onDark, teamColor } from "@/lib/color";
import { fmtPoints, nPoints } from "@/lib/format";
import type { SeasonOverview } from "@/services/views";

/** The player's own team, or the leading one when a career has none: its place, its drivers and the way to its car. */
export function TeamCard({ ov, seasonId, hasCars }: { ov: SeasonOverview; seasonId: number; hasCars: boolean }) {
  const row = ov.teamTable.find((t) => t.key === ov.playerTeamId) ?? ov.teamTable[0];
  if (!row) return null;
  const own = row.key === ov.playerTeamId;
  const above = ov.teamTable.find((t) => t.position === row.position - 1);
  const drivers = ov.driverTable.filter((d) => d.team?.id === row.key).slice(0, 2);
  const car = `/car?season=${seasonId}&team=${row.key}`;
  /** What both cars scored in each round so far, sprint included. */
  const won = ov.completed.map(({ race }) => ({ race, points: ov.results.filter((r) => r.teamId === row.key && r.raceId === race.id).reduce((sum, r) => sum + r.points, 0) }));
  const most = Math.max(...won.map((w) => w.points), 1);
  const best = Math.min(...ov.results.filter((r) => r.teamId === row.key && r.session === "race" && r.finishPosition != null).map((r) => r.finishPosition!));
  return (
    <Panel title={own ? "Your team" : "Leading constructor"} flush actions={hasCars && <Link href={car} className="link flex items-center gap-1 text-xs">Inspect the car <ArrowRight className="size-3.5" /></Link>}>
      <div className="own" style={{ "--slab": teamColor(row.team.color) } as CSSProperties}>
        <div className="min-w-0">
          <p className="own-place num">P{row.position}</p>
          <Link href={`/teams/${row.key}?season=${seasonId}`} className="own-name">{row.team.name}</Link>
          <p className="text-[0.8125rem] text-fg-2"><b className="num font-semibold text-fg">{fmtPoints(row.points)}</b> {row.points === 1 ? "point" : "points"}</p>
          {won.length > 1 && (
            <figure className="mt-5" aria-label={`Points by round: ${won.map((w) => `round ${w.race.round} ${fmtPoints(w.points)}`).join(", ")}`}>
              <div aria-hidden className="own-rounds">
                {won.map((w) => <i key={w.race.id} title={`Round ${w.race.round}, ${w.race.name}: ${nPoints(w.points)}`} style={{ "--y": `${(w.points / most) * 100}%` } as CSSProperties} className={w.points ? "is-some" : undefined} />)}
              </div>
              <figcaption className="mt-1.5 flex justify-between gap-3 text-xs text-fg-3">
                Points by round <span className="num">{fmtPoints(most)} at most</span>
              </figcaption>
            </figure>
          )}
          <dl className="mt-4">
            {drivers.map((d) => (
              <Fact key={d.key} label={ov.short.get(d.key)!} value={`P${d.position}`} note={`${fmtPoints(d.points)} pts`} />
            ))}
            {above ? <Fact label={`To P${above.position}, ${above.team.name}`} value={fmtPoints(above.points - row.points)} note="pts" /> : <Fact label="Ahead of second" value={fmtPoints(row.points - (ov.teamTable[1]?.points ?? 0))} note="pts" />}
            <Fact label="Best result this season" value={Number.isFinite(best) ? `P${best}` : "—"} />
          </dl>
        </div>
        <Link href={hasCars ? car : `/teams/${row.key}?season=${seasonId}`} tabIndex={-1} aria-hidden className="own-car">
          <svg viewBox="-212 -1130 424 1130" className="car" style={{ "--car-base": onDark(row.team.color) } as CSSProperties}>
            {/* Nose up: x of the drawing runs down the picture. */}
            <g transform="translate(0 -1125) rotate(90)">
              <CarTop />
            </g>
          </svg>
        </Link>
      </div>
    </Panel>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 text-[0.8125rem] last:border-0">
      <dt className="truncate text-fg-3">{label}</dt>
      <dd className="num shrink-0 font-semibold">
        {value} {note && <span className="font-normal text-fg-2">{note}</span>}
      </dd>
    </div>
  );
}
