import "@/components/stage/stage-a.css";
import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";

export type SeasonRow = {
  id: number;
  href: string;
  year: number;
  /** The career it belongs to, where there are several. */
  source: string | null;
  total: number;
  finished: boolean;
  leader: { name: string; color: string | null; points: number; wins: number; second: string | null; margin: number | null } | null;
  maker: { name: string; color: string | null; margin: number | null } | null;
  /** Winner of every round that was run, in order. */
  wins: { round: number; race: string; driver: string; team: string; color: string | null }[];
};

const ahead = (margin: number, of: string | null) => `${margin === 0 ? "level" : `${fmtPoints(margin)} ahead`}${of ? ` ${margin === 0 ? "with" : "of"} ${of}` : ""}`;

/** Older seasons stand further away, down to under half the size of the newest. */
const near = (i: number, n: number) => 1 / (1 + i * Math.min(0.24, 1.2 / Math.max(1, n - 1)));

/** Every season as one line across the page: its year, who won it and by how much, and under it the winners of its rounds as a line of light. */
export function SeasonRows({ seasons }: { seasons: SeasonRow[] }) {
  return (
    <ol aria-label="Seasons" className={clsx("years", seasons.length > 4 && "is-long")}>
      {seasons.map((s, i) => (
        <li key={s.id} style={{ "--slab": teamColor(s.leader?.color ?? null), "--k": near(i, seasons.length) } as CSSProperties}>
          <Link href={s.href} className="year">
            <span className="year-number">{s.year}</span>
            {s.leader && (
              <span className="year-who">
                <span className="block truncate text-xs text-fg-2">
                  {s.finished ? "Champion" : <>Leads after <span className="num">{s.wins.length}</span> of <span className="num">{s.total}</span> rounds</>}
                  {s.source && `, ${s.source}`}
                </span>
                <span className="year-name" style={{ "--n": Math.max(8, s.leader.name.length) } as CSSProperties}>{s.leader.name}</span>
                <span className="block text-[13px] leading-5 text-fg-2">
                  <b className="num font-semibold text-fg">{fmtPoints(s.leader.points)}</b> points, {s.leader.wins} {s.leader.wins === 1 ? "win" : "wins"}
                  {s.leader.margin != null && `, ${ahead(s.leader.margin, s.leader.second)}`}
                </span>
                {s.maker && (
                  <span className="flex items-center gap-2 text-[13px] leading-5 text-fg-2">
                    <i aria-hidden className="h-3 w-1 shrink-0" style={{ background: teamColor(s.maker.color) }} />
                    <span className="truncate">{s.maker.name}{s.maker.margin != null && `, ${ahead(s.maker.margin, null)}`}</span>
                  </span>
                )}
              </span>
            )}
            <span className="year-wire" role="img" aria-label={s.wins.length ? `Winners by round: ${s.wins.map((w) => `${w.round} ${w.driver}`).join(", ")}` : "No round run yet"}>
              {Array.from({ length: s.total }, (_, i) => {
                const w = s.wins.find((x) => x.round === i + 1);
                return <i key={i} title={w ? `Round ${w.round}, ${w.race}: ${w.driver}, ${w.team}` : undefined} className={w ? "is-run" : undefined} style={w ? ({ "--slab": teamColor(w.color) } as CSSProperties) : undefined} />;
              })}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
