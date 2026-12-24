/** Notes of the user to the weekends of a career, by the key of the race. They live in the browser. */
export type Diary = Record<string, string>;
export function parseDiary(raw: unknown, fallback: Diary): Diary {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => /^race:\S{1,20}$/.test(e[0]) && typeof e[1] === "string" && e[1].trim() !== "").slice(0, 400).map(([k, v]) => [k, v.slice(0, 2000)]));
}
