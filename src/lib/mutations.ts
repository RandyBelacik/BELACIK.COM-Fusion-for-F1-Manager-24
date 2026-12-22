/**
 * Web imports are open to every visitor: each visitor's data lives in their own workspace
 * (src/lib/workspace.ts) and is subject to per-workspace limits. DISABLE_WEB_IMPORTS=1 is a kill
 * switch that stops imports and the demo (e.g. during an incident). Visitors can still delete their own data.
 */
export function webMutationsEnabled(): boolean {
  return process.env.DISABLE_WEB_IMPORTS !== "1";
}
