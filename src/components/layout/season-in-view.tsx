"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { parseView, withSeason } from "@/lib/context";
import { useEffect, useSyncExternalStore } from "react";

/**
 * What a detail page shows (a race its season, a driver the career they belong to), so the context bar names it. It is not a choice: the next page
 * counts what was counted before. Keyed by path like the
 * entity breadcrumb, so it never leaks to another page.
 */
type InView = { path: string; view: string } | null;
let current: InView = null;
/**
 * The choice last made in this tab: a whole career or one season. Pages without it (import history, field coverage) keep
 * it: the value the server rendered belongs to the first page of the visit and may name another career by then.
 */
let last: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function useShownHere(pathname: string): string | null {
  const v = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  return v && v.path === pathname ? v.view : null;
}

export function rememberView(view: string) {
  if (last === view) return;
  last = view;
  emit();
}

/** What the pages count, as the value of `?season=`: named in the address, or the last choice in this tab. */
export function useCurrentView(): string | null {
  const param = useSearchParams().get("season");
  const seen = useSyncExternalStore(subscribe, () => last, () => null);
  const { season, career } = parseView(param);
  return season != null || career != null ? param : seen;
}

/** What this page shows: said by the page itself, or the choice. */
export function useShownView(): string | null {
  const here = useShownHere(usePathname());
  const view = useCurrentView();
  return here ?? view;
}
/** The career of this page, among the seasons of the workspace. `current`: the choice the server found. */
export function useCareerSeason<S extends { id: number; sourceId: number }>(seasons: S[], current: string): { career: number | null; season: S | undefined } {
  const shown = useShownView();
  const of = (v: string | null) => { const { season, career } = parseView(v); return season != null ? seasons.find((s) => s.id === season)?.sourceId : seasons.find((s) => s.sourceId === career)?.sourceId; };
  // Until this tab has made a choice, and where an address names what is not here, the choice the server found counts.
  const view = of(shown) != null ? shown : current;
  return { career: of(view) ?? seasons[0]?.sourceId ?? null, season: seasons.find((s) => s.id === parseView(view).season) };
}

export function SeasonInView({ view }: { view: string }) {
  const path = usePathname();
  useEffect(() => {
    current = { path, view };
    emit();
    return () => {
      if (current?.path === path) {
        current = null;
        emit();
      }
    };
  }, [path, view]);
  return null;
}

/** Adds the choice to an application link (rail, breadcrumbs, search, shortcuts). */
export function useSeasonHref(): (href: string) => string {
  const view = useCurrentView();
  return (href) => withSeason(href, view);
}
