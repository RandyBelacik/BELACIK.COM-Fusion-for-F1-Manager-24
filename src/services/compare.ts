import "server-only";
import { resolveSeason } from "./data";

/**
 * What a comparison page compares: the career or the season in view, and the chosen entrants from `?ids=1,2`.
 * `scope=<season id>`, `scope=all` and `source=<career id>` of old links still work.
 */
export async function resolveCompareScope(sp: Record<string, string | string[] | undefined>) {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const scope = first(sp.scope);
  const source = Number(first(sp.source));
  const { season, whole, run, view, all } = await resolveSeason(scope && /^\d+$/.test(scope) ? scope : source > 0 && !sp.season ? `c${source}` : first(sp.season), "/compare");
  const seasons = all.filter((s) => s.sourceId === season?.sourceId).sort((a, b) => a.year - b.year);
  const ids = (first(sp.ids) ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  return { season, seasons, view, whole: whole || (scope === "all" && run.length > 1), ids: "ids" in sp ? [...new Set(ids)].slice(0, 5) : null };
}
