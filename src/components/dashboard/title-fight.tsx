import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { FormChips } from "@/components/layout/profile-hero";
import type { LinkedRow } from "@/components/analysis/linked-standings";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";

/** The two who lead the championship and the distance between them: the question a season asks. */
export function TitleFight({ leader, second, available, remaining, swing, decided }: { leader: LinkedRow; second: LinkedRow; available: number | null; remaining: number; swing: number | null; decided: boolean }) {
  const gap = leader.points - second.points;
  return (
    <section aria-label="Title fight" className="fight">
      <Side row={leader} place={decided ? "Champion" : "Leader"} />
      <div className="flex flex-col items-center justify-center px-5 py-4 text-center max-sm:order-last max-sm:border-t max-sm:border-line">
        <span className="num display text-[64px] font-extrabold leading-[60px]">{gap === 0 ? "0" : fmtPoints(gap)}</span>
        <span className="text-xs text-fg-2">{gap === 0 ? "level on points" : "points apart"}</span>
        <span className="mt-2 max-w-52 text-[11px] leading-4 text-fg-3">
          {decided ? "The title is decided" : available != null ? `${fmtPoints(available)} still to win in ${remaining} ${remaining === 1 ? "round" : "rounds"}` : `${remaining} rounds left`}
          {!decided && swing != null && swing > 0 && `. ${second.shortName} needs to gain ${swing.toFixed(1)} per round`}
        </span>
      </div>
      <Side row={second} place="Second" second />
    </section>
  );
}

function Side({ row, place, second }: { row: LinkedRow; place: string; second?: boolean }) {
  return (
    <div className={clsx("fight-side", second && "is-second")} style={{ "--slab": teamColor(row.color) } as CSSProperties}>
      <p className="truncate text-xs text-fg-3">
        {place}, {row.teamName}
      </p>
      <Link href={row.href} className="display block truncate text-[28px] font-extrabold leading-9 hover:text-accent">
        {row.shortName}
      </Link>
      <p className="mt-0.5 text-[13px] text-fg-2">
        <b className="num display text-[19px] font-bold text-fg">{fmtPoints(row.points)}</b> pts, {row.wins} {row.wins === 1 ? "win" : "wins"}, {row.podiums} podiums
      </p>
      {row.form && <FormChips results={row.form} className={clsx("mt-2", second && "sm:justify-end")} />}
    </div>
  );
}
