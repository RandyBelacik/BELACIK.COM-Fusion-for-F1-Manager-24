import type { Core } from "@/lib/core/model";

/**
 * Drivers and constructors somebody follows: a choice kept in this browser. The name finds them again after the career
 * was imported anew, when the numbers of the records may have changed.
 */
export type Followed = { k: "driver" | "team"; id: string; n: string };
export const FOLLOW_KEY = "fusion:follow";
export const MAX_FOLLOWED = 12;
export const NOBODY: Followed[] = [];

export function parseFollowed(raw: unknown, fallback: Followed[]): Followed[] {
  if (!Array.isArray(raw)) return fallback;
  const ok = raw.filter((x): x is Followed => !!x && typeof x === "object" && (x.k === "driver" || x.k === "team") && /^\d{1,12}$/.test(x.id) && typeof x.n === "string" && x.n.length > 0 && x.n.length <= 120);
  return ok.map(({ k, id, n }) => ({ k, id, n })).slice(0, MAX_FOLLOWED);
}
/** A driver or a constructor of the Core as somebody to follow. */
export const whoOf = (c: Core, i: number): Followed => ({ k: c.nodes[i].k === "team" ? "team" : "driver", id: String(c.nodes[i].id), n: c.nodes[i].n });
const same = (a: Followed, b: Pick<Followed, "k" | "id" | "n">) => a.k === b.k && (a.id === b.id || a.n === b.n);
export const follows = (l: Followed[], f: Followed) => l.some((x) => same(x, f));
/** The list with or without somebody. The newest stands last; a full list takes nobody more. */
export const withFollowed = (l: Followed[], f: Followed, on: boolean): Followed[] =>
  !on ? l.filter((x) => !same(x, f)) : follows(l, f) || l.length >= MAX_FOLLOWED ? l : [...l, f];
/** The pages that belong to those who are followed, as a selector for the links in tables. */
export const followedLinks = (l: Followed[]) =>
  l.flatMap((x) => { const to = `/${x.k === "driver" ? "drivers" : "teams"}/${x.id}`; return [`[href="${to}"]`, `[href^="${to}?"]`]; });
