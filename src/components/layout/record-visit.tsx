"use client";

import { useEffect } from "react";
import { EntityCrumb } from "./entity-crumb";

export type RecentVisit = { kind: "season" | "race" | "driver" | "team"; label: string; detail: string; href: string; at: number };

export const RECENT_KEY = "fusion:recent";
const MAX = 8;

export function readRecent(): RecentVisit[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.href === "string" && typeof x.label === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/**
 * Remembers a record page in this browser (localStorage only, nothing is sent anywhere) so the search
 * dialog can offer "Recently viewed". Renders nothing.
 */
export function RecordVisit({ kind, label, detail, href }: Omit<RecentVisit, "at">) {
  useEffect(() => {
    try {
      const list = [{ kind, label, detail, href, at: Date.now() }, ...readRecent().filter((r) => r.href !== href)].slice(0, MAX);
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch {
      // Storage unavailable (private mode, quota): the feature simply stays empty.
    }
  }, [kind, label, detail, href]);
  // The same name is the last breadcrumb of the page.
  return <EntityCrumb label={kind === "race" ? label.replace(/^\d{4} /, "") : label} />;
}
