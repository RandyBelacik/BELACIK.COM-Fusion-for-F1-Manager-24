import type { Reference } from "@/lib/analytics/real";

/** The real results, loaded where they are matched and nowhere else: F1DB, https://github.com/f1db/f1db (CC BY 4.0). */
export const loadReference = async (): Promise<Reference> => (await import("./f1db.json")).default as Reference;

/** Whether the time before the career is filled with real results. A cookie, because the server matches them. Absent: yes. */
export const HISTORY_COOKIE = "fusion_history";
export const SAVE_ONLY = "save";
/** In the browser: keeps the choice for a year and reads everything again, because every page and the Core rest on it. */
export function chooseReal(on: boolean) {
  document.cookie = `${HISTORY_COOKIE}=${on ? "" : SAVE_ONLY}; path=/; max-age=${on ? 0 : 60 * 60 * 24 * 365}; samesite=lax`;
  location.reload();
}
export const usesReal = (cookie: string | null | undefined) => cookie !== SAVE_ONLY;
/** The same question in the browser. */
export const usesRealHere = () => usesReal(new RegExp(`(?:^|; )${HISTORY_COOKIE}=([^;]*)`).exec(document.cookie)?.[1]);
