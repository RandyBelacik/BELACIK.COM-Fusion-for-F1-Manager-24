import clsx from "clsx";
import Link from "next/link";
import { PanelTools } from "@/components/charts/panel-tools";
import { MovementCell } from "@/components/ui/movement";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import type { SeasonOverview } from "@/services/views";

/** Constructors' standings as bars from zero: order, points and distance in one look. */
export function FieldBars({ ov, seasonId }: { ov: SeasonOverview; seasonId: number }) {
  const top = Math.max(1, ov.teamTable[0]?.points ?? 1);
  return (
    <section aria-labelledby="constructors" className="flex-1 bg-panel px-4 pb-3 pt-2.5">
      <div className="mb-1 flex items-center justify-between">
        <h2 id="constructors" className="display text-[15px]">
          Constructors&apos; championship
        </h2>
        <span className="flex items-center gap-2">
          <Link href={`/seasons/${seasonId}?tab=constructors`} className="link text-xs">
            Detail
          </Link>
          <PanelTools id="constructors" title="Constructors' championship" marks={false} />
        </span>
      </div>
      <ol data-panel-body className="text-[13px]">
        {ov.teamTable.map((t) => (
          <li key={t.key} className="row-link group grid h-[calc(26px*var(--row,1))] grid-cols-[1.25rem_2rem_minmax(7rem,12rem)_minmax(2rem,1fr)_3rem] items-center gap-2 hover:bg-elevated max-sm:grid-cols-[1.25rem_minmax(7rem,10rem)_minmax(2rem,1fr)_3rem]">
            <span className="num text-right text-fg-3">{t.position}</span>
            <span className="max-sm:hidden">
              <MovementCell value={t.movement} />
            </span>
            <Link href={`/teams/${t.key}?season=${seasonId}`} className={clsx("row-main truncate", t.key === ov.playerTeamId ? "font-bold" : "font-medium")}>
              {t.team.name}
              {t.key === ov.playerTeamId && <span className="sr-only"> (yours)</span>}
            </Link>
            <span aria-hidden className="h-[calc(0.75rem*var(--mark,1))] bg-elevated/60">
              <span className="block h-full" style={{ width: `${Math.max(0.6, (t.points / top) * 100)}%`, background: teamColor(t.team.color), clipPath: "polygon(0 0, 100% 0, calc(100% - 4px) 100%, 0 100%)" }} />
            </span>
            <span className="num text-right font-semibold">{fmtPoints(t.points)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
