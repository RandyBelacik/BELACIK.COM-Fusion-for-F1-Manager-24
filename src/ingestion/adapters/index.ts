import { f1m24Adapter } from "./f1m24/adapter";
import type { DataSourceAdapter } from "./types";

/** Registered file adapters, tried in order. Add new games/datasets here. */
export const adapters: DataSourceAdapter[] = [f1m24Adapter];

export function detectAdapter(head: Uint8Array, filename: string): DataSourceAdapter | undefined {
  return adapters.find((a) => a.detect(head, filename));
}
