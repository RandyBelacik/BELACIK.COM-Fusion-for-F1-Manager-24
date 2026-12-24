import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { CarTop } from "@/components/car/car-drawing";
import { onDark, teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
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
    <section aria-label={own ? "Your team" : "Leading constructor"} className="flex min-w-0 flex-col bg-panel" style={{ "--slab": teamColor(row.team.color) } as CSSProperties}>
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5">
        <div className="min-w-0">
          <p className="text-xs text-fg-3">{own ? "Your team" : "Leading constructor"}</p>
          <Link href={`/teams/${row.key}?season=${seasonId}`} className="display block truncate text-[20px] font-extrabold leading-7 hover:text-accent">
            {row.team.name}
          </Link>
        </div>
        <p className="num shrink-0 text-right">
          <span className="display block text-[28px] font-extrabold leading-7">P{row.position}</span>
          <span className="text-xs text-fg-2">{fmtPoints(row.points)} pts</span>
        </p>
      </div>
      <div className="grid min-h-64 flex-1 grid-cols-[minmax(0,1fr)_minmax(7rem,42%)] gap-2 pb-3">
        <div className="flex flex-col justify-end gap-4 px-4 pt-5 text-[13px]">
          {won.length > 1 && (
            <figure className="flex min-h-24 max-h-44 flex-1 flex-col" aria-label={`Points by round: ${won.map((w) => `round ${w.race.round} ${fmtPoints(w.points)}`).join(", ")}`}>
              <figcaption className="flex justify-between gap-3 text-xs text-fg-3">
                Points by round <span className="num">{fmtPoints(most)} at most</span>
              </figcaption>
              <div aria-hidden className="mt-2 flex flex-1 items-end gap-[3px] border-b border-line-strong">
                {won.map((w) => (
                  <span key={w.race.id} title={`Round ${w.race.round}, ${w.race.name}: ${fmtPoints(w.points)} points`} className="flex h-full min-w-0 flex-1 items-end">
                    <span className="block w-full" style={{ height: w.points ? `${Math.max(4, (w.points / most) * 100)}%` : 1, background: w.points ? "linear-gradient(to top, color-mix(in oklab, var(--slab) 25%, transparent), var(--slab))" : "var(--color-line-strong)" }} />
                  </span>
                ))}
              </div>
            </figure>
          )}
          <dl>
            {drivers.map((d) => (
              <Fact key={d.key} label={ov.short.get(d.key)!} value={`P${d.position}`} note={`${fmtPoints(d.points)} pts`} />
            ))}
            {above ? <Fact label={`To P${above.position}, ${above.team.name}`} value={fmtPoints(above.points - row.points)} note="pts" /> : <Fact label="Ahead of second" value={fmtPoints(row.points - (ov.teamTable[1]?.points ?? 0))} note="pts" />}
            <Fact label="Best result this season" value={Number.isFinite(best) ? `P${best}` : "—"} />
          </dl>
          {hasCars && (
            <Link href={car} className="mt-3 flex items-center gap-1 self-start text-[13px] font-semibold text-accent hover:underline">
              Inspect the car <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>
        <Link href={hasCars ? car : `/teams/${row.key}?season=${seasonId}`} tabIndex={-1} aria-hidden className="relative">
          <svg viewBox="-212 -1130 424 1130" className="car absolute inset-0 size-full" style={{ "--car-base": onDark(row.team.color) } as CSSProperties}>
            {/* Nose up: x of the drawing runs down the picture. */}
            <g transform="translate(0 -1125) rotate(90)">
              <CarTop />
            </g>
          </svg>
        </Link>
      </div>
    </section>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-1.5">
      <dt className="truncate text-xs text-fg-3">{label}</dt>
      <dd className="num shrink-0 font-semibold">
        {value} {note && <span className="font-normal text-fg-2">{note}</span>}
      </dd>
    </div>
  );
}
