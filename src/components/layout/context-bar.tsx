"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import clsx from "clsx";
import { CONTEXT_COOKIE, CONTEXT_MAX_AGE, contextHref, showsState, usesSeason, withoutContext } from "@/lib/context";
import { fmtDate } from "@/lib/format";
import { rememberSeason, useCurrentSeason } from "./season-in-view";

export type ContextSeason = { id: number; year: number; sourceId: number; sourceName: string; fixture: boolean; completed: number; total: number; asOf: string | null };

const remember = (id: number) => {
  rememberSeason(id);
  document.cookie = `${CONTEXT_COOKIE}=${id}; path=/; max-age=${CONTEXT_MAX_AGE}; samesite=lax`;
};

/**
 * Career and season every page works in, with the in-game date of the save behind it. Changing either keeps
 * the current page where that makes sense and is remembered for the next page.
 */
export function ContextBar({ seasons, current }: { seasons: ContextSeason[]; current: number | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const shown = useCurrentSeason() ?? current;
  const season = seasons.find((s) => s.id === shown) ?? seasons.find((s) => s.id === current) ?? seasons[0];
  const id = season?.id;

  // A shared link or a drill-down into another season moves the remembered context along.
  useEffect(() => {
    if (id != null) remember(id);
  }, [id]);

  // The address always names the season it shows, so a copied link or a second tab cannot mean another one.
  const named = params.get("season");
  useEffect(() => {
    if (id == null || !usesSeason(pathname) || /^\/races\/\d+$/.test(pathname) || named === String(id)) return;
    const next = new URLSearchParams(window.location.search);
    next.set("season", String(id));
    window.history.replaceState(null, "", `${pathname}?${next}${window.location.hash}`);
  }, [id, named, pathname]);

  const careers = [...new Map(seasons.map((s) => [s.sourceId, s])).values()];
  const own = seasons.filter((s) => s.sourceId === season?.sourceId).sort((a, b) => b.year - a.year);
  const go = (next: ContextSeason) => {
    remember(next.id);
    start(() => {
      router.push(contextHref(pathname, new URLSearchParams(params), next.id, next.sourceId !== season.sourceId));
      router.refresh();
    });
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
      if (!season || pathname === "/core" || withoutContext(pathname) || showsState(pathname)) return;
      const next = own[own.findIndex((s) => s.id === season.id) - by];
      if (next) go(next);
    };
  });

  if (!season || withoutContext(pathname)) return null;
  const state = showsState(pathname);
  return (
    <div className={clsx("flex min-w-0 items-center gap-2 transition-opacity", pending && "opacity-60")} role="group" data-season-shown={state ? (season.asOf ? fmtDate(season.asOf) : "") : season.year} aria-label="Career and season" aria-busy={pending || undefined}>
      {careers.length > 1 ? (
        <select
          aria-label="Career"
          className="field field-sm w-44 truncate max-xl:w-32 max-md:hidden"
          value={season.sourceId}
          onChange={(e) => {
            const list = seasons.filter((s) => s.sourceId === Number(e.target.value)).sort((a, b) => b.year - a.year);
            go(list.find((s) => s.year === season.year) ?? list[0]);
          }}
        >
          {careers.map((c) => (
            <option key={c.sourceId} value={c.sourceId}>
              {careerLabel(c)}
            </option>
          ))}
        </select>
      ) : (
        <span className="max-w-48 truncate text-[13px] text-fg-2 max-xl:hidden" title={season.sourceName}>
          {careerLabel(season)}
        </span>
      )}
      {state ? (
        <span className="num whitespace-nowrap text-xs text-fg-2" title="This page shows the newest state of the career, not a season">
          {season.asOf ? <><span className="max-sm:sr-only">State </span>{fmtDate(season.asOf)}</> : "Newest state"}
        </span>
      ) : (
      <select aria-label="Season" title="Season ([ and ] go one back or on)" className="field field-sm num" value={season.id} onChange={(e) => go(seasons.find((s) => s.id === Number(e.target.value))!)}>
        {own.map((s) => (
          <option key={s.id} value={s.id}>
            {s.year}
          </option>
        ))}
      </select>
      )}
      {!state && <span className="num whitespace-nowrap text-xs text-fg-3 max-lg:hidden" title="Rounds with results, and the in-game date of the newest imported save">
        R{season.completed}/{season.total}
        {season.asOf && `, save ${fmtDate(season.asOf)}`}
      </span>}
    </div>
  );
}

const careerLabel = (s: ContextSeason) => (s.fixture ? "Demo career" : s.sourceName.replace(/^F1 Manager 24 · /, ""));
