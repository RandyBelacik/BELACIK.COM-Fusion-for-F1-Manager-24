"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import clsx from "clsx";

export type SortDir = "asc" | "desc";

/** Header cell that toggles sort; announces state via aria-sort. */
export function SortHeader<K extends string>({
  label,
  k,
  sort,
  onSort,
  align = "left",
  title,
}: {
  label: string;
  k: K;
  sort: { key: K; dir: SortDir };
  onSort: (k: K) => void;
  align?: "left" | "right";
  title?: string;
}) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={clsx(align === "right" && "r")} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} title={title}>
      <button type="button" onClick={() => onSort(k)} className={clsx("inline-flex items-center gap-1 uppercase hover:text-fg", active && "text-fg", align === "right" && "flex-row-reverse")}>
        {label}
        <Icon className={clsx("size-3", !active && "opacity-40")} />
      </button>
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
