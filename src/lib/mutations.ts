/**
 * Web imports are open to every visitor: each visitor's data lives in their own workspace
 * (src/lib/workspace.ts) and is subject to per-workspace limits. DISABLE_WEB_IMPORTS=1 is a kill
 * switch that makes a deployment read-only (e.g. during an incident or for a presentation).
 */
export function webMutationsEnabled(): boolean {
  return process.env.DISABLE_WEB_IMPORTS !== "1";
}
