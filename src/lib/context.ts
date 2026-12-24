/**
 * What a page counts: the entire save, or one season of it as a filter. `?season=` carries the choice: "c3" is career 3, where
 * every page shows its usual reach (`usualOf`); "all3" is all of career 3 on every page that can; "12" is season 12 everywhere.
 * A page's address wins, otherwise the choice remembered in this cookie applies, so moving between pages keeps it without
 * repeating the parameter in every link. The ids are checked against the visitor's own workspace before use, and hold
 * nothing private.
 */
export const VIEW_COOKIE = "fusion_view";
/** The cookie of earlier builds. It was written for every season that was looked at, so it only says which career. */
export const OLD_COOKIE = "fusion_season";
export const CONTEXT_MAX_AGE = 60 * 60 * 24 * 90;

const id = (v: string | undefined) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const one = (v: string | string[] | null | undefined) => (Array.isArray(v) ? v[0] : (v ?? undefined));
export const parseSeasonId = (v: string | string[] | null | undefined): number | null => id(one(v));

export type View = { season: number | null; career: number | null; /** All of the career is asked for, also where a page usually shows a season. */ every: boolean };
export function parseView(v: string | string[] | null | undefined): View {
  const [, word, n] = /^(c|all)?(\d+)$/.exec(one(v) ?? "") ?? [];
  return word ? { season: null, career: id(n), every: word === "all" } : { season: id(n), career: null, every: false };
}
/** A career as the value of `?season=`: each page with its usual reach, or all of it on every page. */
export const careerView = (career: number, every = false) => `${every ? "all" : "c"}${career}`;

export type Reach = "all" | "season";
/**
 * Pages that are about the whole save unless a season is chosen. The others describe the running of one season (its calendar,
 * its qualifying, its pit stops) and start with the newest.
 */
const CAREER_FIRST = ["/core", "/dashboard", "/drivers", "/teams", "/compare", "/patterns", "/poster", "/career", "/before"];
export const usualOf = (pathname: string): Reach => (CAREER_FIRST.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ? "all" : "season");

/** Where a page goes when the choice changes: detail pages of one season or career fall back to their list. */
export function contextHref(pathname: string, params: URLSearchParams, view: string, careerChanged: boolean): string {
  const next = new URLSearchParams(params);
  next.set("season", view);
  // Earlier seasons are added to the whole career only.
  if (parseView(view).season != null) next.delete("scope");
  // The tab about one season gives way to the career, and comes first once a season is chosen.
  if (next.get("tab") === "season") next.delete("tab");
  // A window laid out as a page names its season in its own line, which would win over the choice.
  const show = next.get("show");
  if (show) next.set("show", show.replace(/\s+(?:(?:19|20)\d\d|entire career|one season)(?=\s|$)/g, ""));
  if (/^\/seasons\/\d+$/.test(pathname)) return parseView(view).season != null ? `/seasons/${view}` : "/seasons";
  if (/^\/races\/\d+$/.test(pathname)) return `/races?season=${view}`;
  if (careerChanged) {
    const list = /^\/(drivers|teams)\/\d+$/.exec(pathname);
    if (list) return `/${list[1]}?season=${view}`;
    // Selected drivers, teams and snapshots belong to one career.
    for (const k of ["ids", "d", "vs", "ref", "r", "drivers", "driver", "team", "source", "scope", "career", "from", "to", "node", "ask", "open", "find", "note", "view", "of", "show"]) next.delete(k);
  }
  return `${pathname}?${next.toString()}`;
}

/** Pages that follow the choice; links to them carry it so each tab keeps its own context. */
const SEASON_PAGES = ["/core", "/dashboard", "/log", "/poster", "/races", "/analysis", "/qualifying", "/reliability", "/car", "/paddock", "/drivers", "/teams", "/compare", "/patterns", "/career", "/before"];
export const usesSeason = (pathname: string) => SEASON_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Pages that show the newest dated state of the career, whichever season is chosen. */
export const showsState = (pathname: string) => pathname === "/car" || (pathname.startsWith("/paddock/") && pathname !== "/paddock/pit-stops");

/** Pages about files and the workspace, where a career and season would name something that is not shown. */
export const withoutContext = (pathname: string) => (pathname.startsWith("/data/") && pathname !== "/data/coverage") || pathname.startsWith("/open/") || pathname === "/settings";

export function withSeason(href: string, view: string | number | null | undefined): string {
  if (view == null || !usesSeason(href.split(/[?#]/)[0]) || /[?&]season=/.test(href)) return href;
  const [path, hash] = href.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}season=${view}${hash ? `#${hash}` : ""}`;
}
