import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { countThrough, type Tally, type Count } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import type { SeasonSummary } from "@/services/data";
import type { SeasonOverview } from "@/services/views";

type Someone = { id: number; name: string; short: string; color: string | null; tally: Tally };
const BOARDS: [Count, string, string][] = [["titles", "title", "titles"], ["wins", "win", "wins"], ["podiums", "podium", "podiums"], ["poles", "pole", "poles"], ["points", "point", "points"]];

/**
 * Who has the most of everything in the career. Everyone who leads in something stands here once, with all counts they lead in; under
 * each figure the next one, and a line as long as their share of it. A count nobody has yet, or that is not known for everyone, is left out.
 */
export function Boards({ people, href, actions }: { people: Someone[]; href: (id: number) => string; actions: ReactNode }) {
  const raced = people.filter((p) => p.tally.v.starts);
  const counts = BOARDS.flatMap(([k, one, many]) => {
    if (raced.some((p) => p.tally.v[k] == null)) return [];
    const all = raced.filter((p) => p.tally.v[k]! > 0).sort((a, b) => b.tally.v[k]! - a.tally.v[k]!);
    // Level at the top is said, not hidden by the order of the names.
    const level = all.filter((p) => p.tally.v[k] === all[0].tally.v[k]).slice(1);
    return all.length ? [{ k, one, many, level, first: all[0], next: all[1 + level.length] }] : [];
  });
  if (!counts.length) return null;
  const leaders = [...Map.groupBy(counts, (c) => c.first)].sort((a, b) => b[1].length - a[1].length);
  return (
    <section aria-label="Most of everything in the career" className="lead">
      <div className="lead-head"><h2>Most of everything in the career</h2>{actions}</div>
      {leaders.map(([p, l]) => (
        <div key={p.id} data-row className="lead-who" style={{ "--slab": teamColor(p.color), "--n": Math.max(7, p.short.length) } as CSSProperties}>
          <Link href={href(p.id)} className="lead-name">{p.short}</Link>
          <dl>
            {l.map(({ k, one, many, level, next }) => {
              const top = p.tally.v[k]!;
              return (
                <div key={k} style={{ "--next": `${next ? (next.tally.v[k]! / top) * 100 : 0}%`, "--other": teamColor(next?.color ?? null) } as CSSProperties}>
                  <dt>{top === 1 ? one : many}</dt>
                  <dd>{fmtPoints(top)}</dd>
                  <dd className="lead-next">{level.length ? `level with ${level.slice(0, 2).map((x) => x.short).join(", ")}${level.length > 2 ? ` and ${level.length - 2} more` : ""}` : next ? <>then <Link href={href(next.id)}>{next.short}</Link> {fmtPoints(next.tally.v[k]!)}</> : "nobody else"}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
    </section>
  );
}

/** Years and rounds of the points added up, for the axis of the chart. */
export const stopsOf = (ov: SeasonOverview, seasons: SeasonSummary[]) => countThrough(ov.results, new Map(seasons.map((s) => [s.id, s.year]))).stops;
