"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/**
 * The name of the entity a detail page shows (a driver, a race), for the last breadcrumb. The page renders
 * `<EntityCrumb label=…/>`; the top bar reads it. Keyed by path, so a stale name never shows on another page.
 */
type Crumb = { path: string; label: string } | null;
let current: Crumb = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function useEntityCrumb(pathname: string): string | null {
  const c = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
  return c && c.path === pathname ? c.label : null;
}

export function EntityCrumb({ label }: { label: string }) {
  const path = usePathname();
  useEffect(() => {
    current = { path, label };
    emit();
    return () => {
      if (current?.path === path) {
        current = null;
        emit();
      }
    };
  }, [path, label]);
  return null;
}
