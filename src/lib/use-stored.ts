"use client";

import { useMemo, useSyncExternalStore } from "react";

const EVENT = "fusion:prefs";
/** Fallback when localStorage is unavailable (private mode, disabled storage). */
const memory = new Map<string, string>();
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
};

/**
 * A display preference kept in this browser. The server and the first client render use the fallback, so there is
 * no hydration mismatch. `parse` turns stored JSON back into a value and must tolerate anything.
 */
export function useStored<T>(key: string, fallback: T, parse: (raw: unknown, fallback: T) => T): [T, (value: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) ?? memory.get(key) ?? null;
      } catch {
        return memory.get(key) ?? null;
      }
    },
    () => null,
  );
  const fallbackJson = JSON.stringify(fallback);
  const value = useMemo<T>(() => {
    const base = JSON.parse(fallbackJson) as T;
    if (!raw) return base;
    try {
      return parse(JSON.parse(raw), base);
    } catch {
      return base;
    }
  }, [raw, fallbackJson, parse]);
  const set = (next: T) => {
    const json = JSON.stringify(next);
    memory.set(key, json);
    try {
      localStorage.setItem(key, json);
    } catch {
      // storage disabled: the in-memory copy lasts until the page is reloaded
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [value, set];
}
