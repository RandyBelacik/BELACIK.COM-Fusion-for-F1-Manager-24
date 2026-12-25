import "@/components/stage/stage-a.css";
import clsx from "clsx";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import { RING } from "@/lib/tracks";
import { TrackChoice } from "./track-choice";

export type Circuit = {
  id: number;
  name: string;
  country: string | null;
  /** Null: nobody has the outline of this circuit. */
  path: string | null;
  /** Name in the save, where the visitor has said that another circuit stands here. */
  saved: string | null;
  races: number;
  /** Who has won here most often; the newest winner among equals. */
  best: { name: string; wins: number; color: string | null } | null;
};

/** The circuits of a career as they run, each in the colour of whoever has won there most often. */
export function Circuits({ list }: { list: Circuit[] }) {
  return (
    <section aria-labelledby="circuits" className="mt-10">
      <h2 id="circuits" className="display text-2xl">Circuits</h2>
      <p className="mt-1 max-w-prose text-[0.8125rem] text-fg-3">In the colour of whoever has won there most often in this career. Outlines are not from the save.</p>
      <ul className="tracks">
        {list.map((c) => (
          <li key={c.id} style={{ "--slab": teamColor(c.best?.color) } as CSSProperties}>
            <svg aria-hidden viewBox="-14 -14 228 228" className={clsx(!c.path && "is-ring")}><path d={c.path ?? RING} className="stop-glow" /><path d={c.path ?? RING} /></svg>
            <div className="min-w-0 flex-1">
              <h3 className="tracks-name">{c.name}</h3>
              <p className="text-xs text-fg-3">{[c.country, !c.path && "no outline known", c.saved && `${c.saved} in the save`].filter(Boolean).join(", ")}</p>
              <p className="mt-0.5 text-xs text-fg-2">{c.best ? `${c.best.name} won ${c.races === 1 ? "the only race" : `${c.best.wins} of ${c.races}`}` : "Not raced yet"}</p>
            </div>
            <TrackChoice id={c.id} name={c.name} saved={c.saved} />
          </li>
        ))}
      </ul>
    </section>
  );
}
