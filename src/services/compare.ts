import "server-only";
import { listSeasons, resolveSeason } from "./data";

/**
 * What a comparison page compares: the season in view, or every imported season of the career with `?scope=all`,
 * and the chosen entrants from `?ids=1,2`. `scope=<season id>` and `source=<career id>` still work in old links.
 */
export async function resolveCompareScope(sp: Record<string, string | string[] | undefined>) {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const scope = first(sp.scope);
  const { season: context } = await resolveSeason(scope && /^\d+$/.test(scope) ? scope : first(sp.season));
  const all = await listSeasons();
  const source = Number(first(sp.source));
  const season = source && source !== context?.sourceId ? (all.find((s) => s.sourceId === source) ?? context) : context;
  const seasons = all.filter((s) => s.sourceId === season?.sourceId).sort((a, b) => a.year - b.year);
  const ids = (first(sp.ids) ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  return { season, seasons, whole: scope === "all" && seasons.length > 1, ids: "ids" in sp ? [...new Set(ids)].slice(0, 5) : null };
}
