"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { parseSeasonId, withSeason } from "@/lib/context";
import { useEffect, useSyncExternalStore } from "react";

/**
 * The season a detail page shows (a race, a season page), so the context bar names it. Keyed by path like the
 * entity breadcrumb, so it never leaks to another page.
 */
type InView = { path: string; seasonId: number } | null;
let current: InView = null;
/**
 * The season last shown in this tab. Pages without a season (import history, field coverage) keep it: the value the
 * server rendered belongs to the first page of the visit and may name another career by then.
 */
let last: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useSeasonInView(pathname: string): number | null {
  const v = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  return v && v.path === pathname ? v.seasonId : null;
}

export function rememberSeason(seasonId: number) {
  if (last === seasonId) return;
  last = seasonId;
  emit();
}

/** The season of this page: shown by it, named in the address, or the last one seen in this tab. */
export function useCurrentSeason(): number | null {
  const inView = useSeasonInView(usePathname());
  const param = parseSeasonId(useSearchParams().get("season"));
  const seen = useSyncExternalStore(subscribe, () => last, () => null);
  return inView ?? param ?? seen;
}

export function SeasonInView({ seasonId }: { seasonId: number }) {
  const path = usePathname();
  useEffect(() => {
    current = { path, seasonId };
    emit();
    return () => {
      if (current?.path === path) {
        current = null;
        emit();
      }
    };
  }, [path, seasonId]);
  return null;
}

/** Adds the season in view to an application link (rail, breadcrumbs, search, shortcuts). */
export function useSeasonHref(): (href: string) => string {
  const season = useCurrentSeason();
  return (href) => withSeason(href, season);
}
