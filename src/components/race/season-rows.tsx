import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { RidgeLight } from "@/components/stage/ridge-light";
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
  leader: { name: string; color: string | null; points: number; wins: number; second: string | null; margin: number | null; /** Lead over the best of the others after each round that was run. */ leads: number[] } | null;
  maker: { name: string; color: string | null; margin: number | null } | null;
  /** Winner of every round that was run, in order. */
  wins: { round: number; color: string | null }[];
};

/** How every title was won: a row for each season, its champion large, and the lead over everyone else as a ridge of light. */
export function SeasonRows({ seasons }: { seasons: SeasonRow[] }) {
  const run = seasons.filter((s) => s.leader && s.leader.leads.length);
  if (!run.length) return null;
  const say = (s: SeasonRow) => `${s.year}: ${s.leader!.name}${s.leader!.second != null ? `, ${s.leader!.margin ? `${fmtPoints(s.leader!.margin)} ahead of` : "level with"} ${s.leader!.second}` : ""}`;
  return (
    <section aria-labelledby="titles" className="ridges">
      <h2 id="titles">How every title was won</h2>
      <div className="ridges-field">
        <RidgeLight data={{ rounds: Math.max(...run.map((s) => s.total)), seasons: run.map((s) => ({ id: s.id, note: say(s), color: s.leader!.color, leads: s.leader!.leads })) }} label={`The lead of every champion round by round. ${run.map(say).join(". ")}.`} />
        <ol>
          {run.map((s) => {
            const l = s.leader!;
            const behind = l.leads.filter((x) => x < 0).length;
            return (
              <li key={s.id} data-row style={{ "--slab": teamColor(l.color), "--n": Math.max(8, l.name.length) } as CSSProperties}>
                <Link href={s.href}>
                  <span className="ridges-year"><b className="num">{s.year}</b> {s.finished ? "Champion" : `leads after ${s.wins.length} of ${s.total}`}{s.source && `, ${s.source}`}</span>
                  <span className="ridges-name">{l.name}</span>
                  <span className="ridges-note">
                    <b className="num">{fmtPoints(l.points)}</b> points, {l.wins} {l.wins === 1 ? "win" : "wins"}{behind > 0 && `, behind after ${behind} of ${l.leads.length} rounds`}
                  </span>
                  {s.maker && <span className="ridges-note">Constructors: {s.maker.name}{s.maker.margin ? `, ${fmtPoints(s.maker.margin)} ahead` : ""}</span>}
                </Link>
                {l.margin != null && <p><b>{fmtPoints(l.margin)}</b><span>{l.margin === 0 ? "level with" : "ahead of"} {l.second}</span></p>}
              </li>
            );
          })}
        </ol>
      </div>
      <p className="ridges-reads">Each ridge is the lead over the best of the others in points after every round, all to one scale. Under the line the champion was behind.</p>
    </section>
  );
}
