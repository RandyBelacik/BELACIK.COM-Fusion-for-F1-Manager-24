import { layoutCore, type Layout } from "@/lib/core/layout";
import { createCore, withArchive, type Core } from "@/lib/core/model";
import type { Archive, CoreGraph } from "@/lib/core/types";

export type Loaded = { core: Core; layout: Layout; archiveOwn: boolean; /** Career and content it was built from. */ stamp: string };

const laid = new WeakMap<Core, Layout>();
/** The places of the points, worked out once for a career. */
export const layoutOf = (core: Core): Layout => laid.get(core) ?? (laid.set(core, layoutCore(core)), laid.get(core)!);

/** Until the next reload of the page: whether the career has already been seen growing. */
export const session = { grown: false };

/** The last Core that was built. Coming back shows it at once; it is built anew only if the career has changed. */
let built: (Loaded & { career: number }) | null = null;
export const builtCore = (career: number): Loaded | null => (built?.career === career ? built : null);

/** FNV-1a: tells one answer of the server from another. */
const print = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}.${h >>> 0}`;
};

/** Fetches a career and builds its graph. `step` hears of the parts as they begin. */
export async function loadCore(career: number, season: number, signal?: AbortSignal, step?: (n: number) => void): Promise<Loaded> {
  const get = async (part: string) => {
    const r = await fetch(`/api/core?season=${season}&part=${part}`, { cache: "no-store", signal });
    if (!r.ok) throw new Error(String(r.status));
    return r.text();
  };
  const archive = get("archive").catch(() => null);
  const graph = await get("career");
  step?.(1);
  const a = await archive;
  step?.(2);
  await new Promise((r) => setTimeout(r, 30));
  signal?.throwIfAborted();
  const stamp = `${career}/${print(graph)}/${a ? print(a) : ""}`;
  if (built?.stamp !== stamp) {
    const own = a ? (JSON.parse(a) as Archive) : null;
    const core = createCore(withArchive(JSON.parse(graph) as CoreGraph, own));
    built = { career, stamp, core, layout: layoutOf(core), archiveOwn: own?.own ?? false };
  }
  return built;
}
export const forgetCore = () => void (built = null);
