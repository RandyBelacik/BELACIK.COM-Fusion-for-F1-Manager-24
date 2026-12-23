/**
 * Shared analysis context: which season (and through it which career) every page starts from. A page's
 * `?season=` wins; otherwise the choice remembered in this cookie applies, so moving between pages keeps the
 * context without repeating the parameter in every link. The value is a season id, checked against the
 * visitor's own workspace before use, and holds nothing private.
 */
export const CONTEXT_COOKIE = "fusion_season";
export const CONTEXT_MAX_AGE = 60 * 60 * 24 * 90;

export function parseSeasonId(v: string | string[] | null | undefined): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Where a page goes when the season changes: detail pages of one season or career fall back to their list. */
export function contextHref(pathname: string, params: URLSearchParams, season: number, careerChanged: boolean): string {
  const next = new URLSearchParams(params);
  next.set("season", String(season));
  if (/^\/seasons\/\d+$/.test(pathname)) return `/seasons/${season}`;
  if (/^\/races\/\d+$/.test(pathname)) return `/races?season=${season}`;
  if (careerChanged) {
    const list = /^\/(drivers|teams)\/\d+$/.exec(pathname);
    if (list) return `/${list[1]}?season=${season}`;
    // Selected drivers, teams and snapshots belong to one career.
    for (const k of ["ids", "d", "vs", "ref", "r", "drivers", "driver", "team", "source", "scope", "career", "from", "to", "node", "ask", "open", "find", "note", "view"]) next.delete(k);
  }
  return `${pathname}?${next.toString()}`;
}

/** Pages that show one season at a time; links to them carry the season so each tab keeps its own context. */
const SEASON_PAGES = ["/core", "/dashboard", "/races", "/analysis", "/qualifying", "/reliability", "/car", "/paddock", "/drivers", "/teams", "/compare", "/patterns", "/career", "/before"];
export const usesSeason = (pathname: string) => SEASON_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Pages that show the newest dated state of the career, whichever season is chosen. */
export const showsState = (pathname: string) => pathname === "/car" || (pathname.startsWith("/paddock/") && pathname !== "/paddock/pit-stops");

/** Pages about files and the workspace, where a career and season would name something that is not shown. */
export const withoutContext = (pathname: string) => (pathname.startsWith("/data/") && pathname !== "/data/coverage") || pathname.startsWith("/open/") || pathname === "/settings";

export function withSeason(href: string, season: number | null | undefined): string {
  if (season == null || !usesSeason(href.split(/[?#]/)[0]) || /[?&]season=/.test(href)) return href;
  const [path, hash] = href.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}season=${season}${hash ? `#${hash}` : ""}`;
}
