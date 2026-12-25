"use client";

import type { SealRace } from "@/lib/seal";
import { Heart } from "./heart";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import clsx from "clsx";
import { careerView, CONTEXT_MAX_AGE, contextHref, parseView, showsState, usesSeason, usualOf, VIEW_COOKIE, withoutContext } from "@/lib/context";
import { fmtDate } from "@/lib/format";
import { rememberView, useCareerSeason, useCurrentView } from "./season-in-view";

export type ContextSeason = { id: number; year: number; sourceId: number; sourceName: string; fixture: boolean; completed: number; total: number; asOf: string | null };

const remember = (view: string) => {
  rememberView(view);
  document.cookie = `${VIEW_COOKIE}=${view}; path=/; max-age=${CONTEXT_MAX_AGE}; samesite=lax`;
};

/**
 * What every page counts: the entire save, or one season of it as a filter, with the in-game date of the save behind it.
 * A choice keeps the current page where that makes sense and is remembered for the next page.
 */
export function ContextBar({ seasons, current, seals }: { seasons: ContextSeason[]; current: string; seals?: Record<number, SealRace[]> }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const { career, season: one } = useCareerSeason(seasons, current);
  const said = useCurrentView();
  const known = parseView(said);
  const chosen = said != null && seasons.some((s) => s.id === known.season || s.sourceId === known.career) ? said : current;
  const own = seasons.filter((s) => s.sourceId === career).sort((a, b) => b.year - a.year);
  const newest = own.find((s) => s.completed > 0) ?? own[0];
  /** One season with a race is all there is of a career. */
  const several = own.filter((s) => s.completed > 0).length > 1;
  const season = one ?? newest;
  const asked = parseView(chosen);
  // A race or a season page of another career moves the choice to that career, not to the one season.
  const view = career == null ? null : asked.career === career || own.some((s) => s.id === asked.season) ? chosen : careerView(career);
  /** What this page shows: all of the career, or a season. */
  const whole = several && !one && (asked.every || usualOf(pathname) === "all");

  // A shared link moves the remembered choice along.
  useEffect(() => {
    if (view != null) remember(view);
  }, [view]);

  // The address always names what it shows, so a copied link or a second tab cannot mean something else.
  const named = params.get("season");
  useEffect(() => {
    if (view == null || !usesSeason(pathname) || /^\/races\/\d+$/.test(pathname) || named === view) return;
    const next = new URLSearchParams(window.location.search);
    next.set("season", view);
    window.history.replaceState(null, "", `${pathname}?${next}${window.location.hash}`);
  }, [view, named, pathname]);

  const careers = [...new Map(seasons.map((s) => [s.sourceId, s])).values()];
  const go = (next: string, to: number) => {
    remember(next);
    start(() => {
      router.push(contextHref(pathname, new URLSearchParams(params), next, to !== career));
      router.refresh();
    });
  };
  // The usual reach of a page is no choice: taking it lets every other page have its own again.
  const pick = (to: ContextSeason | "all") => {
    if (career == null) return;
    const usual = usualOf(pathname);
    go(to === "all" ? careerView(career, usual !== "all") : usual === "season" && to.id === newest.id ? careerView(career) : String(to.id), career);
  };
  // The square brackets go one season back or on, like in the Core, where they change the window.
  const step = useRef<(by: number) => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if ((e.key !== "[" && e.key !== "]") || e.ctrlKey || e.metaKey || e.altKey || el?.isContentEditable || el?.matches?.("input, textarea, select") || document.querySelector("dialog[open]")) return;
      step.current(e.key === "[" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    step.current = (by) => {
      if (career == null || pathname === "/core" || withoutContext(pathname) || showsState(pathname)) return;
      // In time: the seasons, then all of them together.
      const steps = [...[...own].reverse(), ...(several ? ["all" as const] : [])];
      const next = steps[steps.indexOf(whole ? "all" : season) + by];
      if (next && own.length > 1) pick(next);
    };
  });

  if (!season || career == null || withoutContext(pathname)) return null;
  const state = showsState(pathname);
  return (
    <div className={clsx("flex min-w-0 items-center gap-2 transition-opacity", pending && "opacity-60")} role="group" data-season-shown={state ? (season.asOf ? fmtDate(season.asOf) : "") : whole ? "Entire career" : season.year} aria-label="Career and season" aria-busy={pending || undefined}>
      {seals?.[career] && <Heart career={career} races={seals[career]} />}
      {careers.length > 1 ? (
        <select
          aria-label="Career"
          className="field field-sm w-44 truncate max-xl:w-32 max-md:hidden"
          value={season.sourceId}
          onChange={(e) => go(careerView(Number(e.target.value)), Number(e.target.value))}
        >
          {careers.map((c) => (
            <option key={c.sourceId} value={c.sourceId}>
              {careerLabel(c)}
            </option>
          ))}
        </select>
      ) : (
        <span className="max-w-48 truncate text-[0.8125rem] text-fg-2 max-xl:hidden" title={season.sourceName}>
          {careerLabel(season)}
        </span>
      )}
      {state ? (
        <span className="num whitespace-nowrap text-xs text-fg-2" title="This page shows the newest state of the career, not a season">
          {season.asOf ? <><span className="max-sm:sr-only">State </span>{fmtDate(season.asOf)}</> : "Newest state"}
        </span>
      ) : (
        own.length > 1 ? (
          <select aria-label="Season" title="What every page counts. [ and ] go one season back or on" className="field field-sm num" value={whole ? "all" : season.id} onChange={(e) => pick(own.find((s) => String(s.id) === e.target.value) ?? "all")}>
            {several && <option value="all">Entire career</option>}
            {own.map((s) => (
              <option key={s.id} value={s.id}>
                {s.year}
              </option>
            ))}
          </select>
        ) : <span className="num text-[0.8125rem] text-fg-2">{season.year}</span>
      )}
      {!state && <span className="num whitespace-nowrap text-xs text-fg-3 max-lg:hidden" title="Rounds with results, and the in-game date of the newest imported save">
        {!whole ? `R${season.completed}/${season.total}` : `${own.reduce((n, s) => n + s.completed, 0)} races`}
        {season.asOf && `, save ${fmtDate(season.asOf)}`}
      </span>}
    </div>
  );
}

const careerLabel = (s: ContextSeason) => (s.fixture ? "Demo career" : s.sourceName.replace(/^F1 Manager 24 · /, ""));
