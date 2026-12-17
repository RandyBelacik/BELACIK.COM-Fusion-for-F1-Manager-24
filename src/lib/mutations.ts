/**
 * Web-based data changes (upload, loading or removing the fixture) are public endpoints when the
 * app is deployed, and there is no authentication yet. They are therefore off in production unless
 * ALLOW_WEB_IMPORTS=1 is set, e.g. for a private preview. The local CLI import always works.
 */
export function webMutationsEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_WEB_IMPORTS === "1";
}
