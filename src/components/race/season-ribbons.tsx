import Link from "next/link";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";

export type Ribbon = {
  id: number;
  year: number;
  source: string | null;
  total: number;
  leader: { name: string; color: string | null; points: number; margin: number | null } | null;
  finished: boolean;
  /** Winner of every round that was run, in order. */
  wins: { round: number; race: string; driver: string; team: string; color: string | null }[];
};

/** Seasons as ribbons: one cell per round in the colour of the winning car, so an era of one team is visible at once. */
export function SeasonRibbons({ seasons }: { seasons: Ribbon[] }) {
  return (
    <ol className="mb-6 space-y-3">
      {seasons.map((s) => (
        <li key={s.id}>
          <Link href={`/seasons/${s.id}`} className="ribbon group">
            <span>
              <span className="display block text-[34px] font-extrabold leading-9">{s.year}</span>
              <span className="text-xs text-fg-3">{s.source ?? (s.finished ? `${s.total} rounds` : `${s.wins.length} of ${s.total} rounds`)}</span>
            </span>
            {s.leader && (
              <span className="min-w-0 border-l-4 pl-3" style={{ borderColor: teamColor(s.leader.color) }}>
                <span className="block text-xs text-fg-3">{s.finished ? "Champion" : "Leads"}</span>
                <span className="display block truncate text-[19px] font-bold leading-6">{s.leader.name}</span>
                <span className="num text-xs text-fg-2">
                  {fmtPoints(s.leader.points)} pts{s.leader.margin != null && `, ${fmtPoints(s.leader.margin)} ahead`}
                </span>
              </span>
            )}
            <span className="ribbon-cells" role="img" aria-label={`Winners by round: ${s.wins.map((w) => `${w.round} ${w.driver}`).join(", ")}`}>
              {Array.from({ length: s.total }, (_, i) => {
                const w = s.wins.find((x) => x.round === i + 1);
                return <span key={i} title={w ? `Round ${w.round}, ${w.race}: ${w.driver}, ${w.team}` : undefined} className={w ? "is-run" : undefined} style={w ? ({ "--slab": teamColor(w.color) } as CSSProperties) : undefined} />;
              })}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
