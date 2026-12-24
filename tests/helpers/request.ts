import { afterEach, vi } from "vitest";

/** Cookies of the visitor. There is no request in a test, so what the pages read from one comes from here. */
export const jar: Map<string, string> = ((globalThis as { fusionJar?: Map<string, string> }).fusionJar ??= new Map());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => { const value = (globalThis as { fusionJar?: Map<string, string> }).fusionJar?.get(name); return value == null ? undefined : { name, value }; } }) }));
afterEach(() => jar.clear());
