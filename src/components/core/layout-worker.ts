/// <reference lib="webworker" />
/** Web Worker that places the records of a career, so that the page never stands still for it. */
import { layOut } from "@/lib/core/lay-out";

self.onmessage = (e: MessageEvent<{ graph: string; archive: string | null }>) => {
  const all = layOut(e.data.graph, e.data.archive);
  for (const { message, give } of all) (self as unknown as DedicatedWorkerGlobalScope).postMessage(message, give);
};
