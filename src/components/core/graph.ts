import { createCore, type Core } from "@/lib/core/model";
import type { CoreGraph } from "@/lib/core/types";
import { forgetSides } from "@/lib/core/versus";
import { builtCore, forgetCore } from "./load";

/**
 * The records of a career without the picture: for the notes on the pages and the answers in the search. The Core that is
 * already built is used when there is one; otherwise the career is fetched once and kept until the page is loaded anew
 * or a save is imported.
 */
const kept = new Map<string, Promise<Core>>();
export function graphFor(season: number | null, career?: number | null): Promise<Core> {
  const built = career != null ? builtCore(career) : null;
  if (built) return Promise.resolve(built.core);
  const key = career != null ? `c${career}` : `s${season}`;
  const known = kept.get(key);
  if (known) return known;
  const made = fetch(`/api/core?part=career${season != null ? `&season=${season}` : ""}${career != null ? `&source=${career}` : ""}`, { cache: "no-store" }).then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    return createCore((await r.json()) as CoreGraph);
  });
  kept.set(key, made);
  // After a failure the next try waits a while, or every pause in typing would ask again.
  made.catch(() => setTimeout(() => kept.delete(key), 20_000));
  return made;
}
/** After an import everything is read again. */
export function forgetGraphs() {
  kept.clear();
  forgetSides();
  forgetCore();
}
