"use client";

import type { CSSProperties, ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import clsx from "clsx";

export type SortDir = "asc" | "desc";
export type Sort = { key: string; dir: SortDir } | null;

/** Header cell that toggles sorting; only the sorted column shows an arrow. State is announced via aria-sort. */
export function SortHeader({
  label,
  k,
  sort,
  onSort,
  align = "left",
  title,
  className,
  style,
  children,
}: {
  label: string;
  k: string;
  sort: Sort;
  onSort: (k: string) => void;
  align?: "left" | "right";
  title?: string;
  className?: string;
  style?: CSSProperties;
  /** Extra content of the header cell (the resize handle). */
  children?: ReactNode;
}) {
  const dir = sort?.key === k ? sort.dir : null;
  const Icon = dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" className={clsx(align === "right" && "r", className)} style={style} aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : "none"} title={title}>
      <button type="button" onClick={() => onSort(k)} className={clsx("inline-flex h-7 max-w-full items-center gap-1 hover:text-fg", dir && "text-fg", align === "right" && "flex-row-reverse")}>
        <span className="truncate">{label}</span>
        {dir && <Icon className="size-3 shrink-0" aria-hidden />}
      </button>
      {children}
    </th>
  );
}

/** null/undefined always sort last, in both directions. */
export function compareValues(a: unknown, b: unknown, dir: SortDir): number {
  const an = a == null;
  const bn = b == null;
  if (an || bn) return an === bn ? 0 : an ? 1 : -1;
  const r = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
  return dir === "asc" ? r : -r;
}
