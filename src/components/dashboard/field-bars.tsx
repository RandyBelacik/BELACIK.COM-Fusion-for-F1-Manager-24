import "@/components/stage/stage-a.css";
import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Panel } from "@/components/ui/panel";
import { MovementCell } from "@/components/ui/movement";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import type { SeasonOverview } from "@/services/views";

/** Constructors' standings as lines of light from zero: order, points and distance in one look. */
export function FieldBars({ ov, seasonId }: { ov: SeasonOverview; seasonId: number }) {
  const top = Math.max(1, ov.teamTable[0]?.points ?? 1);
  return (
    <Panel title="Constructors' championship" chart={{ id: "constructors", marks: false }} flush actions={<Link href={`/seasons/${seasonId}?tab=constructors`} className="link text-xs">Detail</Link>}>
      <ol className="makers">
        {ov.teamTable.map((t) => (
          <li key={t.key} className="row-link group" style={{ "--slab": teamColor(t.team.color), "--x": `${Math.max(0, t.points / top) * 100}%` } as CSSProperties}>
            <span className="num text-right text-fg-3">{t.position}</span>
            <span className="max-sm:hidden"><MovementCell value={t.movement} /></span>
            <Link href={`/teams/${t.key}?season=${seasonId}`} className={clsx("row-main truncate", t.key === ov.playerTeamId ? "font-bold text-fg" : "font-medium")}>
              {t.team.name}
              {t.key === ov.playerTeamId && <span className="text-xs font-normal text-fg-3"> yours</span>}
            </Link>
            <span aria-hidden className="makers-line">{t.points > 0 && <i />}</span>
            <span className="num text-right text-[0.9375rem] font-semibold">{fmtPoints(t.points)}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
