import "server-only";
import { listSeasons, listSources, resolveSeason } from "./data";

/** Shared URL-state resolution for comparison pages: ?source=, ?scope=all|<seasonId>, ?ids=1,2 */
export async function resolveCompareScope(sp: Record<string, string | string[] | undefined>) {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const [sources, seasons, { season: defaultSeason }] = await Promise.all([listSources(), listSeasons(), resolveSeason(undefined)]);
  const requestedSource = Number(first(sp.source));
  const source = sources.find((s) => s.id === requestedSource) ?? sources.find((s) => s.id === defaultSeason?.sourceId);
  const sourceSeasons = seasons.filter((s) => s.sourceId === source?.id).sort((a, b) => a.year - b.year);
  const scopeRaw = first(sp.scope);
  const scopeSeason = scopeRaw && scopeRaw !== "all" ? sourceSeasons.find((s) => s.id === Number(scopeRaw)) : undefined;
  const scope = scopeSeason ? String(scopeSeason.id) : scopeRaw === "all" || !sourceSeasons.length ? "all" : String(sourceSeasons.at(-1)!.id);
  const ids = (first(sp.ids) ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  return { sources, source, sourceSeasons, scope, scopeSeasonId: scope === "all" ? null : Number(scope), ids: [...new Set(ids)].slice(0, 6) };
}
