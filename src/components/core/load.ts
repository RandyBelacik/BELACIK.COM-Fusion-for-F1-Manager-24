import type { LaidMessage } from "@/lib/core/lay-out";
import { layoutCore, type Layout } from "@/lib/core/layout";
import { createCore, withArchive, type Core } from "@/lib/core/model";
import type { Archive, CoreGraph } from "@/lib/core/types";

export type Loaded = { core: Core; layout: Layout; archiveOwn: boolean; /** Career and content it was built from. */ stamp: string };

/** The answers of the server a Core was built from, until its places are known. */
const texts = new WeakMap<Core, { graph: string; archive: string | null }>();
export const keepText = (core: Core, graph: string, archive: string | null = null) => void texts.set(core, { graph, archive });

const laid = new WeakMap<Core, Promise<Layout>>();
const whole = new WeakMap<Layout, Promise<void>>();
/** Resolves when every shape of a layout has been placed beside the page, or at once when nothing is on its way. */
export const allShapes = (layout: Layout): Promise<void> => whole.get(layout) ?? Promise.resolve();
/** The places of the points, worked out once for a career, in a worker where there is one. */
export function layoutOf(core: Core): Promise<Layout> {
  const known = laid.get(core);
  if (known) return known;
  const made = place(core, texts.get(core)).catch(() => layoutCore(core));
  texts.delete(core);
  laid.set(core, made);
  return made;
}
function place(core: Core, text: { graph: string; archive: string | null } | undefined): Promise<Layout> {
  if (!text || typeof Worker === "undefined") return Promise.resolve(layoutCore(core));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./layout-worker.ts", import.meta.url), { type: "module" });
    let layout: Layout | null = null;
    let finish = () => {};
    const over = () => { worker.terminate(); finish(); };
    worker.onmessage = (e: MessageEvent<LaidMessage>) => {
      const m = e.data;
      if ("base" in m) {
        layout = layoutCore(core, m.base);
        whole.set(layout, new Promise((r) => { finish = r; }));
        resolve(layout);
      } else if ("group" in m) layout?.take(m.group, m.places);
      else over();
    };
    // Without the worker everything still works: the shapes are then placed here when they are asked for.
    worker.onerror = (e) => { e.preventDefault(); over(); if (!layout) reject(new Error(e.message)); };
    worker.postMessage(text);
  });
}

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
export async function loadCore(career: number, signal?: AbortSignal, step?: (n: number) => void): Promise<Loaded> {
  const get = async (part: string) => {
    const r = await fetch(`/api/core?source=${career}&part=${part}`, { cache: "no-store", signal });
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
    keepText(core, graph, a);
    const layout = await layoutOf(core);
    signal?.throwIfAborted();
    built = { career, stamp, core, layout, archiveOwn: own?.own ?? false };
  }
  return built;
}
export const forgetCore = () => void (built = null);
