import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { GapsLight } from "@/components/stage/gaps-light";
import { teamColor } from "@/lib/color";

export type Close = { id: number; race: string; winner: string; ms: number; color: string | null };

const sec = (x: Close) => (x.ms / 1000).toFixed(3);

function End({ x, what }: { x: Close; what: string }) {
  return (
    <Link href={`/races/${x.id}`} style={{ "--slab": teamColor(x.color) } as CSSProperties}>
      <span>{what}</span>
      <b>{sec(x)}<small> s</small></b>
      <span>{x.winner}, {x.race}</span>
    </Link>
  );
}

/** How close the races were: the closest and the clearest win large, and every race between them on one scale of seconds. */
export function HowClose({ races, without }: { races: Close[]; /** Races whose second place was lapped, or whose times are not stored. */ without: number }) {
  if (races.length < 2) return null;
  const all = races.toSorted((a, b) => a.ms - b.ms);
  const [first, last] = [all[0], all.at(-1)!];
  return (
    <section aria-label="How close the races were" className="gaps">
      <div className="gaps-ends">
        <End x={first} what="The closest win" />
        <End x={last} what="The clearest win" />
      </div>
      <div className="gaps-field">
        <GapsLight data={{ most: Math.max(1, last.ms / 1000), gaps: all.map((x) => ({ id: x.id, s: x.ms / 1000, color: x.color, says: `${x.race}: ${x.winner} by ${sec(x)} s` })) }} label={`Second place behind the winner in ${all.length} races, from ${sec(first)} to ${sec(last)} seconds.`} />
      </div>
      <p>
        Every blade is one race: how far second place was behind the winner at the line, in the winner&apos;s colour.
        {without > 0 && ` ${without} ${without === 1 ? "race has" : "races have"} no blade, because second place was lapped or no time is stored.`}
      </p>
    </section>
  );
}
